// Firebase Firestore Service for Label & Co. multiplayer & classroom tournaments
// Plain JS — no JSX, no imports. Exposes global FirebaseService object.

var FirebaseService = {
    db: null,
    initPromise: null,

    init: function () {
        var self = this;

        if (this.db) {
            return Promise.resolve(true);
        }

        if (this.initPromise) {
            return this.initPromise;
        }

        this.initPromise = Promise.resolve()
            .then(function () {
                if (typeof FirebaseConfigLoader !== 'undefined') {
                    return FirebaseConfigLoader.load();
                }
                if (typeof FIREBASE_CONFIG !== 'undefined' && FIREBASE_CONFIG) {
                    return FIREBASE_CONFIG;
                }
                throw new Error('Firebase runtime config loader is not available');
            })
            .then(function (config) {
                if (typeof firebase === 'undefined') {
                    throw new Error('Firebase SDK not loaded');
                }
                if (!firebase.apps || firebase.apps.length === 0) {
                    firebase.initializeApp(config);
                }
                self.db = firebase.firestore();
                try {
                    // Auto-detect long polling to prevent WebChannel push stalls on campus/NAT/Safari networks
                    self.db.settings({ experimentalAutoDetectLongPolling: true });
                } catch (settingsErr) {
                    // Settings may already be locked on a reused Firestore instance
                }
                console.log('FirebaseService initialized (Firestore)');
                return true;
            })
            .catch(function (e) {
                console.warn('FirebaseService init failed:', e.message);
                self.initPromise = null;
                return false;
            });

        return this.initPromise;
    },

    checkGameLimit: function (numToAdd) {
        var db = this.db;
        return db.collection('sessions').get().then(function (snapshot) {
            if (snapshot.size + numToAdd > 100) {
                throw new Error('Global game limit reached (100). Use the Admin Panel to clean up old database sessions.');
            }
            return true;
        });
    },

    // Create a new independent multiplayer session
    createSession: function (instructorName, settings) {
        var db = this.db;
        var opts = settings || {};

        return this.checkGameLimit(1).then(function () {
            var roomCode = generateRoomCode();
            var initialState = createInitialGameState({
                totalTurns: opts.totalTurns,
                advisorMode: opts.advisorMode,
                eventsEnabled: opts.eventsEnabled
            });

            var sessionDoc = {
                roomCode: roomCode,
                status: 'lobby',
                currentTurn: 0,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                instructorName: instructorName,
                players: {
                    sales: null,
                    production: null,
                    purchasing: null,
                    logistics: null
                },
                gameState: initialState,
                submissions: {
                    sales: false,
                    production: false,
                    purchasing: false,
                    logistics: false
                },
                votes: {}
            };

            return db.collection('sessions').doc(roomCode).set(sessionDoc)
                .then(function () {
                    return roomCode;
                });
        });
    },

    joinSession: function (roomCode, playerName, role, forceJoin, expectedClassCode) {
        var db = this.db;
        var code = String(roomCode || '').trim().toUpperCase();
        var cleanName = String(playerName || '').trim();
        if (!code || !cleanName || !role) {
            return Promise.resolve({ success: false, error: 'Missing room code, name, or role' });
        }
        var docRef = db.collection('sessions').doc(code);

        return db.runTransaction(function (transaction) {
            return transaction.get(docRef).then(function (doc) {
                if (!doc.exists) {
                    return { success: false, error: 'Room not found' };
                }
                var data = doc.data();
                var allowedStatuses = ['lobby', 'waiting_for_instructor', 'playing', 'paused', 'voting'];
                if (allowedStatuses.indexOf(data.status) === -1) {
                    return { success: false, error: 'Cannot join this game right now' };
                }
                if (data.classCode && data.classCode !== expectedClassCode) {
                    return { success: false, error: 'This room belongs to a class. Please join via the Join Class menu.' };
                }
                var players = data.players || {};
                if (players[role] !== null && players[role] !== undefined) {
                    if (!forceJoin) {
                        return { success: false, error: 'Role taken', isTaken: true, currentName: players[role].name };
                    }
                    if (cleanName.toLowerCase() !== String(players[role].name || '').trim().toLowerCase()) {
                        return { success: false, error: 'Name mismatch. You must use the exact name (' + players[role].name + ') to reclaim this role.' };
                    }
                }

                var update = {};
                update['players.' + role] = { name: cleanName };
                update.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
                transaction.update(docRef, update);
                return { success: true, status: data.status, currentTurn: data.currentTurn };
            });
        });
    },

    startGame: function (roomCode) {
        return this.db.collection('sessions').doc(roomCode).update({
            status: 'playing',
            currentTurn: 1,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    },

    fetchSessionFromServer: function (roomCode) {
        var docRef = this.db.collection('sessions').doc(roomCode);
        return docRef.get({ source: 'server' })
            .catch(function () {
                return docRef.get();
            })
            .then(function (doc) {
                return doc.exists ? doc.data() : null;
            });
    },

    fetchClassFromServer: function (classCode) {
        var query = this.db.collection('sessions').where('classCode', '==', classCode);
        return query.get({ source: 'server' })
            .catch(function () {
                return query.get();
            })
            .then(function (snapshot) {
                var teams = [];
                snapshot.forEach(function (doc) {
                    teams.push(doc.data());
                });
                return teams;
            });
    },

    subscribeToSession: function (roomCode, callback, onError) {
        var docRef = this.db.collection('sessions').doc(roomCode);
        return docRef.onSnapshot(function (doc) {
            if (doc.exists) {
                callback(doc.data());
            }
        }, function (err) {
            console.error('Session subscription error:', err);
            if (typeof onError === 'function') onError(err);
        });
    },

    // Submit a player's turn decision.
    // Sales -> Production -> (Purchasing & Logistics run in parallel).
    submitTurn: function (roomCode, role, decisionData, currentTurn, newGameState) {
        var db = this.db;
        var self = this;
        var sessionRef = db.collection('sessions').doc(roomCode);
        var turnDocRef = sessionRef.collection('turns').doc(String(currentTurn));

        var turnUpdate = {};
        turnUpdate[role + 'Decision'] = decisionData;
        turnUpdate[role + 'SubmittedAt'] = firebase.firestore.FieldValue.serverTimestamp();

        var submissionUpdate = {};
        submissionUpdate['submissions.' + role] = true;
        submissionUpdate.updatedAt = firebase.firestore.FieldValue.serverTimestamp();

        return db.runTransaction(function (transaction) {
            return transaction.get(sessionRef).then(function (doc) {
                if (!doc.exists) throw new Error('Session not found');

                var data = doc.data();
                if (data.status === 'paused') {
                    throw new Error('Simulation is currently paused by the instructor.');
                }
                if (data.status !== 'playing') {
                    throw new Error('Round submissions are currently closed.');
                }
                if (data.currentTurn !== currentTurn) {
                    throw new Error('This round is no longer active. Refresh the game state before submitting.');
                }
                if (data.submissions && data.submissions[role]) {
                    throw new Error('This role has already submitted for the current round.');
                }

                // Two-Track Parallelism:
                //   Fulfillment Track (Round T): Logistics runs immediately at t=0
                //   S&OP Planning Track (Round T+1): Sales -> Production -> Purchasing
                var requiredRoles = {
                    production: ['sales'],
                    purchasing: ['production']
                }[role] || [];
                for (var i = 0; i < requiredRoles.length; i++) {
                    if (!data.submissions || !data.submissions[requiredRoles[i]]) {
                        throw new Error('Previous role must submit before ' + role + '.');
                    }
                }

                var nextSubmissions = Object.assign(
                    { sales: false, production: false, purchasing: false, logistics: false },
                    data.submissions || {}
                );
                nextSubmissions[role] = true;

                var mergedGameState = newGameState
                    ? self.mergeSubmittedGameState(role, data.gameState, newGameState)
                    : data.gameState;

                var txSubmissionUpdate = Object.assign({}, submissionUpdate);
                if (newGameState) {
                    txSubmissionUpdate.gameState = mergedGameState;
                }

                transaction.set(turnDocRef, turnUpdate, { merge: true });
                transaction.update(sessionRef, txSubmissionUpdate);

                var allSubmitted = Boolean(
                    nextSubmissions.sales &&
                    nextSubmissions.production &&
                    nextSubmissions.purchasing &&
                    nextSubmissions.logistics
                );

                return {
                    role: role,
                    currentTurn: currentTurn,
                    allSubmitted: allSubmitted,
                    submissions: nextSubmissions,
                    gameState: mergedGameState
                };
            });
        });
    },

    // Merge only the submitting role's disjoint state slice into the latest Firestore state
    mergeSubmittedGameState: function (role, latestState, submittedState) {
        if (!submittedState) return latestState;
        if (!latestState) return submittedState;

        var merged = Object.assign({}, latestState);

        var latestCompleted = latestState.completedModules || {};
        var submittedCompleted = submittedState.completedModules || {};
        merged.completedModules = {};
        ['sales', 'production', 'purchasing', 'logistics'].forEach(function (moduleName) {
            merged.completedModules[moduleName] = Boolean(latestCompleted[moduleName] || submittedCompleted[moduleName]);
        });
        merged.completedModules[role] = true;

        switch (role) {
            case 'sales':
                merged.nextDemandForecast = submittedState.nextDemandForecast;
                merged.nextForecastMethod = submittedState.nextForecastMethod;
                merged.nextStrategicChoices = submittedState.nextStrategicChoices;
                merged.salesData = Object.assign(
                    {},
                    latestState.salesData || {},
                    {
                        pendingForecast: submittedState.salesData && submittedState.salesData.pendingForecast,
                        pendingForecastMethod: submittedState.salesData && submittedState.salesData.pendingForecastMethod,
                        pendingStrategicDecisions: submittedState.salesData && submittedState.salesData.pendingStrategicDecisions
                    }
                );
                break;
            case 'production':
                merged.inventory = submittedState.inventory;
                merged.capacity = submittedState.capacity;
                merged.production = submittedState.production;
                merged.productionMRP = submittedState.productionMRP;
                merged.history = submittedState.history;
                merged.totalCost = submittedState.totalCost;
                break;
            case 'purchasing':
                merged.purchasing = submittedState.purchasing;
                break;
            case 'logistics':
                merged.logistics = submittedState.logistics;
                break;
        }

        var latestLog = latestState.crisisLog || [];
        var submittedLog = submittedState.crisisLog || [];
        var seen = {};
        merged.crisisLog = [];
        latestLog.concat(submittedLog).forEach(function (entry) {
            var key = JSON.stringify(entry);
            if (!seen[key]) {
                seen[key] = true;
                merged.crisisLog.push(entry);
            }
        });

        return merged;
    },

    // Atomically read BOTH session + turn document inside one Firestore transaction,
    // verify all 4 role decisions exist, compute round resolution, and advance the round.
    // Idempotent: if another teammate already resolved this round, returns { resolved: false, alreadyResolved: true }.
    resolveAndAdvanceTurn: function (roomCode, expectedTurn, computeResolution) {
        var db = this.db;
        var sessionRef = db.collection('sessions').doc(roomCode);
        var turnRef = sessionRef.collection('turns').doc(String(expectedTurn));

        return db.runTransaction(function (transaction) {
            return Promise.all([transaction.get(sessionRef), transaction.get(turnRef)]).then(function (docs) {
                var sessionDoc = docs[0];
                var turnDoc = docs[1];

                if (!sessionDoc.exists) throw new Error('Session not found');
                var data = sessionDoc.data();

                if (data.status === 'completed' || data.status === 'voting' || data.currentTurn !== expectedTurn) {
                    return { resolved: false, alreadyResolved: true };
                }
                if (data.status === 'paused') {
                    throw new Error('Simulation is currently paused by the instructor.');
                }

                var subs = data.submissions || {};
                if (!subs.sales || !subs.production || !subs.purchasing || !subs.logistics) {
                    return { resolved: false, pendingRoles: true };
                }

                if (!turnDoc.exists) {
                    throw new Error('Round decision log is still syncing. Try again in a moment.');
                }
                var turnData = turnDoc.data();
                if (!turnData.salesDecision || !turnData.productionDecision || !turnData.purchasingDecision || !turnData.logisticsDecision) {
                    throw new Error('Waiting for all four department decisions to finish syncing.');
                }

                var computed = computeResolution(data, turnData);
                var newGameState = computed.finalState;
                var results = computed.results;
                var openInvestmentVote = Boolean(computed.needsVote);

                var totalTurns =
                    (newGameState && newGameState.totalTurns) ||
                    (data.gameState && data.gameState.totalTurns) ||
                    (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.totalTurns) ||
                    12;

                transaction.set(turnRef, { results: results }, { merge: true });

                var resetSubmissions = {
                    sales: false,
                    production: false,
                    purchasing: false,
                    logistics: false
                };

                if (expectedTurn >= totalTurns) {
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        lastRoundResults: results,
                        status: 'completed',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else if (openInvestmentVote) {
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        lastRoundResults: results,
                        status: 'voting',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else {
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        currentTurn: expectedTurn + 1,
                        lastRoundResults: results,
                        status: 'playing',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }

                return {
                    resolved: true,
                    alreadyResolved: false,
                    needsVote: openInvestmentVote,
                    completed: expectedTurn >= totalTurns,
                    results: results
                };
            });
        }).catch(function (err) {
            // If two teammates raced to commit the same round resolution at the exact same millisecond,
            // Firestore evaluates security rules for the losing transaction against the newly committed
            // turn and rejects with permission-denied/aborted. Re-read from server to confirm if resolved.
            if (err && (err.code === 'permission-denied' || err.code === 'aborted' || err.code === 'failed-precondition')) {
                return sessionRef.get({ source: 'server' })
                    .catch(function () { return sessionRef.get(); })
                    .then(function (freshDoc) {
                        if (freshDoc.exists) {
                            var fresh = freshDoc.data();
                            if (fresh.currentTurn !== expectedTurn || fresh.status === 'voting' || fresh.status === 'completed') {
                                return { resolved: false, alreadyResolved: true };
                            }
                        }
                        throw err;
                    });
            }
            throw err;
        });
    },

    // Advance to the next round, open a 4-player investment vote, or complete the game
    advanceTurn: function (roomCode, newGameState, currentTurn, results, openInvestmentVote) {
        var db = this.db;
        var sessionRef = db.collection('sessions').doc(roomCode);

        return db.runTransaction(function (transaction) {
            return transaction.get(sessionRef).then(function (doc) {
                if (!doc.exists) throw new Error('Session not found');

                var data = doc.data();
                var totalTurns =
                    (newGameState && newGameState.totalTurns) ||
                    (data.gameState && data.gameState.totalTurns) ||
                    (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.totalTurns) ||
                    12;

                if (data.currentTurn !== currentTurn) {
                    throw new Error('This round has already been resolved.');
                }

                var turnRef = sessionRef.collection('turns').doc(String(currentTurn));
                transaction.set(turnRef, { results: results }, { merge: true });

                var resetSubmissions = {
                    sales: false,
                    production: false,
                    purchasing: false,
                    logistics: false
                };

                if (currentTurn >= totalTurns) {
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        lastRoundResults: results,
                        status: 'completed',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else if (openInvestmentVote) {
                    // Hold turn in voting state until all 4 players cast their board vote
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        lastRoundResults: results,
                        status: 'voting',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else {
                    transaction.update(sessionRef, {
                        gameState: newGameState,
                        submissions: resetSubmissions,
                        votes: {},
                        currentTurn: currentTurn + 1,
                        lastRoundResults: results,
                        status: 'playing',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
            });
        });
    },

    // Record a player's investment vote for the current voting cycle
    submitInvestmentVote: function (roomCode, role, optionId, expectedTurn) {
        var db = this.db;
        var sessionRef = db.collection('sessions').doc(roomCode);

        return db.runTransaction(function (transaction) {
            return transaction.get(sessionRef).then(function (doc) {
                if (!doc.exists) throw new Error('Session not found');
                var data = doc.data();
                if (data.status !== 'voting' || data.currentTurn !== expectedTurn) {
                    return { recorded: false, alreadyClosed: true, allVoted: false };
                }
                var choice = optionId || 'skip';
                var nextVotes = Object.assign({}, data.votes || {});
                nextVotes[role] = choice;

                var players = data.players || {};
                var activeRoles = ['sales', 'production', 'purchasing', 'logistics'].filter(function (r) {
                    return Boolean(players[r]);
                });
                var allVoted = activeRoles.length > 0 && activeRoles.every(function (r) {
                    return Boolean(nextVotes[r]);
                });

                var update = {};
                update['votes.' + role] = choice;
                update.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
                transaction.update(sessionRef, update);

                return {
                    recorded: true,
                    alreadyClosed: false,
                    allVoted: allVoted,
                    votes: nextVotes,
                    session: data
                };
            });
        });
    },

    // Finalize the 4-player vote and advance to Round T+1 (idempotent across clients)
    finalizeInvestmentVote: function (roomCode, nextGameState, expectedTurn) {
        var db = this.db;
        var sessionRef = db.collection('sessions').doc(roomCode);

        return db.runTransaction(function (transaction) {
            return transaction.get(sessionRef).then(function (doc) {
                if (!doc.exists) throw new Error('Session not found');
                var data = doc.data();
                if (data.status !== 'voting' || data.currentTurn !== expectedTurn) {
                    return { finalized: false, alreadyFinalized: true };
                }

                transaction.update(sessionRef, {
                    gameState: nextGameState,
                    currentTurn: expectedTurn + 1,
                    status: 'playing',
                    votes: {},
                    submissions: { sales: false, production: false, purchasing: false, logistics: false },
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                return { finalized: true, alreadyFinalized: false };
            });
        }).catch(function (err) {
            if (err && (err.code === 'permission-denied' || err.code === 'aborted' || err.code === 'failed-precondition')) {
                return sessionRef.get({ source: 'server' })
                    .catch(function () { return sessionRef.get(); })
                    .then(function (freshDoc) {
                        if (freshDoc.exists) {
                            var fresh = freshDoc.data();
                            if (fresh.status !== 'voting' || fresh.currentTurn !== expectedTurn) {
                                return { finalized: false, alreadyFinalized: true };
                            }
                        }
                        throw err;
                    });
            }
            throw err;
        });
    },

    // -------------------------------------------------------------------------
    // CLASSROOM MODE / INSTRUCTOR ADMIN METHODS
    // -------------------------------------------------------------------------

    createClass: function (instructorName, numTeams, settings) {
        var db = this.db;
        var opts = settings || {};

        return this.checkGameLimit(numTeams).then(function () {
            var classCode = generateRoomCode();
            var batch = db.batch();
            var initialState = createInitialGameState({
                classCode: classCode,
                demandScenarioSeed: classCode,
                totalTurns: opts.totalTurns,
                advisorMode: opts.advisorMode,
                eventsEnabled: opts.eventsEnabled
            });

            for (var i = 1; i <= numTeams; i++) {
                var roomCode = generateRoomCode();
                var sessionRef = db.collection('sessions').doc(roomCode);
                batch.set(sessionRef, {
                    roomCode: roomCode,
                    classCode: classCode,
                    teamName: 'Team ' + i,
                    instructorName: instructorName,
                    demandScenarioSeed: classCode,
                    status: 'waiting_for_instructor',
                    currentTurn: 0,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    players: { sales: null, production: null, purchasing: null, logistics: null },
                    gameState: initialState,
                    submissions: { sales: false, production: false, purchasing: false, logistics: false },
                    votes: {}
                });
            }

            return batch.commit().then(function () {
                return classCode;
            });
        });
    },

    verifyClassExists: function (classCode) {
        var code = String(classCode || '').trim().toUpperCase();
        if (!code) return Promise.resolve(false);
        return this.db.collection('sessions').where('classCode', '==', code).limit(1).get()
            .then(function (snapshot) {
                return !snapshot.empty;
            });
    },

    subscribeToClass: function (classCode, callback, onError) {
        var query = this.db.collection('sessions').where('classCode', '==', classCode);
        return query.onSnapshot(function (snapshot) {
            var teams = [];
            snapshot.forEach(function (doc) {
                teams.push(doc.data());
            });
            callback(teams);
        }, function (err) {
            console.error('Class subscription error:', err);
            if (typeof onError === 'function') onError(err);
        });
    },

    startClassGames: function (classCode) {
        var db = this.db;
        return db.collection('sessions').where('classCode', '==', classCode).get()
            .then(function (snapshot) {
                var batch = db.batch();
                snapshot.forEach(function (doc) {
                    var data = doc.data();
                    var p = data.players || {};
                    var isEmpty = !p.sales && !p.production && !p.purchasing && !p.logistics;

                    if (isEmpty) {
                        batch.delete(doc.ref);
                    } else {
                        batch.update(doc.ref, {
                            status: 'playing',
                            currentTurn: 1,
                            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                        });
                    }
                });
                return batch.commit();
            });
    },

    setClassPaused: function (classCode, paused) {
        var db = this.db;
        var fromStatus = paused ? 'playing' : 'paused';
        var toStatus = paused ? 'paused' : 'playing';

        return db.collection('sessions').where('classCode', '==', classCode).get()
            .then(function (snapshot) {
                var batch = db.batch();
                var updated = 0;
                snapshot.forEach(function (doc) {
                    var data = doc.data();
                    if (data.status === fromStatus) {
                        batch.update(doc.ref, {
                            status: toStatus,
                            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                        });
                        updated++;
                    }
                });
                if (updated === 0) return 0;
                return batch.commit().then(function () { return updated; });
            });
    },

    cleanupOldSessions: function (currentClassCode) {
        var db = this.db;
        return db.collection('sessions').get()
            .then(function (snapshot) {
                if (snapshot.empty) return 0;
                var batch = db.batch();
                var count = 0;
                snapshot.forEach(function (doc) {
                    var data = doc.data();
                    if (data.classCode !== currentClassCode) {
                        batch.delete(doc.ref);
                        count++;
                    }
                });
                if (count === 0) return 0;
                return batch.commit().then(function () { return count; });
            });
    }
};
