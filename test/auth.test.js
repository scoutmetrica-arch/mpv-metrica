const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const Database = require('better-sqlite3');
const test = require('node:test');
const { createApp } = require('../scripts/server');

const bootstrapSource = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'local-bootstrap.js'), 'utf8');
const localDataSource = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'local-data.js'), 'utf8');

class Storage {
    constructor() {
        this.values = new Map();
    }

    get length() {
        return this.values.size;
    }

    getItem(key) {
        return this.values.get(String(key)) ?? null;
    }

    setItem(key, value) {
        this.values.set(String(key), String(value));
    }

    removeItem(key) {
        this.values.delete(String(key));
    }
}

function createDocument() {
    return {
        readyState: 'complete',
        body: { appendChild() {} },
        addEventListener() {},
        querySelector() {
            return null;
        },
        getElementById() {
            return null;
        },
        createElement() {
            return { dataset: {}, setAttribute() {}, addEventListener() {}, style: {} };
        }
    };
}

function createBrowser(
    storage,
    sessionStorage,
    origin,
    requestLog,
    pathname = '/paginas/login.html',
    fetchImplementation = globalThis.fetch,
    browserConsole = console
) {
    const location = {
        pathname,
        search: '',
        origin,
        href: `${origin}/paginas/login.html`,
        replace(destination) {
            this.redirectedTo = destination;
        },
        reload() {}
    };
    const window = {
        localStorage: storage,
        sessionStorage,
        crypto: webcrypto,
        testLocation: location,
        addEventListener() {}
    };
    const fetch = async (url, options = {}) => {
        const headers = new Headers(options.headers || {});
        if (options.method && options.method !== 'GET' && !headers.has('Origin')) {
            headers.set('Origin', origin);
        }
        requestLog.push({ url: String(url), body: options.body || '' });
        return fetchImplementation(new URL(url, origin), {
            ...options,
            headers,
            redirect: 'manual'
        });
    };
    const context = {
        window,
        location,
        document: createDocument(),
        fetch,
        crypto: webcrypto,
        TextEncoder,
        URL,
        URLSearchParams,
        Promise,
        Set,
        Map,
        Uint8Array,
        Array,
        String,
        JSON,
        Error,
        btoa,
        atob,
        setTimeout,
        clearTimeout,
        Blob,
        console: browserConsole
    };
    vm.runInNewContext(bootstrapSource, context);
    window.testContext = context;
    return window;
}

async function loadBrowserData(browser) {
    vm.runInNewContext(localDataSource, browser.testContext);
    await browser.SCOUT_DATA_READY;
}

