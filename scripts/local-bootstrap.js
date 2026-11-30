(() => {
    const page = location.pathname.split('/').pop().toLowerCase();
    const authPages = new Set(['login.html', 'cadastro.html']);
    const isAuthPage = authPages.has(page);
    const accountsKey = 'scoutLocalAccounts';
    const sessionKey = 'scoutActiveUser';
    const passwordIterations = 150000;
    window.scoutStorage = window.localStorage;

    function normalizeUsername(value) {
        return String(value || '').trim().normalize('NFKC');
    }

    function usernameKey(value) {
        return normalizeUsername(value).toLocaleLowerCase('pt-BR');
    }

    function readAccounts() {
        const raw = window.localStorage.getItem(accountsKey);
        if (raw === null) return [];
        const accounts = JSON.parse(raw);
        if (!Array.isArray(accounts)) throw new Error('O cadastro local está inválido; os dados foram preservados.');
        return accounts;
    }

    function bytesToBase64(bytes) {
        let binary = '';
        bytes.forEach(byte => { binary += String.fromCharCode(byte); });
        return btoa(binary);
    }

    function base64ToBytes(value) {
        return Uint8Array.from(atob(value), character => character.charCodeAt(0));
    }

    async function derivePasswordHash(password, salt) {
        if (!window.crypto?.subtle) {
            throw new Error('A criptografia local não está disponível neste navegador. Abra o aplicativo em 127.0.0.1.');
        }
        const key = await window.crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode(password),
            'PBKDF2',
            false,
            ['deriveBits']
        );
        const bits = await window.crypto.subtle.deriveBits({
            name: 'PBKDF2',
            salt,
            iterations: passwordIterations,
            hash: 'SHA-256'
        }, key, 256);
        return bytesToBase64(new Uint8Array(bits));
    }

    function currentUser() {
        const id = window.sessionStorage.getItem(sessionKey);
        if (!id) return null;
        const user = readAccounts().find(account => account.id === id);
        if (!user) {
            window.sessionStorage.removeItem(sessionKey);
            return null;
        }
        return { id: user.id, username: user.username };
    }

    async function register(usernameInput, password) {
        const username = normalizeUsername(usernameInput);
        const key = usernameKey(username);
        if (!/^[\p{L}\p{N}._-]{3,30}$/u.test(username)) {
            throw new Error('O nome de usuário deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.');
        }
        if (Array.from(password).length < 8 || Array.from(password).length > 128) {
            throw new Error('A senha deve ter entre 8 e 128 caracteres.');
        }
        const accounts = readAccounts();
        if (accounts.some(account => account.usernameKey === key)) {
            throw new Error('Este nome de usuário já está cadastrado. Escolha outro.');
        }

        let legacyAccount = null;
        try {
            const legacyResponse = await fetch('/api/legacy-accounts', {
                credentials: 'omit',
                cache: 'no-store'
            });
            if (!legacyResponse.ok) {
                throw new Error(`Consulta de dados anteriores indisponível (HTTP ${legacyResponse.status}).`);
            }
            const legacyResult = await legacyResponse.json();
            legacyAccount = Array.isArray(legacyResult.accounts)
                ? legacyResult.accounts.find(account => usernameKey(account.username) === key)
                : null;
        } catch (error) {
            console.warn('A conta será criada sem associar dados locais anteriores.', error);
        }

        const salt = window.crypto.getRandomValues(new Uint8Array(16));
        const user = {
            id: legacyAccount?.id || window.crypto.randomUUID(),
            username,
            usernameKey: key,
            salt: bytesToBase64(salt),
            passwordHash: await derivePasswordHash(password, salt)
        };
        accounts.push(user);
        window.localStorage.setItem(accountsKey, JSON.stringify(accounts));
        return { id: user.id, username: user.username };
    }

    async function login(usernameInput, password) {
        const key = usernameKey(usernameInput);
        const user = readAccounts().find(account => account.usernameKey === key);
        if (!user) throw new Error('Nome de usuário ou senha inválidos.');
        const hash = await derivePasswordHash(password, base64ToBytes(user.salt));
        if (hash !== user.passwordHash) throw new Error('Nome de usuário ou senha inválidos.');
        window.sessionStorage.setItem(sessionKey, user.id);
        return { id: user.id, username: user.username };
    }

    window.scoutAuth = {
        currentUser,
        login,
        logout() {
            window.sessionStorage.removeItem(sessionKey);
            window.SCOUT_USER = null;
        },
        register
    };

    function showStartupError() {
        if (isAuthPage) {
            document.dispatchEvent(new CustomEvent('scout:auth-config-error', { detail: error }));
            return;
        }
        let panel = document.getElementById('scout-startup-error');
        if (!panel) {
            panel = document.createElement('section');
            panel.id = 'scout-startup-error';
            panel.setAttribute('role', 'alert');
            panel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;gap:12px;padding:24px;background:#f8fafc;color:#17232d;font:16px/1.5 system-ui,sans-serif;text-align:center';
            document.body.appendChild(panel);
        }
        panel.replaceChildren();
        const title = document.createElement('h1');
        title.textContent = 'Não foi possível abrir o aplicativo';
        const message = document.createElement('p');
        message.textContent = 'Atualize a página e tente novamente. Se o problema persistir, procure o suporte.';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Tentar novamente';
        retry.addEventListener('click', () => location.reload());
        panel.append(title, message, retry);
    }

    try {
        const user = window.scoutAuth.currentUser();
        window.SCOUT_USER = user;
        if (isAuthPage && user) {
            location.replace('esportes.html');
        } else if (!isAuthPage && !user) {
            const destination = `${location.pathname.split('/').pop()}${location.search}`;
            location.replace(`login.html?redirect=${encodeURIComponent(destination)}`);
        }
        window.SCOUT_AUTH_READY = Promise.resolve({ user });
        if (!isAuthPage && user) {
            const addLogoutButton = () => {
                const navigation = document.querySelector('.tool-nav-group');
                if (!navigation || navigation.querySelector('[data-auth-logout]')) return;
                const button = document.createElement('button');
                button.className = 'auth-logout';
                button.type = 'button';
                button.dataset.authLogout = '';
                button.textContent = 'Sair';
                navigation.appendChild(button);
            };
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', addLogoutButton, { once: true });
            } else {
                addLogoutButton();
            }
        }
    } catch (error) {
        window.SCOUT_AUTH_READY = Promise.reject(error);
        window.SCOUT_AUTH_READY.catch(showStartupError);
        showStartupError(error);
    }

    window.onScoutReady = callback => {
        Promise.all([
            window.SCOUT_AUTH_READY,
            window.SCOUT_DATA_READY || Promise.resolve()
        ]).then(([auth]) => {
            if (!auth.user) return;
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', callback, { once: true });
            } else {
                callback();
            }
        }).catch(showStartupError);
    };
})();
