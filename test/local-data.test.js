const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'local-data.js'), 'utf8');

class Storage {
    constructor() {
        this.values = new Map();
    }

    get length() {
        return this.values.size;
    }

    key(index) {
        return Array.from(this.values.keys())[index] || null;
    }

    getItem(key) {
        return this.values.has(String(key)) ? this.values.get(String(key)) : null;
    }

    setItem(key, value) {
        this.values.set(String(key), String(value));
    }

    removeItem(key) {
        this.values.delete(String(key));
    }
}

function createDocument() {
    const createdElements = [];
    return {
        createdElements,
        body: { appendChild(element) { createdElements.push(element); } },
        getElementById() {
            return null;
        },
        createElement() {
            return {
                dataset: {},
                style: {},
                setAttribute() {}
            };
        }
    };
}

async function loadAccount(storage, userId, confirmResult = false) {
    const document = createDocument();
    const window = {
        localStorage: storage,
        SCOUT_AUTH_READY: Promise.resolve({ user: { id: userId } }),
        addEventListener() {},
        confirm() {
            return confirmResult;
        }
    };
    const fetch = () => {
        throw new Error('O carregamento dos dados da conta não deve fazer requisições HTTP.');
    };
    const context = {
        window,
        document,
        fetch,
        crypto: { randomUUID: () => `revision-${Math.random()}` },
        setTimeout,
        clearTimeout,
        Promise,
        JSON,
        Date,
        Math,
        Blob,
        URL
    };
    window.testDocument = document;
    vm.runInNewContext(source, context);
    await window.SCOUT_DATA_READY;
    return window;
}

test('browser data cache is scoped by local account', async () => {
    const storage = new Storage();

    const accountA = await loadAccount(storage, 'user-a');
    accountA.scoutStorage.setItem('scoutTeams', JSON.stringify([{ id: 'team-a', nome: 'A' }]));
    assert.equal(await accountA.queueScoutLocalSave('teams'), true);
    accountA.scoutDeactivateLocalAccount();
    assert.equal(await accountA.queueScoutLocalSave('teams'), false);

    const accountB = await loadAccount(storage, 'user-b');
    assert.deepEqual(JSON.parse(accountB.scoutStorage.getItem('scoutTeams')), []);
    assert.deepEqual(JSON.parse(accountB.scoutStorage.getItem('scoutData')), {});
    assert.deepEqual(JSON.parse(accountB.scoutStorage.getItem('scoutPreferences')), {});
    assert.deepEqual(JSON.parse(accountB.scoutStorage.getItem('scoutSession')), {});
    accountB.scoutStorage.setItem('scoutTeams', JSON.stringify([{ id: 'team-b', nome: 'B' }]));
    assert.equal(await accountB.queueScoutLocalSave('teams'), true);
    accountB.scoutDeactivateLocalAccount();

    const accountAReloaded = await loadAccount(storage, 'user-a');
    assert.deepEqual(JSON.parse(accountAReloaded.scoutStorage.getItem('scoutTeams')), [
        { id: 'team-a', nome: 'A' }
    ]);
    assert.equal(storage.getItem('scout-account:user-a:scoutCacheUserId'), 'local:user-a');
    assert.equal(storage.getItem('scout-account:user-b:scoutCacheUserId'), 'local:user-b');
    assert.deepEqual(JSON.parse(accountAReloaded.scoutStorage.getItem('scoutData')), {});
    assert.deepEqual(JSON.parse(accountAReloaded.scoutStorage.getItem('scoutPreferences')), {});
    assert.deepEqual(JSON.parse(accountAReloaded.scoutStorage.getItem('scoutSession')), {});
});

test('successful saves persist data without displaying storage status messages', async () => {
    const storage = new Storage();
    const account = await loadAccount(storage, 'user-without-notices');

    account.scoutStorage.setItem('scoutTeams', JSON.stringify([{ id: 'team-one', nome: 'Time' }]));
    assert.equal(await account.queueScoutLocalSave('teams'), true);
    assert.equal(account.testDocument.createdElements.length, 0);
    assert.deepEqual(JSON.parse(storage.getItem('scout-account:user-without-notices:scoutTeams')), [
        { id: 'team-one', nome: 'Time' }
    ]);
});

test('save failures show a friendly message without exposing internal details', async () => {
    const storage = new Storage();
    const account = await loadAccount(storage, 'user-with-save-error');
    const nativeSetItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
        if (String(key).endsWith(':scoutLocalDirty')) throw new Error('localStorage quota exceeded');
        nativeSetItem(key, value);
    };

    assert.equal(await account.queueScoutLocalSave('teams'), false);
    assert.equal(account.testDocument.createdElements.length, 1);
    assert.equal(account.testDocument.createdElements[0].textContent, 'Não foi possível salvar suas alterações. Tente novamente.');
});

test('legacy browser data is imported only after confirmation and preserved when declined', async () => {
    const declinedStorage = new Storage();
    const legacyTeams = [{ id: 'legacy-team', nome: 'Time antigo' }];
    declinedStorage.setItem('scoutTeams', JSON.stringify(legacyTeams));
    declinedStorage.setItem('scoutCacheUserId', 'legacy-remote-user');
    await assert.rejects(
        loadAccount(declinedStorage, 'user-declined'),
        /dados antigos foram preservados/
    );
    assert.deepEqual(JSON.parse(declinedStorage.getItem('scoutTeams')), legacyTeams);

    const importedStorage = new Storage();
    importedStorage.setItem('scoutTeams', JSON.stringify(legacyTeams));
    importedStorage.setItem('scoutCacheUserId', 'legacy-remote-user');
    const account = await loadAccount(importedStorage, 'user-imported', true);
    assert.deepEqual(JSON.parse(account.scoutStorage.getItem('scoutTeams')), legacyTeams);
    assert.equal(importedStorage.getItem('scoutTeams'), null);
});