async function jsonRequest(origin, route, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.method && options.method !== 'GET' && !headers.has('Origin')) {
        headers.set('Origin', origin);
    }
    if (options.body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(new URL(route, origin), {
        ...options,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
    return {
        response,
        body: response.status === 204 ? null : await response.json()
    };
}

test('browser accounts authenticate locally and never send passwords to the API', async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-browser-auth-'));
    const app = createApp({ databasePath: path.join(directory, 'scout.sqlite') });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        app.locals.close();
        fs.rmSync(directory, { recursive: true, force: true });
    });

    const homepage = await fetch(origin);
    assert.equal(homepage.status, 200);
    assert.match(await homepage.text(), /url=pagina_inicial\.html/);
    const landingPage = await fetch(`${origin}/pagina_inicial.html`);
    assert.equal(landingPage.status, 200);
    const landingHtml = await landingPage.text();
    assert.match(landingHtml, /class="login" href="paginas\/login\.html"/);
    assert.match(landingHtml, /href="paginas\/login\.html" class="btn-comecar"/);
    for (const asset of [
        '/estilos/auth.css',
        '/scripts/local-bootstrap.js',
        '/imagens/logo-metrica.png',
        '/CODIGO%20NOVO/style.css',
        '/CODIGO%20NOVO/script.js',
        '/CODIGO%20NOVO/IMG/logosemescrita_claro.png'
    ]) {
        const response = await fetch(`${origin}${asset}`);
        assert.equal(response.status, 200, `${asset} should remain available`);
    }
    const loginPage = await fetch(`${origin}/paginas/login.html`);
    assert.equal(loginPage.status, 200);
    assert.match(await loginPage.text(), /data-login-form/);
    for (const page of ['esportes', 'times', 'jogadores', 'scout', 'analise', 'time', 'partidas']) {
        const response = await fetch(`${origin}/paginas/${page}.html`);
        assert.equal(response.status, 200, `${page}.html should remain available`);
        assert.match(await response.text(), /local-bootstrap\.js/);
    }

    const storage = new Storage();
    const sessionStorage = new Storage();
    const requestLog = [];
    const user1Password = `Teste1-${webcrypto.randomUUID()}-Local!`;
    const user2Password = `Teste2-${webcrypto.randomUUID()}-Local!`;
    let browser = createBrowser(storage, sessionStorage, origin, requestLog, '/paginas/esportes.html');
    assert.match(browser.testLocation.redirectedTo, /^login\.html\?redirect=/);
    browser = createBrowser(storage, sessionStorage, origin, requestLog);

    const user1 = await browser.scoutAuth.register('teste1', user1Password);
    assert.equal(sessionStorage.getItem('scoutActiveUser'), null);
    const requestCountBeforeLogin = requestLog.length;
    await browser.scoutAuth.login('teste1', user1Password);
    assert.equal(requestLog.length, requestCountBeforeLogin);
    assert.equal(browser.scoutAuth.currentUser().id, user1.id);
    browser = createBrowser(storage, sessionStorage, origin, requestLog, '/paginas/esportes.html');
    assert.equal(browser.testLocation.redirectedTo, undefined);
    let requestCountBeforeData = requestLog.length;
    await loadBrowserData(browser);
    assert.equal(requestLog.length, requestCountBeforeData);
    assert.deepEqual(JSON.parse(browser.scoutStorage.getItem('scoutTeams')), []);
    browser.scoutStorage.setItem('scoutTeams', JSON.stringify([{ id: 'team-a', nome: 'Time da conta A' }]));
    assert.equal(await browser.queueScoutLocalSave('teams'), true);
    assert.equal(await browser.scoutFlushPending(), true);

    browser.scoutAuth.logout();
    browser.scoutDeactivateLocalAccount();
    assert.equal(browser.scoutAuth.currentUser(), null);

    browser = createBrowser(storage, sessionStorage, origin, requestLog);
    const user2 = await browser.scoutAuth.register('teste2', user2Password);
    assert.notEqual(user2.id, user1.id);
    const requestCountBeforeSecondLogin = requestLog.length;
    await browser.scoutAuth.login('teste2', user2Password);
    assert.equal(requestLog.length, requestCountBeforeSecondLogin);
    assert.equal(browser.scoutAuth.currentUser().id, user2.id);
    browser = createBrowser(storage, sessionStorage, origin, requestLog, '/paginas/esportes.html');
    requestCountBeforeData = requestLog.length;
    await loadBrowserData(browser);
    assert.equal(requestLog.length, requestCountBeforeData);
    assert.deepEqual(JSON.parse(browser.scoutStorage.getItem('scoutTeams')), []);
    browser.scoutAuth.logout();
    browser.scoutDeactivateLocalAccount();

    browser = createBrowser(storage, sessionStorage, origin, requestLog);
    await browser.scoutAuth.login('teste1', user1Password);
    assert.equal(browser.scoutAuth.currentUser().id, user1.id);
    browser = createBrowser(storage, sessionStorage, origin, requestLog, '/paginas/esportes.html');
    requestCountBeforeData = requestLog.length;
    await loadBrowserData(browser);
    assert.equal(requestLog.length, requestCountBeforeData);
    assert.deepEqual(JSON.parse(browser.scoutStorage.getItem('scoutTeams')), [
        { id: 'team-a', nome: 'Time da conta A' }
    ]);

    const savedAccounts = JSON.parse(storage.getItem('scoutLocalAccounts'));
    assert.equal(savedAccounts.length, 2);
    assert.equal(JSON.stringify(savedAccounts).includes(user1Password), false);
    assert.equal(JSON.stringify(savedAccounts).includes(user2Password), false);
    assert.equal(requestLog.every(request => !request.body.includes(user1Password)
        && !request.body.includes(user2Password)), true);
    assert.equal(requestLog.every(request => !request.url.includes('teste1')
        && !request.url.includes('teste2')), true);
});

