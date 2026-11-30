(() => {
    const cacheKeys = ['scoutTeams', 'scoutData', 'scoutSession', 'scoutPreferences'];
    const nativeStorage = window.localStorage;
    const emptySnapshot = () => ({ teams: [], actions: {}, preferences: {}, session: {} });
    let activeUserId = '';
    let activeStorage = null;
    let pendingSnapshot = null;
    let saveTimer = null;
    let writeQueue = Promise.resolve(true);
    let waiters = [];

    function showUserError(message) {
        let indicator = document.getElementById('scout-user-error');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.id = 'scout-user-error';
            indicator.setAttribute('role', 'status');
            indicator.setAttribute('aria-live', 'polite');
            indicator.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:10000;max-width:min(360px,calc(100vw - 32px));padding:10px 14px;border:1px solid #dc2626;border-radius:10px;background:#fff;color:#17232d;box-shadow:0 6px 24px #17232d22;font:500 13px/1.45 system-ui,sans-serif';
            document.body.appendChild(indicator);
        }
        indicator.textContent = message;
    }

    function createAccountStorage(userId) {
        const prefix = `scout-account:${encodeURIComponent(userId)}:`;
        const keys = () => {
            const result = [];
            for (let index = 0; index < nativeStorage.length; index += 1) {
                const key = nativeStorage.key(index);
                if (key && key.startsWith(prefix)) result.push(key.slice(prefix.length));
            }
            return result;
        };
        return {
            get length() {
                return keys().length;
            },
            key(index) {
                return keys()[index] ?? null;
            },
            getItem(key) {
                return nativeStorage.getItem(`${prefix}${String(key)}`);
            },
            setItem(key, value) {
                nativeStorage.setItem(`${prefix}${String(key)}`, String(value));
            },
            removeItem(key) {
                nativeStorage.removeItem(`${prefix}${String(key)}`);
            },
            clear() {
                keys().forEach(key => nativeStorage.removeItem(`${prefix}${key}`));
            }
        };
    }

    function readJson(key, fallback, storage) {
        const raw = storage.getItem(key);
        if (raw === null) return fallback;
        try {
            return JSON.parse(raw);
        } catch (error) {
            throw new Error(`O dado local "${key}" está inválido e foi preservado. Exporte uma cópia antes de corrigir esse arquivo.`, { cause: error });
        }
    }

    function readSnapshot(storage) {
        return {
            teams: readJson('scoutTeams', [], storage),
            actions: readJson('scoutData', {}, storage),
            preferences: readJson('scoutPreferences', {}, storage),
            session: readJson('scoutSession', {}, storage)
        };
    }

    function hasScoutRecords(snapshot) {
        const hasTeams = Array.isArray(snapshot.teams) && snapshot.teams.length > 0;
        const hasActions = Array.isArray(snapshot.actions)
            ? snapshot.actions.length > 0
            : Boolean(snapshot.actions && typeof snapshot.actions === 'object'
                && Object.keys(snapshot.actions).length);
        const hasPreferences = Boolean(snapshot.preferences && typeof snapshot.preferences === 'object'
            && Object.keys(snapshot.preferences).length);
        return hasTeams || hasActions || hasPreferences;
    }

    function writeSnapshot(snapshot, storage) {
        storage.setItem('scoutTeams', JSON.stringify(snapshot.teams));
        storage.setItem('scoutData', JSON.stringify(snapshot.actions));
        storage.setItem('scoutPreferences', JSON.stringify(snapshot.preferences));
        storage.setItem('scoutSession', JSON.stringify(snapshot.session));
    }

    function clearLegacyStorage() {
        cacheKeys.concat(['scoutCacheUserId', 'scoutLocalDirty', 'scoutLegacyMigration'])
            .forEach(key => nativeStorage.removeItem(key));
    }

    function saveLocalSnapshot(snapshot) {
        if (!activeStorage) throw new Error('O armazenamento local da conta ainda não foi inicializado.');
        writeSnapshot(snapshot, activeStorage);
    }

    function scheduleSave() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            saveTimer = null;
            flushPending();
        }, 200);
    }

    function flushPending() {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        if (!pendingSnapshot) return writeQueue;

        const snapshot = pendingSnapshot;
        const currentWaiters = waiters;
        pendingSnapshot = null;
        waiters = [];
        writeQueue = writeQueue.then(() => {
            saveLocalSnapshot(snapshot.data);
            if (activeStorage.getItem('scoutLocalDirty') === snapshot.revision) {
                activeStorage.removeItem('scoutLocalDirty');
            }
            currentWaiters.forEach(resolve => resolve(true));
            return true;
        }).catch(() => {
            showUserError('Não foi possível salvar suas alterações. Tente novamente.');
            currentWaiters.forEach(resolve => resolve(false));
            return false;
        });
        return writeQueue;
    }

    function downloadLegacySnapshot(snapshot) {
        const content = JSON.stringify(snapshot, null, 2);
        const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `scout-esportivo-dados-legados-${Date.now()}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function initializeData(user) {
        if (!user) return;
        activeUserId = user.id;
        const accountStorage = createAccountStorage(user.id);
        const accountSnapshot = readSnapshot(accountStorage);
        const accountOwner = accountStorage.getItem('scoutCacheUserId') || '';
        const legacySnapshot = readSnapshot(nativeStorage);
        const legacyOwner = nativeStorage.getItem('scoutCacheUserId') || '';
        const localOwner = `local:${user.id}`;
        const accountHasRecords = hasScoutRecords(accountSnapshot);
        const legacyHasRecords = hasScoutRecords(legacySnapshot);
        const legacyBelongsToAnotherLocalAccount = legacyOwner.startsWith('local:')
            && legacyOwner !== localOwner;
        const unclaimedLegacyRecords = legacyHasRecords
            && !legacyBelongsToAnotherLocalAccount
            && legacyOwner !== localOwner;
        let importedLegacy = false;

        if (accountOwner && accountOwner !== localOwner) {
            throw new Error('O cache desta conta local não corresponde ao usuário autenticado. Os dados foram preservados; feche e reabra o aplicativo.');
        }
        let snapshot = accountSnapshot;
        if (!accountOwner && !accountHasRecords && legacyOwner === localOwner && legacyHasRecords) {
            snapshot = legacySnapshot;
        } else if (!accountHasRecords && unclaimedLegacyRecords) {
            const confirmed = window.confirm(
                'Encontramos informações de uma versão anterior do Scout. Deseja importá-las para esta conta? Confirme somente se pertencem a você. Se cancelar, nada será alterado.'
            );
            if (!confirmed) {
                throw new Error('Os dados antigos foram preservados e não foram importados. Entre com a conta correta ou confirme a importação para continuar.');
            }
            snapshot = legacySnapshot;
            importedLegacy = true;
        }

        if (unclaimedLegacyRecords && !importedLegacy) {
            const confirmed = window.confirm(
                'Há informações de uma versão anterior que podem ser substituídas ao carregar esta conta. Uma cópia será baixada antes de continuar. Deseja prosseguir?'
            );
            if (!confirmed) {
                throw new Error('Os dados antigos foram preservados. Entre na conta correta antes de continuar.');
            }
            downloadLegacySnapshot(legacySnapshot);
        }

        clearLegacyStorage();
        window.scoutStorage = accountStorage;
        writeSnapshot(snapshot || emptySnapshot(), accountStorage);
        accountStorage.setItem('scoutCacheUserId', localOwner);
        accountStorage.removeItem('scoutLocalDirty');
        activeStorage = accountStorage;
    }

    window.queueScoutLocalSave = function queueScoutLocalSave(kind) {
        if (!activeUserId) {
            showUserError('Não foi possível salvar suas alterações. Atualize a página e tente novamente.');
            return Promise.resolve(false);
        }
        if (!['teams', 'actions', 'preferences', 'session'].includes(kind)) {
            return Promise.reject(new Error(`Tipo de dado local desconhecido: ${kind}`));
        }
        try {
            const revision = `${Date.now()}-${crypto.randomUUID?.() || Math.random().toString(16).slice(2)}`;
            pendingSnapshot = { data: readSnapshot(window.scoutStorage), revision };
            window.scoutStorage.setItem('scoutLocalDirty', revision);
        } catch {
            showUserError('Não foi possível salvar suas alterações. Tente novamente.');
            return Promise.resolve(false);
        }
        const result = new Promise(resolve => waiters.push(resolve));
        scheduleSave();
        return result;
    };

    window.scoutFlushPending = flushPending;
    window.scoutDeactivateLocalAccount = () => {
        activeUserId = '';
        activeStorage = null;
        window.scoutStorage = nativeStorage;
        pendingSnapshot = null;
        waiters.forEach(resolve => resolve(false));
        waiters = [];
    };
    window.scoutSetLocalStatus = () => showUserError('Não foi possível salvar suas alterações. Tente novamente.');
    window.SCOUT_DATA_READY = window.SCOUT_AUTH_READY.then(({ user }) => initializeData(user)).catch(error => {
        showUserError('Não foi possível carregar suas informações. Atualize a página e tente novamente.');
        throw error;
    });

    window.addEventListener('pagehide', () => {
        if (pendingSnapshot) flushPending();
    });
})();
