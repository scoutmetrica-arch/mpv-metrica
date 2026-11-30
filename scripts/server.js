const http = require('http');
const path = require('path');
const express = require('express');
const { openDatabase } = require('./local-data-store');

const host = '127.0.0.1';
const port = Number(process.env.PORT) || 3000;
const root = path.resolve(__dirname, '..');
const databasePath = process.env.SCOUT_DB_PATH
    ? path.resolve(process.env.SCOUT_DB_PATH)
    : path.join(root, 'data', 'scout-esportivo.sqlite');
const privateDatabaseFiles = new Set([
    databasePath,
    `${databasePath}-wal`,
    `${databasePath}-shm`
].map(file => path.resolve(file)));

function isLocalRequestHost(value) {
    if (!value) return false;
    try {
        const hostname = new URL(`http://${value}`).hostname;
        return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
    } catch {
        return false;
    }
}

function createApp(options = {}) {
    const store = openDatabase(options.databasePath || databasePath);
    const app = express();

    app.disable('x-powered-by');
    app.use((request, response, next) => {
        response.set({
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
            'X-Frame-Options': 'DENY',
            'Cache-Control': 'no-store'
        });
        if (!isLocalRequestHost(request.get('host'))) {
            response.status(403).send('Acesso permitido somente pelo computador local.');
            return;
        }
        next();
    });
    app.use(express.json({ limit: '52mb', strict: true }));

    function requireSameOrigin(request, response, next) {
        const origin = request.get('origin');
        if (!origin || origin !== `http://${request.get('host')}`) {
            response.status(403).json({ error: 'Origem da solicitação não autorizada.' });
            return;
        }
        next();
    }

    app.get('/api/legacy-accounts', (request, response) => {
        response.json({ accounts: store.legacyAccounts() });
    });

    app.get('/api/data', (request, response, next) => {
        const userId = request.query.userId;
        if (typeof userId !== 'string' || !userId) {
            response.status(400).json({ error: 'Informe o identificador local da conta.' });
            return;
        }
        try {
            response.json(store.getData(userId));
        } catch (error) {
            next(error);
        }
    });

    app.put('/api/data', requireSameOrigin, (request, response) => {
        const { userId, data } = request.body || {};
        if (typeof userId !== 'string' || !userId) {
            response.status(400).json({ error: 'Informe o identificador local da conta.' });
            return;
        }
        const result = store.saveData(userId, data);
        if (result.error) {
            response.status(400).json({ error: result.error });
            return;
        }
        response.status(204).end();
    });

    app.use((request, response, next) => {
        if (/^\/(?:mvp|mpv)_\d+(?:\/|$)/.test(request.path)) {
            response.status(404).send('Esta versão histórica do aplicativo não está disponível.');
            return;
        }
        next();
    });

    app.use((request, response, next) => {
        if (/^\/(?:node_modules|test|package(?:-lock)?\.json|scripts\/(?:server|local-data-store)\.js)(?:\/|$)/i.test(request.path)) {
            response.status(404).send('Arquivo não encontrado.');
            return;
        }
        const requestedFile = path.resolve(root, `.${request.path}`);
        if (privateDatabaseFiles.has(requestedFile)) {
            response.status(404).send('Arquivo não encontrado.');
            return;
        }
        next();
    });

    app.get('/esportes.html', (request, response) => {
        response.redirect(302, '/paginas/esportes.html');
    });

    app.use(express.static(root, {
        dotfiles: 'deny',
        index: 'index.html',
        fallthrough: true,
        setHeaders(response) {
            response.setHeader('X-Content-Type-Options', 'nosniff');
        }
    }));

    app.use((error, request, response, next) => {
        if (response.headersSent) {
            next(error);
            return;
        }
        console.error(`[${request.method} ${request.path}] ${error.message}`);
        if (request.path.startsWith('/api/')) {
            const status = error.status === 400 || error.status === 413 ? error.status : 500;
            response.status(status).json({
                error: status === 400
                    ? 'O corpo da solicitação não contém JSON válido.'
                    : status === 413
                        ? 'A solicitação excede o limite permitido.'
                        : 'O servidor local não conseguiu concluir a solicitação.'
            });
            return;
        }
        response.status(500).send('O servidor local não conseguiu carregar a página.');
    });

    app.locals.database = store.database;
    app.locals.close = () => store.database.close();
    return app;
}

if (require.main === module) {
    const app = createApp();
    const server = http.createServer(app);
    server.listen(port, host, () => {
        console.log(`Scout Esportivo local disponível em http://${host}:${port}`);
        console.log(`Banco SQLite: ${databasePath}`);
    });
    server.on('close', () => app.locals.close());
}

module.exports = { createApp };