test('new local accounts can be created without any previous account data', async () => {
    const storage = new Storage();
    const sessionStorage = new Storage();
    const requestLog = [];
    const warnings = [];
    const origin = 'http://127.0.0.1:3000';
    const fetchWithoutLegacyEndpoint = async url => {
        if (url.pathname === '/api/legacy-accounts') {
            return new Response('Not found', { status: 404 });
        }
        throw new Error(`Unexpected request: ${url.pathname}`);
    };
    const browser = createBrowser(
        storage,
        sessionStorage,
        origin,
        requestLog,
        '/paginas/cadastro.html',
        fetchWithoutLegacyEndpoint,
        { warn: (...args) => warnings.push(args) }
    );
    const password = `Fresh-${webcrypto.randomUUID()}-Local!`;

    const user = await browser.scoutAuth.register('fresh-user', password);
    assert.ok(user.id);
    assert.equal(user.username, 'fresh-user');
    assert.equal(sessionStorage.getItem('scoutActiveUser'), null);
    assert.equal(warnings.length, 1);
    await assert.rejects(
        browser.scoutAuth.register('FRESH-USER', `Other-${webcrypto.randomUUID()}-Local!`),
        /já está cadastrado/
    );

    await browser.scoutAuth.login('fresh-user', password);
    assert.equal(browser.scoutAuth.currentUser().id, user.id);
    browser.scoutAuth.logout();
    assert.equal(browser.scoutAuth.currentUser(), null);
    await browser.scoutAuth.login('fresh-user', password);
    assert.equal(browser.scoutAuth.currentUser().id, user.id);
    assert.equal(JSON.stringify(JSON.parse(storage.getItem('scoutLocalAccounts'))).includes(password), false);
});

test('local data API requires a user id and accepts only same-origin writes', async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-local-api-'));
    const app = createApp({ databasePath: path.join(directory, 'scout.sqlite') });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        app.locals.close();
        fs.rmSync(directory, { recursive: true, force: true });
    });

    let result = await jsonRequest(origin, '/api/data');
    assert.equal(result.response.status, 400);
    result = await jsonRequest(origin, '/api/data', {
        method: 'PUT',
        headers: { Origin: 'http://example.com' },
        body: {
            userId: 'user-test',
            data: { teams: [], actions: {}, preferences: {}, session: {} }
        }
    });
    assert.equal(result.response.status, 403);
});

test('accounts created with an older username reuse its existing local data ID', async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-legacy-data-'));
    const databasePath = path.join(directory, 'scout.sqlite');
    const database = new Database(databasePath);
    database.exec(`
        CREATE TABLE users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            username_key TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            auth_version INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE user_data (
            user_id TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);
    const legacyData = {
        teams: [{ id: 'legacy-team', nome: 'Time já cadastrado' }],
        actions: {},
        preferences: {},
        session: {}
    };
    database.prepare('INSERT INTO users (id, username, username_key, password_hash) VALUES (?, ?, ?, ?)')
        .run('legacy-id', 'LegacyUser', 'legacyuser', 'old-hash');
    database.prepare('INSERT INTO user_data (user_id, payload) VALUES (?, ?)')
        .run('legacy-id', JSON.stringify(legacyData));
    database.close();

    const app = createApp({ databasePath });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        app.locals.close();
        fs.rmSync(directory, { recursive: true, force: true });
    });

    const storage = new Storage();
    const sessionStorage = new Storage();
    const requestLog = [];
    const password = `Legacy-${webcrypto.randomUUID()}-Local!`;
    const browser = createBrowser(storage, sessionStorage, origin, requestLog);
    const user = await browser.scoutAuth.register('LegacyUser', password);
    assert.equal(user.id, 'legacy-id');
    await browser.scoutAuth.login('legacyuser', password);
    let result = await jsonRequest(origin, `/api/data?userId=${encodeURIComponent(user.id)}`);
    assert.deepEqual(result.body.data, legacyData);

    const newerData = {
        teams: [{ id: 'legacy-team', nome: 'Nome atualizado' }],
        actions: {},
        preferences: {},
        session: {}
    };
    result = await jsonRequest(origin, '/api/data', {
        method: 'PUT',
        body: { userId: user.id, data: newerData }
    });
    assert.equal(result.response.status, 204);
    result = await jsonRequest(origin, `/api/data?userId=${encodeURIComponent(user.id)}`);
    assert.deepEqual(result.body.data, newerData);
    assert.equal(app.locals.database.prepare('SELECT COUNT(*) AS count FROM user_data').get().count, 1);
    assert.equal(requestLog.every(request => !request.url.includes('LegacyUser')
        && !request.body.includes(password)), true);
});
