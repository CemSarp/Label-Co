// Firebase runtime configuration is served by Vercel from environment variables.
// Keep API keys out of this source file; set them in Vercel instead.
var FIREBASE_CONFIG = null;

var FirebaseConfigLoader = (function () {
    var configPromise = null;

    function validateConfig(config) {
        var required = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
        var missing = required.filter(function (key) {
            return !config || !config[key];
        });

        if (missing.length > 0) {
            throw new Error('Missing Firebase config values: ' + missing.join(', '));
        }

        return config;
    }

    function load() {
        if (configPromise) return configPromise;

        configPromise = fetch('/api/runtime-config', {
            method: 'GET',
            cache: 'no-store',
            headers: { 'Accept': 'application/json' }
        })
            .then(function (response) {
                return response.json().then(function (payload) {
                    if (!response.ok) {
                        throw new Error(payload.error || 'Unable to load Firebase runtime config');
                    }
                    return payload;
                });
            })
            .then(function (payload) {
                FIREBASE_CONFIG = validateConfig(payload.firebase);
                return FIREBASE_CONFIG;
            })
            .catch(function (err) {
                configPromise = null;
                throw err;
            });

        return configPromise;
    }

    return {
        load: load
    };
})();

// Room code generation (unambiguous uppercase alphanumeric characters)
function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

// Available roles
const MULTIPLAYER_ROLES = ['sales', 'production', 'purchasing', 'logistics'];

const ROLE_LABELS = {
    sales: { name: 'Sales', iconKey: 'trendingUp', accent: '#1F7A6B', shortCode: 'SA' },
    production: { name: 'Production', iconKey: 'factory', accent: '#B86B11', shortCode: 'PR' },
    purchasing: { name: 'Purchasing', iconKey: 'shoppingCart', accent: '#265C9B', shortCode: 'PU' },
    logistics: { name: 'Logistics', iconKey: 'truck', accent: '#C84B24', shortCode: 'LO' }
};
