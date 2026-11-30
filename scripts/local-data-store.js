const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const MAX_DATA_BYTES = 50 * 1024 * 1024;
const EMPTY_DATA = { teams: [], actions: {}, preferences: {}, session: {} };

function openDatabase(databasePath) {
    if (databasePath !== ':memory:') fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const database = new Database(databasePath);
    database.pragma('journal_mode = WAL');
    database.pragma('busy_timeout = 5000');
    database.exec(`
        CREATE TABLE IF NOT EXISTS scout_user_data (
            user_id TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    const tableExists = name => Boolean(database.prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?"
    ).get(name));
    const hasLegacyUsers = tableExists('users');
    const hasLegacyData = tableExists('user_data');
    const getSnapshot = database.prepare('SELECT payload FROM scout_user_data WHERE user_id = ?');
    const getLegacyData = hasLegacyData
        ? database.prepare('SELECT payload FROM user_data WHERE user_id = ?')
        : null;
    const getLegacyAccounts = hasLegacyUsers
        ? database.prepare('SELECT id, username FROM users ORDER BY username_key')
        : null;
    const saveSnapshot = database.prepare(`
        INSERT INTO scout_user_data (user_id, payload, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
            payload = excluded.payload,
            updated_at = CURRENT_TIMESTAMP
    `);

    return {
        database,
        emptyData: () => ({ ...EMPTY_DATA }),
        legacyAccounts() {
            return getLegacyAccounts?.all() || [];
        },
        getData(userId) {
            const row = getSnapshot.get(userId) || getLegacyData?.get(userId);
            return row
                ? { initialized: true, data: JSON.parse(row.payload) }
                : { initialized: false, data: { ...EMPTY_DATA } };
        },
        saveData(userId, payload) {
            if (!payload || typeof payload !== 'object' || Array.isArray(payload)
                || !Array.isArray(payload.teams)
                || (!Array.isArray(payload.actions) && (!payload.actions || typeof payload.actions !== 'object'))
                || !payload.preferences || typeof payload.preferences !== 'object'
                || Array.isArray(payload.preferences)
                || !payload.session || typeof payload.session !== 'object'
                || Array.isArray(payload.session)) {
                return { error: 'Os dados enviados não têm um formato válido.' };
            }
            let serialized;
            try {
                serialized = JSON.stringify({
                    teams: payload.teams,
                    actions: payload.actions,
                    preferences: payload.preferences,
                    session: payload.session
                });
            } catch {
                return { error: 'Não foi possível serializar os dados enviados.' };
            }
            if (Buffer.byteLength(serialized, 'utf8') > MAX_DATA_BYTES) {
                return { error: 'Os dados excedem o limite local de 50 MB.' };
            }
            saveSnapshot.run(userId, serialized);
            return {};
        }
    };
}

function usernameKey(username) {
    return String(username || '').trim().normalize('NFKC').toLocaleLowerCase('pt-BR');
}

module.exports = { openDatabase, usernameKey };
