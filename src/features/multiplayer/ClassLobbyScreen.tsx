import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { ROLE_META, ROLES, type RoleId } from '../../engine';
import { firebaseClient } from '../../session/firebaseClient';

interface ClassLobbyScreenProps {
  classCode: string;
  onTeamJoined: (info: {
    roomCode: string;
    classCode: string;
    role: RoleId;
    playerName: string;
    reclaimPin: string;
  }) => void;
  onBack: () => void;
}

export function ClassLobbyScreen({ classCode, onTeamJoined, onBack }: ClassLobbyScreenProps) {
  const [teams, setTeams] = useState<Awaited<ReturnType<typeof firebaseClient.fetchClassRoster>>>([]);
  const [loading, setLoading] = useState(true);
  const [playerName, setPlayerName] = useState('');
  const [reclaimPin, setReclaimPin] = useState('');
  const [joiningKey, setJoiningKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const list = await firebaseClient.fetchClassRoster(classCode);
      setTeams(list);
      setError('');
    } catch (err) {
      setError((err as Error).message || 'Unable to load teams.');
    } finally {
      setLoading(false);
    }
  }, [classCode]);

  // Single load on mount + manual refresh (eliminates 4s polling quota bomb!)
  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const handleClaim = async (roomCode: string, role: RoleId) => {
    const cleanName = playerName.trim();
    const pin = reclaimPin.trim();
    if (!cleanName) {
      setError('Enter your name first before claiming a desk.');
      return;
    }
    if (pin && pin.length < 4) {
      setError('Reconnect PIN must be at least 4 characters, or leave blank for device-only lock.');
      return;
    }
    setJoiningKey(`${roomCode}:${role}`);
    setError('');
    try {
      await firebaseClient.joinRoom({
        roomCode,
        playerName: cleanName,
        role,
        reclaimPin: pin,
        expectedClassCode: classCode,
      });
      onTeamJoined({ roomCode, classCode, role, playerName: cleanName, reclaimPin: pin });
    } catch (err) {
      setError((err as Error).message || 'Could not claim desk.');
      await loadRoster();
    } finally {
      setJoiningKey(null);
    }
  };

  return (
    <div className="min-h-screen board-grid-bg py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5 animate-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#1C1B18]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to lobby</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="stamp-badge text-xs px-3 py-1.5 rounded-lg bg-[#1C1B18] text-[#FDFBF7]">
              Class {classCode}
            </span>
            <button
              type="button"
              onClick={loadRoster}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/12 text-xs font-medium text-[#1C1B18] hover:bg-[#EBE5D9]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh seats</span>
            </button>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cls-student-name" className="block text-xs font-medium text-[#57524A] mb-1">
              Your name
            </label>
            <input
              id="cls-student-name"
              type="text"
              maxLength={30}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter full name or nickname"
              className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white text-sm"
            />
          </div>
          <div>
            <label htmlFor="cls-student-pin" className="block text-xs font-medium text-[#57524A] mb-1">
              Personal 4-digit reconnect PIN
            </label>
            <input
              id="cls-student-pin"
              type="password"
              maxLength={8}
              value={reclaimPin}
              onChange={(e) => setReclaimPin(e.target.value)}
              placeholder="Optional (4+ chars) to reclaim on another device"
              className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D]">
            {error}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {teams.map((team) => (
            <div key={team.roomCode} className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-medium text-[#1C1B18]">{team.teamName}</h2>
                <span className="stamp-badge text-[11px] text-[#7A746A]">{team.roomCode}</span>
              </div>
              <div className="space-y-1.5">
                {ROLES.map((role) => {
                  const occ = team.players[role];
                  const isBusy = joiningKey === `${team.roomCode}:${role}`;
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={Boolean(joiningKey)}
                      onClick={() => handleClaim(team.roomCode, role)}
                      className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                        occ
                          ? 'bg-[#F4F1EA] border-[#1C1B18]/10 text-[#57524A] hover:border-[#C84B24]/40'
                          : 'bg-white border-[#1C1B18]/15 text-[#1C1B18] hover:border-[#C84B24]'
                      }`}
                    >
                      <span className="font-medium">{ROLE_META[role].name}</span>
                      <span className="font-mono text-[11px]">
                        {isBusy ? 'Joining...' : occ ? `${occ.name} (Reclaim)` : 'Open →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
