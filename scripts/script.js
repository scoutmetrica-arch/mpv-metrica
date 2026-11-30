window.onScoutReady(() => {
    // Uma posição pode ter várias ações. Cada item também guarda o esporte e os detalhes.
    const SCOUT_STORAGE_KEY = 'scoutData';
    const routeParams = new URLSearchParams(location.search);
    const storedSession = window.readScoutSession?.() || {};
    const routeTeam = window.getScoutTeam?.(routeParams.get('id') || routeParams.get('timeId') || storedSession.timeSelecionado);
    const routeMatchId = routeParams.get('partidaId')
        || (storedSession.timeSelecionado === routeTeam?.id ? storedSession.partidaSelecionada : '')
        || '';
    if (routeTeam && (routeParams.has('id') || routeParams.has('timeId') || routeParams.has('partidaId')
        || storedSession.timeSelecionado === routeTeam.id)) {
        window.setScoutTeamContext(routeTeam, routeMatchId);
    }
    let scoutData = loadScoutData();
    let selectedScoutKey = null;
    let editingActionIndex = null;
    let selectedPosition = { row: -1, col: -1 };
    const session = window.readScoutSession?.() || {};
    let selectedSport = session.esporte || 'basquete';
    let selectedSurface = session.superficie || 'assoalho';
    let players = Array.isArray(session.jogadores) ? session.jogadores : [];
    const GRID_COLUMNS = 53;
    const GRID_ROWS = 30;

    function loadScoutData() {
        try {
            const storedData = JSON.parse(window.scoutStorage.getItem(SCOUT_STORAGE_KEY) || '{}');
            if (Array.isArray(storedData)) {
                return storedData.reduce((groupedData, action) => {
                    action.id = action.id || createActionId();
                    const position = action.posicao || {};
                    const key = `${(position.linha || 1) - 1}-${(position.coluna || 1) - 1}`;
                    groupedData[key] = groupedData[key] || [];
                    groupedData[key].push(action);
                    return groupedData;
                }, {});
            }
            if (!storedData || typeof storedData !== 'object') return {};
            Object.values(storedData).forEach(actions => actions.forEach(action => {
                action.id = action.id || createActionId();
            }));
            return storedData;
        } catch (error) {
            return {};
        }
    }

    function saveScoutData() {
        const previousData = JSON.parse(window.scoutStorage.getItem(SCOUT_STORAGE_KEY) || '{}');
        try {
            window.scoutStorage.setItem(SCOUT_STORAGE_KEY, JSON.stringify(scoutData));
        } catch (error) {
            window.scoutSetLocalStatus?.();
            throw error;
        }
        window.queueScoutLocalSave?.('actions', scoutData, previousData);
    }

    function createActionId() {
        if (window.crypto?.randomUUID) return window.crypto.randomUUID();
        return `scout-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    // Matriz central: superfície -> esporte -> modalidade, períodos e ações.
    const sportSurfaceConfig = {
        assoalho: {
            basquete: createConfig('Basquete', ['1º quarto', '2º quarto', '3º quarto', '4º quarto', 'Prorrogação'], {
                'Arremesso': shotFields(['2 pontos', '3 pontos', 'Lance livre'], ['Convertido', 'Errado'], ['Catch and shoot', 'Após drible', 'Parado', 'Em movimento'], ['Direita', 'Esquerda', 'Ambas']),
                'Cesta de 2 pontos': [], 'Cesta de 3 pontos': [],
                'Lance livre': resultField(['Convertido', 'Errado']), 'Passe': resultField(['Completo', 'Incompleto']), 'Assistência': [],
                'Rebote ofensivo': [], 'Rebote defensivo': [], 'Roubo de bola': [], 'Toco': [], 'Turnover': [], 'Falta': [], 'Bloqueio': []
            }),
            futebol: createConfig('Futsal', ['1º tempo', '2º tempo', 'Prorrogação'], futsalActions()),
            handebol: createConfig('Handebol', ['1º tempo', '2º tempo', 'Prorrogação'], handballActions())
        },
        areia: {
            futebol: createConfig('Futebol de Areia', ['1º tempo', '2º tempo', 'Prorrogação'], beachSoccerActions())
        },
        grama: {
            futebol: createConfig('Futebol de Campo', ['1º tempo', '2º tempo', 'Prorrogação'], fieldSoccerActions())
        }
    };

    function createConfig(modality, periods, actions) {
        return { modality, periods, actions };
    }

    function field(name, label, options) {
        return [name, label, options];
    }

    function resultField(options) {
        return [field('resultado', 'Resultado', options)];
    }

    function shotFields(types, results, situations, hands) {
        return [field('tipoArremesso', 'Tipo de arremesso', types), field('resultado', 'Resultado', results), field('situacao', 'Situação', situations), field('mao', 'Mão', hands)];
    }

    function finalizationFields() {
        return [field('resultado', 'Resultado', ['Gol', 'Defesa do goleiro', 'Para fora', 'Trave', 'Bloqueado']), field('tipoFinalizacao', 'Tipo de finalização', ['Pé direito', 'Pé esquerdo', 'Cabeceio', 'Outro']), field('situacao', 'Situação', ['Dentro da área', 'Fora da área', 'Contra-ataque', 'Bola parada', 'Após passe', 'Após drible'])];
    }

    function futsalActions() {
        return { 'Passe': [], 'Finalização': finalizationFields(), 'Gol': [], 'Assistência': [], 'Drible': [], 'Condução': [], 'Tabela': [], 'Chute': [], 'Desarme': [], 'Interceptação': [], 'Bloqueio': [], 'Recuperação de bola': [], 'Perda de bola': [], 'Pressão': [], 'Falta': [], 'Cartão': [], 'Bola parada': [], 'Tiro livre': [], 'Pênalti': [], 'Contra-ataque': [] };
    }

    function beachSoccerActions() {
        return { 'Passe': [], 'Finalização': finalizationFields(), 'Gol': [], 'Assistência': [], 'Drible': [], 'Condução': [], 'Chute': [], 'Defesa': [], 'Desarme': [], 'Interceptação': [], 'Recuperação de bola': [], 'Falta': [], 'Cartão': [], 'Bola parada': [] };
    }

    function fieldSoccerActions() {
        return { 'Passe': [], 'Passe progressivo': [], 'Cruzamento': [], 'Lançamento': [], 'Finalização': finalizationFields(), 'Gol': [], 'Assistência': [], 'Drible': [], 'Condução': [], 'Desarme': [], 'Interceptação': [], 'Corte': [], 'Recuperação de bola': [], 'Perda de bola': [], 'Pressão': [], 'Falta': [], 'Cartão amarelo': [], 'Cartão vermelho': [], 'Escanteio': [], 'Impedimento': [], 'Bola parada': [], 'Pênalti': [] };
    }

    function handballActions() {
        return { 'Passe': [], 'Assistência': [], 'Drible': [], 'Finta': [], 'Penetração': [], 'Arremesso': [field('resultado', 'Resultado', ['Gol', 'Defesa do goleiro', 'Para fora', 'Trave', 'Bloqueado']), field('tipoArremesso', 'Tipo de arremesso', ['Em apoio', 'Em suspensão', '7 metros', 'Ponta', '9 metros', '6 metros', 'Contra-ataque']), field('mao', 'Mão', ['Direita', 'Esquerda'])], 'Gol': [], 'Contra-ataque': [], 'Bloqueio': [], 'Desarme': [], 'Interceptação': [], 'Bloqueio de arremesso': [], 'Roubo de bola': [], 'Falta': [], 'Exclusão de 2 minutos': [], 'Recuperação de bola': [], 'Perda de bola': [] };
    }

    // Lógica dos Botões de Imagens e Ambiente
    const buttons = document.querySelectorAll('.img-btn');
    const mainImage = document.getElementById('main-image');
    const mainImageContainer = document.querySelector('.main-image-container');

    const scoutPanel = document.getElementById('scout-panel');
    const scoutForm = document.getElementById('scout-form');
    const selectedPositionLabel = document.getElementById('selected-position-label');
    const scoutStatus = document.getElementById('scout-status');
    const modalityLabel = document.getElementById('modality-label');
    const csvUpload = document.getElementById('csv-upload');
    const sessionSummary = document.getElementById('session-summary');
    const savedTeamSelect = document.getElementById('saved-team-select');
    const playerSessionStatus = document.getElementById('player-session-status');
    const playerField = document.getElementById('player');
    const selectedPlayerName = document.getElementById('selected-player-name');
    const actionSideField = document.getElementById('action-side');
    const teamField = document.getElementById('team');
    const numberField = document.getElementById('number');
    const period = document.getElementById('period');
    const actionType = document.getElementById('action-type');
    const actionDetails = document.getElementById('action-details');
    const registeredActionsList = document.getElementById('registered-actions-list');
    const cancelEditButton = document.getElementById('cancel-edit');
    const quickPeriodField = document.getElementById('quick-period');
    const quickMainActions = document.getElementById('quick-main-actions');
    const quickOtherActions = document.getElementById('quick-other-actions-list');
    const quickHistory = document.getElementById('quick-action-history');
    const quickStatus = document.getElementById('quick-scout-status');
    const quickUndoButton = document.getElementById('quick-undo');
    const quickPlayerButtons = document.getElementById('quick-player-buttons');
    const legacyEditor = document.getElementById('legacy-scout-editor');
    const clockDisplay = document.getElementById('scout-clock-display');
    const clockMinutes = document.getElementById('scout-clock-minutes');
    const clockSeconds = document.getElementById('scout-clock-seconds');
    const clockSetButton = document.getElementById('scout-clock-set');
    const clockStartButton = document.getElementById('scout-clock-start');
    const clockPauseButton = document.getElementById('scout-clock-pause');
    const clockContinueButton = document.getElementById('scout-clock-continue');
    const clockResetButton = document.getElementById('scout-clock-reset');
    const clockContextKey = `${session.timeSelecionado || ''}|${session.partidaSelecionada || ''}`;
    const clockContextMatches = session.scoutClockContextKey === clockContextKey;
    let clockElapsedMs = clockContextMatches
        ? Math.max(0, Number(session.scoutClockElapsedMs) || 0)
        : 0;
    let clockStartedAt = 0;
    let clockRunning = false;
    let clockHasStarted = clockContextMatches && Boolean(session.scoutClockHasStarted);
    let clockInterval = null;
    let clockLastPersistedSecond = Math.floor(clockElapsedMs / 1000);
    let selectedQuickPlayerId = session.scoutCurrentPlayerId || null;
    let nextActionSequence = Math.max(0, ...Object.values(scoutData).flat().map(action => Number(action.registroSequencia) || 0)) + 1;

    function parseCsvLine(line, separator) {
        const fields = [];
        let field = '';
        let insideQuotes = false;

        for (let index = 0; index < line.length; index += 1) {
            const character = line[index];
            if (character === '"') {
                if (insideQuotes && line[index + 1] === '"') {
                    field += '"';
                    index += 1;
                } else {
                    insideQuotes = !insideQuotes;
                }
            } else if (character === separator && !insideQuotes) {
                fields.push(field.trim());
                field = '';
            } else {
                field += character;
            }
        }

        fields.push(field.trim());
        return fields;
    }

    function normalizeHeader(value) {
        return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function readPlayersFromCsv(text) {
        const lines = text.split(/\r?\n/).filter(line => line.trim());
        if (!lines.length) return [];

        const separator = lines[0].includes(';') ? ';' : ',';
        const rows = lines.map(line => parseCsvLine(line, separator));
        const headers = rows[0].map(normalizeHeader);
        const nameIndex = headers.findIndex(header => header.includes('nome') || header.includes('jogador') || header.includes('aluno'));
        const numberIndex = headers.findIndex(header => header.includes('numero') || header.includes('camisa') || header.includes('number'));
        const firstRowIsHeader = nameIndex !== -1 || numberIndex !== -1;
        const dataRows = firstRowIsHeader ? rows.slice(1) : rows;
        const resolvedNameIndex = nameIndex === -1 ? 0 : nameIndex;

        return dataRows.map(row => ({
            jogador: row[resolvedNameIndex] || '',
            numero: numberIndex === -1 ? '' : (row[numberIndex] || '')
        })).filter(player => player.jogador);
    }

    function renderPlayerOptions() {
        numberField.readOnly = true;
        playerField.innerHTML = '<option value="">Selecione um jogador</option>';
        const selectedTeam = teamField?.value || '';
        players.filter(player => !selectedTeam || player.time === selectedTeam).forEach(player => {
            const option = document.createElement('option');
            option.value = player.jogador;
            option.textContent = player.numero ? `${player.jogador} - camiseta ${player.numero}` : player.jogador;
            playerField.appendChild(option);
        });
        updateSelectedPlayerName();
    }

    function updateSelectedPlayerName() {
        const selectedPlayer = players.find(player => player.jogador === playerField.value);
        selectedPlayerName.classList.toggle('is-placeholder', !selectedPlayer);
        selectedPlayerName.textContent = selectedPlayer?.jogador
            || playerField.options[playerField.selectedIndex]?.textContent
            || 'Selecione um jogador';
    }

    function renderTeamOptions(selectedTeam = '') {
        if (!teamField) return;
        const teams = [...new Set(players.map(player => player.time).filter(Boolean))];
        teamField.innerHTML = teams.length
            ? '<option value="">Todos os times</option>' + teams.map(team => `<option value="${escapeHtml(team)}">${escapeHtml(team)}</option>`).join('')
            : '<option value="">Time não informado no arquivo</option>';
        teamField.value = teams.includes(selectedTeam) ? selectedTeam : '';
    }

    function renderSavedTeams() {
        if (!window.readScoutTeams) return;
        if (savedTeamSelect) {
            const teams = window.readScoutTeams();
            savedTeamSelect.innerHTML = '<option value="">Selecione um time</option>' + teams
                .map(team => `<option value="${escapeHtml(team.id)}">${escapeHtml(team.nome)}</option>`)
                .join('');
            savedTeamSelect.value = session.timeSelecionado || '';
        }
        renderSelectedTeamIdentity(session.timeSelecionado || '');
    }

    function renderSelectedTeamIdentity(teamId) {
        const identity = document.getElementById('scout-team-identity');
        const team = window.getScoutTeam?.(teamId);
        if (!identity || !team) {
            if (identity) identity.innerHTML = '';
            return;
        }
        identity.innerHTML = window.renderScoutTeamIdentity(team, 'medium');
    }

    function renderMatchContext() {
        const context = document.getElementById('scout-match-context');
        if (!context) return;
        const currentSession = window.readScoutSession?.() || {};
        const selectedTeam = window.getScoutTeam?.(currentSession.timeSelecionado);
        const selectedMatch = selectedTeam?.partidas?.find(match => match.id === currentSession.partidaSelecionada);
        context.innerHTML = selectedMatch
            ? `<strong>Partida selecionada</strong><span>${escapeHtml(selectedTeam.nome)} x ${escapeHtml(selectedMatch.adversario)}</span><span class="scout-score-note">Placar das ações registradas: ${window.getScoutMatchScore(selectedTeam, selectedMatch.id).team} — ${window.getScoutMatchScore(selectedTeam, selectedMatch.id).opponent}</span>`
            : '<strong>Partida selecionada</strong><span>Nenhuma partida selecionada. Você ainda pode registrar ações sem associá-las a uma partida.</span>';
    }

    function selectSavedTeam(teamId) {
        const team = window.getScoutTeam?.(teamId);
        if (!team) return;
        const teamPlayers = window.teamPlayersForScout(team);
        selectedSport = team.esporte;
        selectedSurface = team.superficie;
        players = teamPlayers;
        window.setScoutTeamContext?.(team);
        if (sessionSummary) sessionSummary.textContent = `${team.nome} | ${team.esporte} | ${window.scoutSurfaceLabel(team.superficie)} | ${players.length} jogador(es)`;
        if (playerSessionStatus) playerSessionStatus.textContent = `${players.length} jogador(es) carregado(s) do time.`;
        renderSelectedTeamIdentity(team.id);
        renderMatchContext();
        renderPlayerOptions();
        renderQuickPlayerButtons();
        renderTeamOptions();
        updateSportCompatibility();
        applyCourtVisual();
        renderSportFields();
    }

    function loadPlayersFromFile(file) {
        const reader = new FileReader();
        reader.addEventListener('load', event => {
            players = window.readScoutPlayersFromCsv ? window.readScoutPlayersFromCsv(event.target.result) : readPlayersFromCsv(event.target.result);
            window.saveScoutSession?.({ ...window.readScoutSession(), esporte: selectedSport, superficie: selectedSurface, jogadores: players });
            renderPlayerOptions();
            renderQuickPlayerButtons();
            renderTeamOptions();
            scoutStatus.textContent = `${players.length} jogador(es) carregado(s)`;
        });
        reader.readAsText(file);
    }

    function getCurrentSportConfig() {
        return sportSurfaceConfig[selectedSurface]?.[selectedSport];
    }

    function renderSelectOptions(select, options) {
        select.innerHTML = options.map(option => `<option value="${option}">${option}</option>`).join('');
    }

    function renderSportFields() {
        const config = getCurrentSportConfig();
        if (!config) return;
        const previousPeriod = quickPeriodField?.value;
        modalityLabel.textContent = config.modality;
        renderSelectOptions(period, config.periods);
        if (quickPeriodField) {
            renderSelectOptions(quickPeriodField, config.periods);
            quickPeriodField.value = config.periods.includes(previousPeriod) ? previousPeriod : config.periods[0];
        }
        renderSelectOptions(actionType, Object.keys(config.actions));
        renderActionDetails();
        renderQuickActionButtons();
        renderQuickActionHistory();
    }

    function updateSportCompatibility() {
        const availableSports = sportSurfaceConfig[selectedSurface] || {};
        buttons.forEach(button => {
            if (!button.dataset.sport) return;
            const isAvailable = Boolean(availableSports[button.dataset.sport]);
            button.disabled = !isAvailable;
            button.classList.toggle('is-selected', button.dataset.sport === selectedSport);
        });
        if (!availableSports[selectedSport]) {
            selectedSport = Object.keys(availableSports)[0] || '';
        }
        buttons.forEach(button => {
            if (button.dataset.sport) button.classList.toggle('is-selected', button.dataset.sport === selectedSport);
        });
        renderSportFields();
    }

    function renderActionDetails(data = {}) {
        const fields = getCurrentSportConfig().actions[actionType.value] || [];
        actionDetails.innerHTML = fields.map(([name, label, options]) => `
            <label>${label}<select id="detail-${name}" name="${name}">
                ${['resultado', 'tipoArremesso'].includes(name) ? '<option value="">Selecione</option>' : ''}
                ${options.map(option => `<option value="${option}">${option}</option>`).join('')}
            </select></label>
        `).join('');

        fields.forEach(([name]) => {
            const field = document.getElementById(`detail-${name}`);
            if (field && data[name]) field.value = data[name];
        });
    }

    function playerScoutId(player) {
        return [
            window.readScoutSession?.().timeSelecionado || player.timeId || player.time || '',
            player.id || '',
            player.numero || player.camiseta || '',
            player.jogador || ''
        ].join('|');
    }

    function saveQuickPlayer(playerId) {
        const currentSession = window.readScoutSession?.() || {};
        const recentIds = Array.isArray(currentSession.scoutRecentPlayerIds)
            ? currentSession.scoutRecentPlayerIds
            : [];
        const updatedRecentIds = playerId
            ? [playerId, ...recentIds.filter(id => id !== playerId)].slice(0, 5)
            : recentIds;
        window.saveScoutSession?.({
            ...currentSession,
            scoutCurrentPlayerId: playerId || '',
            scoutRecentPlayerIds: updatedRecentIds
        });
    }

    function renderQuickPlayerButtons() {
        if (!quickPlayerButtons) return;
        if (!players.some(player => playerScoutId(player) === selectedQuickPlayerId)) {
            selectedQuickPlayerId = null;
        }
        quickPlayerButtons.innerHTML = players.length
            ? players.map(player => {
                const playerId = playerScoutId(player);
                const isSelected = playerId === selectedQuickPlayerId;
                return `<button type="button" data-quick-player="${escapeHtml(playerId)}" aria-pressed="${isSelected}" class="${isSelected ? 'is-selected' : ''}">
                    <span>${escapeHtml(player.numero || player.camiseta || '--')}</span>
                    <strong>${escapeHtml(player.jogador)}</strong>
                </button>`;
            }).join('')
            : '<p class="empty-actions">Cadastre ou carregue jogadores para iniciar.</p>';
    }

    function renderQuickActionButtons() {
        if (!quickMainActions || !quickOtherActions) return;
        const config = getCurrentSportConfig();
        if (!config) return;
        const mainBySport = {
            basquete: ['Cesta de 2 pontos', 'Cesta de 3 pontos', 'Rebote ofensivo', 'Rebote defensivo', 'Assistência', 'Turnover'],
            futebol: ['Gol', 'Drible', 'Finalização', 'Perda de bola', 'Desarme', 'Interceptação', 'Cruzamento'],
            handebol: ['Arremesso', 'Gol', 'Drible', 'Penetração', 'Desarme', 'Interceptação']
        };
        const mainActions = (mainBySport[selectedSport] || [])
            .filter(action => Object.prototype.hasOwnProperty.call(config.actions, action));
        const otherActions = Object.keys(config.actions).filter(action => !mainActions.includes(action));
        const renderButtons = actions => actions.length ? actions.map(action => `
            <button type="button" data-quick-action="${escapeHtml(action)}">${escapeHtml(action)}</button>
        `).join('') : '<p class="empty-actions">Nenhuma outra ação disponível.</p>';
        quickMainActions.innerHTML = renderButtons(mainActions);
        quickOtherActions.innerHTML = renderButtons(otherActions);
    }

    function getScopedActionEntries() {
        const currentSession = window.readScoutSession?.() || {};
        const selectedTeam = window.getScoutTeam?.(currentSession.timeSelecionado);
        const selectedMatchId = currentSession.partidaSelecionada || '';
        return Object.entries(scoutData).flatMap(([key, actions]) => actions.map((action, index) => {
            const sameTeam = !currentSession.timeSelecionado
                || (action.timeId ? action.timeId === currentSession.timeSelecionado
                    : !action.time || !selectedTeam || action.time === selectedTeam.nome);
            const sameMatch = !selectedMatchId || action.partidaId === selectedMatchId;
            const sameSport = !action.esporte || action.esporte === selectedSport;
            return sameTeam && sameMatch && sameSport ? { key, index, action } : [];
        }).flat());
    }

    function renderQuickActionHistory() {
        if (!quickHistory) return;
        const allEntries = getScopedActionEntries()
            .sort((first, second) => (Number(second.action.registroSequencia) || 0)
                - (Number(first.action.registroSequencia) || 0));
        const entries = allEntries.slice(0, 8);
        if (!entries.length) {
            quickHistory.innerHTML = '<p class="empty-actions">Nenhuma ação registrada nesta partida.</p>';
        } else {
            quickHistory.innerHTML = entries.map(({ key, index, action }) => `
                <article class="quick-history-item">
                    <div>
                        <strong>${escapeHtml(action.tempo || '--:--')} — ${escapeHtml(action.numero || '--')} ${escapeHtml(action.jogador || 'Jogador não informado')} — ${escapeHtml(action.tipo)}</strong>
                        <span>${escapeHtml(action.periodo || 'Período não informado')}</span>
                    </div>
                    <button type="button" data-quick-edit="${escapeHtml(key)}" data-action-index="${index}">Editar</button>
                </article>
            `).join('');
        }
        quickUndoButton.disabled = !allEntries.length;
    }

    function formatClock(milliseconds) {
        const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
        return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
    }

    function currentClockMilliseconds() {
        return clockElapsedMs + (clockRunning ? performance.now() - clockStartedAt : 0);
    }

    function persistClock() {
        const currentSession = window.readScoutSession?.() || {};
        window.saveScoutSession?.({
            ...currentSession,
            scoutClockContextKey: clockContextKey,
            scoutClockElapsedMs: currentClockMilliseconds(),
            scoutClockHasStarted: clockHasStarted
        });
    }

    function renderClock() {
        const elapsed = currentClockMilliseconds();
        clockDisplay.textContent = formatClock(elapsed);
        const running = clockRunning;
        clockStartButton.disabled = running || clockHasStarted;
        clockPauseButton.disabled = !running;
        clockContinueButton.disabled = running || !clockHasStarted;
        clockSetButton.disabled = running;
        if (running) {
            const elapsedSeconds = Math.floor(elapsed / 1000);
            if (elapsedSeconds !== clockLastPersistedSecond) {
                clockLastPersistedSecond = elapsedSeconds;
                persistClock();
            }
        }
    }

    function startClock() {
        if (clockRunning) return;
        clockStartedAt = performance.now();
        clockRunning = true;
        clockHasStarted = true;
        clockLastPersistedSecond = Math.floor(clockElapsedMs / 1000);
        persistClock();
        if (clockInterval) clearInterval(clockInterval);
        clockInterval = setInterval(renderClock, 200);
        renderClock();
    }

    function pauseClock() {
        if (!clockRunning) return;
        clockElapsedMs = currentClockMilliseconds();
        clockRunning = false;
        clockLastPersistedSecond = Math.floor(clockElapsedMs / 1000);
        if (clockInterval) clearInterval(clockInterval);
        clockInterval = null;
        persistClock();
        renderClock();
    }

    function registerQuickAction(type) {
        const config = getCurrentSportConfig();
        const selectedPlayer = players.find(player => playerScoutId(player) === selectedQuickPlayerId);
        if (!selectedPlayer) {
            quickStatus.textContent = 'Selecione um jogador primeiro.';
            quickStatus.classList.add('has-feedback');
            setTimeout(() => quickStatus.classList.remove('has-feedback'), 1500);
            return false;
        }
        if (!Object.prototype.hasOwnProperty.call(config.actions, type)) {
            throw new Error(`A ação "${type}" não está configurada para este esporte.`);
        }
        const currentSession = window.readScoutSession?.() || {};
        const team = window.getScoutTeam?.(currentSession.timeSelecionado);
        const action = {
            id: createActionId(),
            esporte: selectedSport,
            superficie: selectedSurface,
            modalidade: config.modality,
            jogador: selectedPlayer.jogador,
            jogadorId: playerScoutId(selectedPlayer),
            lado: 'time',
            numero: String(selectedPlayer.numero || selectedPlayer.camiseta || ''),
            time: team?.nome || selectedPlayer.time || '',
            timeId: currentSession.timeSelecionado || selectedPlayer.timeId || '',
            partidaId: currentSession.partidaSelecionada || '',
            periodo: quickPeriodField.value || config.periods[0],
            tempo: formatClock(currentClockMilliseconds()),
            tipo: type,
            detalhes: {},
            observacao: '',
            posicao: selectedPosition.row >= 0 && selectedPosition.col >= 0 ? {
                linha: selectedPosition.row + 1,
                coluna: selectedPosition.col + 1,
                xPercent: ((selectedPosition.col + 0.5) / GRID_COLUMNS) * 100,
                yPercent: ((selectedPosition.row + 0.5) / GRID_ROWS) * 100
            } : null,
            registroSequencia: nextActionSequence++
        };
        scoutData.quick = scoutData.quick || [];
        scoutData.quick.push(action);
        saveScoutData();
        saveQuickPlayer(playerScoutId(selectedPlayer));
        quickStatus.textContent = `${type} registrada para ${selectedPlayer.jogador} em ${action.tempo}. Jogador mantido selecionado.`;
        renderQuickActionHistory();
        renderMatchContext();
        return true;
    }

    quickPlayerButtons?.addEventListener('click', event => {
        const button = event.target.closest('[data-quick-player]');
        if (!button) return;
        selectedQuickPlayerId = button.dataset.quickPlayer;
        saveQuickPlayer(selectedQuickPlayerId);
        const player = players.find(item => playerScoutId(item) === selectedQuickPlayerId);
        quickStatus.textContent = player
            ? `${player.numero || player.camiseta || '--'} — ${player.jogador} selecionado. Escolha uma ação.`
            : 'Selecione um jogador primeiro.';
        quickStatus.classList.remove('has-feedback');
        renderQuickPlayerButtons();
    });
    quickMainActions?.addEventListener('click', event => {
        const button = event.target.closest('[data-quick-action]');
        if (!button) return;
        button.classList.add('is-registering');
        button.setAttribute('aria-pressed', 'true');
        const registered = registerQuickAction(button.dataset.quickAction);
        if (!registered) {
            button.classList.remove('is-registering');
            button.setAttribute('aria-pressed', 'false');
            return;
        }
        button.setAttribute('aria-pressed', 'false');
        setTimeout(() => {
            button.classList.remove('is-registering');
        }, 180);
    });
    quickOtherActions?.addEventListener('click', event => {
        const button = event.target.closest('[data-quick-action]');
        if (!button) return;
        button.classList.add('is-registering');
        button.setAttribute('aria-pressed', 'true');
        const registered = registerQuickAction(button.dataset.quickAction);
        if (!registered) {
            button.classList.remove('is-registering');
            button.setAttribute('aria-pressed', 'false');
            return;
        }
        button.setAttribute('aria-pressed', 'false');
        setTimeout(() => {
            button.classList.remove('is-registering');
        }, 180);
    });
    clockSetButton?.addEventListener('click', () => {
        const minutes = Number(clockMinutes.value);
        const seconds = Number(clockSeconds.value);
        if (clockRunning || !Number.isInteger(minutes) || minutes < 0 || minutes > 999
            || !Number.isInteger(seconds) || seconds < 0 || seconds > 59) {
            quickStatus.textContent = 'Informe um tempo válido: minutos e segundos entre 00 e 59.';
            return;
        }
        clockElapsedMs = (minutes * 60 + seconds) * 1000;
        clockHasStarted = false;
        clockLastPersistedSecond = Math.floor(clockElapsedMs / 1000);
        persistClock();
        renderClock();
    });
    clockStartButton?.addEventListener('click', startClock);
    clockPauseButton?.addEventListener('click', pauseClock);
    clockContinueButton?.addEventListener('click', startClock);
    clockResetButton?.addEventListener('click', () => {
        clockRunning = false;
        if (clockInterval) clearInterval(clockInterval);
        clockInterval = null;
        clockElapsedMs = 0;
        clockHasStarted = false;
        clockLastPersistedSecond = 0;
        persistClock();
        renderClock();
    });
    quickUndoButton?.addEventListener('click', () => {
        const latest = getScopedActionEntries()
            .sort((first, second) => (Number(second.action.registroSequencia) || 0)
                - (Number(first.action.registroSequencia) || 0))[0];
        if (!latest) return;
        scoutData[latest.key].splice(latest.index, 1);
        if (!scoutData[latest.key].length) delete scoutData[latest.key];
        saveScoutData();
        renderQuickActionHistory();
        renderMatchContext();
        quickStatus.textContent = 'Última ação desfeita. O cronômetro e o jogador selecionado foram mantidos.';
    });

    function getScoutFormData() {
        const details = {};
        const fields = getCurrentSportConfig().actions[actionType.value] || [];
        fields.forEach(([name]) => {
            details[name] = document.getElementById(`detail-${name}`).value;
        });

        return {
            id: createActionId(),
            esporte: selectedSport,
            superficie: selectedSurface,
            modalidade: getCurrentSportConfig().modality,
            jogador: document.getElementById('player').value,
            lado: actionSideField?.value || 'time',
            numero: document.getElementById('number').value,
            time: teamField?.value
                || window.getScoutTeam?.(window.readScoutSession?.().timeSelecionado)?.nome
                || players.find(player => player.jogador === playerField.value)?.time
                || '',
            timeId: window.readScoutSession?.().timeSelecionado || '',
            partidaId: window.readScoutSession?.().partidaSelecionada || '',
            periodo: period.value,
            tempo: document.getElementById('time').value,
            tipo: actionType.value,
            detalhes: details,
            observacao: document.getElementById('observation').value,
            posicao: selectedPosition.row >= 0 && selectedPosition.col >= 0 ? {
                linha: selectedPosition.row + 1,
                coluna: selectedPosition.col + 1,
                xPercent: ((selectedPosition.col + 0.5) / GRID_COLUMNS) * 100,
                yPercent: ((selectedPosition.row + 0.5) / GRID_ROWS) * 100
            } : null
        };
    }

    function applyCourtVisual() {
        const court = window.getScoutCourtConfig?.(selectedSport, selectedSurface);
        if (!court) return;
        mainImage.src = court.courtImage;
        mainImageContainer.style.backgroundImage = `url('${court.surfaceImage}')`;
    }

    function fillScoutForm(data = null) {
        removeLegacyActionOptions();
        scoutForm.reset();
        if (!data) {
            editingActionIndex = null;
            cancelEditButton.classList.add('hidden');
            scoutStatus.textContent = 'Nova ação';
            updateSelectedPlayerName();
            renderActionDetails();
            return;
        }

        if (!players.some(player => player.jogador === data.jogador)) {
            const option = document.createElement('option');
            option.value = data.jogador || '';
            option.textContent = data.jogador || 'Jogador anterior';
            playerField.appendChild(option);
        }
        playerField.value = data.jogador || '';
        if (actionSideField) {
            actionSideField.value = data.lado || 'time';
            actionSideField.dispatchEvent(new Event('change'));
        }
        if (teamField) {
            teamField.value = data.time || '';
            renderPlayerOptions();
            renderQuickPlayerButtons();
        }
        numberField.value = data.numero || '';
        period.value = data.periodo || period.options[0].value;
        document.getElementById('time').value = data.tempo || '';
        if (data.tipo) {
            if (!Object.prototype.hasOwnProperty.call(getCurrentSportConfig().actions, data.tipo)) {
                const legacyOption = document.createElement('option');
                legacyOption.value = data.tipo;
                legacyOption.textContent = data.tipo;
                legacyOption.dataset.legacyAction = 'true';
                actionType.appendChild(legacyOption);
            }
            actionType.value = data.tipo;
        }
        updateSelectedPlayerName();
        renderActionDetails(data.detalhes);
        document.getElementById('observation').value = data.observacao || '';
        scoutStatus.textContent = 'Editando ação';
        cancelEditButton.classList.remove('hidden');
    }

    function resetForNewAction() {
        removeLegacyActionOptions();
        editingActionIndex = null;
        cancelEditButton.classList.add('hidden');
        scoutStatus.textContent = 'Nova ação';
        scoutForm.reset();
        updateSelectedPlayerName();
        actionSideField?.dispatchEvent(new Event('change'));
        renderSportFields();
    }

    function removeLegacyActionOptions() {
        actionType.querySelectorAll('[data-legacy-action]').forEach(option => option.remove());
    }

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
    }

    function renderRegisteredActions() {
        const currentSession = window.readScoutSession?.() || {};
        const selectedMatchId = currentSession.partidaSelecionada || '';
        const selectedTeam = window.getScoutTeam?.(currentSession.timeSelecionado);
        const actions = (scoutData[selectedScoutKey] || [])
            .map((action, index) => ({ action, index }))
            .filter(({ action }) => {
                const sameQuickContext = selectedScoutKey !== 'quick' || (
                    (!currentSession.timeSelecionado
                        || (action.timeId ? action.timeId === currentSession.timeSelecionado
                            : !action.time || !selectedTeam || action.time === selectedTeam.nome))
                    && (!action.esporte || action.esporte === selectedSport)
                );
                return sameQuickContext && (!selectedMatchId || action.partidaId === selectedMatchId);
            });
        if (!actions.length) {
            registeredActionsList.innerHTML = '<p class="empty-actions">Nenhuma ação registrada.</p>';
            return;
        }

        registeredActionsList.innerHTML = actions.map(({ action, index }) => `
            <article class="registered-action">
                <img class="registered-player-avatar" src="${escapeHtml(selectedTeam?.jogadores?.find(player => player.nome === action.jogador && (!action.numero || String(player.camiseta) === String(action.numero)))?.foto || window.genericPlayerAvatar?.() || '')}" alt="">
                <strong>${escapeHtml(action.lado === 'adversario' ? 'Adversário' : (action.jogador || 'Jogador não informado'))} - ${escapeHtml(action.tipo)}</strong>
                <span>${escapeHtml(action.modalidade)} | ${escapeHtml(action.tempo || '--:--')} | ${escapeHtml(action.detalhes?.resultado || '')}</span>
                <div class="record-actions">
                    <button type="button" data-edit-index="${index}" class="record-edit">Editar</button>
                    <button type="button" data-delete-index="${index}" class="record-delete">Excluir</button>
                </div>
            </article>
        `).join('');
    }

    function openScoutPanel(row, col) {
        selectedScoutKey = `${row}-${col}`;
        selectedPosition = { row, col };
        selectedPositionLabel.textContent = `Posição selecionada: linha ${row + 1}, coluna ${col + 1}`;
        scoutPanel.classList.remove('is-closing');
        scoutPanel.classList.add('is-open');
        scoutPanel.setAttribute('aria-hidden', 'false');
        renderRegisteredActions();
    }

    actionType.addEventListener('change', () => renderActionDetails());

    playerField.addEventListener('change', () => {
        const selectedPlayer = players.find(player => player.jogador === playerField.value);
        numberField.readOnly = true;
        numberField.value = selectedPlayer?.numero || '';
        updateSelectedPlayerName();
    });

    actionSideField?.addEventListener('change', () => {
        const opponentAction = actionSideField.value === 'adversario';
        playerField.disabled = opponentAction;
        numberField.disabled = opponentAction;
        if (opponentAction) {
            playerField.value = '';
            numberField.value = '';
            updateSelectedPlayerName();
        }
    });

    teamField?.addEventListener('change', () => {
        renderPlayerOptions();
        renderQuickPlayerButtons();
        playerField.value = '';
        numberField.value = '';
        updateSelectedPlayerName();
    });

    if (csvUpload) {
        csvUpload.addEventListener('change', event => {
            const file = event.target.files[0];
            if (file) loadPlayersFromFile(file);
        });
    }

    savedTeamSelect?.addEventListener('change', event => selectSavedTeam(event.target.value));

    scoutForm.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!selectedScoutKey) return;

        const actions = scoutData[selectedScoutKey] || [];
        const newAction = getScoutFormData();
        if (editingActionIndex === null) {
            newAction.registroSequencia = nextActionSequence++;
            actions.push(newAction);
        }
        else {
            const editedAction = actions[editingActionIndex];
            newAction.id = editedAction.id || createActionId();
            newAction.jogadorId = editedAction.jogadorId || newAction.jogadorId;
            newAction.registroSequencia = editedAction.registroSequencia;
            actions[editingActionIndex] = newAction;
        }
        scoutData[selectedScoutKey] = actions;
        saveScoutData();
        resetForNewAction();
        renderRegisteredActions();
        renderQuickActionHistory();
        renderMatchContext();
        scoutStatus.textContent = 'Ação cadastrada';
    });

    cancelEditButton.addEventListener('click', resetForNewAction);

    registeredActionsList.addEventListener('click', (event) => {
        const editButton = event.target.closest('[data-edit-index]');
        const deleteButton = event.target.closest('[data-delete-index]');
        const actions = scoutData[selectedScoutKey] || [];

        if (editButton) {
            legacyEditor.open = true;
            editingActionIndex = Number(editButton.dataset.editIndex);
            fillScoutForm(actions[editingActionIndex]);
        }

        if (deleteButton) {
            actions.splice(Number(deleteButton.dataset.deleteIndex), 1);
            if (actions.length) scoutData[selectedScoutKey] = actions;
            else delete scoutData[selectedScoutKey];
            saveScoutData();
            resetForNewAction();
            renderRegisteredActions();
            renderQuickActionHistory();
            renderMatchContext();
        }
    });

    quickHistory?.addEventListener('click', event => {
        const editButton = event.target.closest('[data-quick-edit]');
        if (!editButton) return;
        const key = editButton.dataset.quickEdit;
        const index = Number(editButton.dataset.actionIndex);
        const action = scoutData[key]?.[index];
        if (!action) return;
        selectedScoutKey = key;
        selectedPosition = action.posicao
            ? { row: action.posicao.linha - 1, col: action.posicao.coluna - 1 }
            : { row: -1, col: -1 };
        selectedPositionLabel.textContent = action.posicao
            ? `Linha: ${action.posicao.linha} | Coluna: ${action.posicao.coluna}`
            : 'Sem posição definida';
        scoutPanel.classList.remove('is-closing');
        scoutPanel.classList.add('is-open');
        scoutPanel.setAttribute('aria-hidden', 'false');
        legacyEditor.open = true;
        if (action.esporte && sportSurfaceConfig[action.superficie]?.[action.esporte]) {
            selectedSport = action.esporte;
            selectedSurface = action.superficie || selectedSurface;
            renderSportFields();
        }
        editingActionIndex = index;
        fillScoutForm(action);
        renderRegisteredActions();
    });

    if (sessionSummary && session.esporte && session.superficie) {
        sessionSummary.textContent = `${session.esporte} | ${window.scoutSurfaceLabel(session.superficie)}${players.length ? ` | ${players.length} jogador(es)` : ''}`;
    }
    if (playerSessionStatus) {
        playerSessionStatus.textContent = players.length ? `${players.length} jogador(es) carregado(s) na configuração.` : 'Nenhum jogador carregado.';
    }
    renderPlayerOptions();
    renderQuickPlayerButtons();
    const restoredQuickPlayer = players.find(player => playerScoutId(player) === selectedQuickPlayerId);
    if (restoredQuickPlayer) {
        quickStatus.textContent = `${restoredQuickPlayer.numero || restoredQuickPlayer.camiseta || '--'} — ${restoredQuickPlayer.jogador} selecionado.`;
    }
    renderTeamOptions(session.timeSelecionado || '');
    renderSavedTeams();
    renderMatchContext();
    updateSportCompatibility();
    applyCourtVisual();
    renderClock();
    renderQuickActionHistory();
    buttons.forEach(button => {
        if (button.dataset.sport || button.dataset.surface) button.disabled = true;
    });

    buttons.forEach(button => {
        button.addEventListener('click', () => {
            const sportValue = button.dataset.sport;
            const imgSrc = button.getAttribute('data-img');
            const bgSrc = button.getAttribute('data-bg');

            if (sportValue && !sportSurfaceConfig[selectedSurface]?.[sportValue]) {
                return;
            }

            if (sportValue) {
                selectedSport = sportValue;
                updateSportCompatibility();
                applyCourtVisual();
                resetForNewAction();
                renderRegisteredActions();
            }
            
            if (imgSrc) {
                mainImage.src = imgSrc;
            }
            if (bgSrc) {
                mainImageContainer.style.backgroundImage = `url('${bgSrc}')`;
            }
            if (button.dataset.surface) {
                selectedSurface = button.dataset.surface;
                updateSportCompatibility();
                applyCourtVisual();
                resetForNewAction();
                renderRegisteredActions();
            }
        });
    });

    // Lógica do Grid Interativo (Canvas)
    const canvas = document.getElementById('grid-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        const cols = 53;
        const rows = 30;
        const cellSize = 32;
        
        let activeCell = { col: -1, row: -1 };
        let clickedCell = { col: -1, row: -1 };

        function drawCell(col, row, color) {
            const rectX = col * cellSize;
            const rectY = row * cellSize;

            ctx.fillStyle = color;
            ctx.fillRect(rectX, rectY, cellSize, cellSize);

            const cellNumber = (row * cols) + col + 1; 
            ctx.fillStyle = 'white';
            ctx.font = 'bold 12px Montserrat, sans-serif'; 
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            
            ctx.fillText(cellNumber, rectX + (cellSize / 2), rectY + (cellSize / 2) + 1);
        }

        function renderCanvas() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            // Desenha a célula fixada (azul escuro)
            if (clickedCell.col !== -1) {
                drawCell(clickedCell.col, clickedCell.row, 'rgba(15, 23, 42, 0.8)'); // Azul escuro premium do projeto
            }
            
            // Desenha hover vermelho se estiver válido e não for o mesmo clicado
            if (activeCell.col !== -1 && (activeCell.col !== clickedCell.col || activeCell.row !== clickedCell.row)) {
                drawCell(activeCell.col, activeCell.row, 'rgba(255, 0, 0, 0.7)'); // Vermelho translúcido
            }
        }

        function updateHover(x, y) {
            if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) {
                if (activeCell.col !== -1) {
                    activeCell = { col: -1, row: -1 };
                    renderCanvas();
                }
                return;
            }

            const col = Math.floor(x / cellSize);
            const row = Math.floor(y / cellSize);

            if (col === activeCell.col && row === activeCell.row) return;

            activeCell = { col, row };
            renderCanvas();
        }

        function getMousePos(event) {
            const rect = canvas.getBoundingClientRect();
            let clientX, clientY;
            
            if (event.touches && event.touches.length > 0) {
                clientX = event.touches[0].clientX;
                clientY = event.touches[0].clientY;
            } else {
                clientX = event.clientX;
                clientY = event.clientY;
            }

            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const x = (clientX - rect.left) * scaleX;
            const y = (clientY - rect.top) * scaleY;
            
            return { x, y };
        }

        canvas.addEventListener('mousemove', (e) => {
            const pos = getMousePos(e);
            updateHover(pos.x, pos.y);
        });

        canvas.addEventListener('touchmove', (e) => {
            const pos = getMousePos(e);
            updateHover(pos.x, pos.y);
        }, { passive: true });

        canvas.addEventListener('click', (e) => {
            const pos = getMousePos(e);
            if (pos.x >= 0 && pos.x < canvas.width && pos.y >= 0 && pos.y < canvas.height) {
                const col = Math.floor(pos.x / cellSize);
                const row = Math.floor(pos.y / cellSize);
                clickedCell = { col, row };
                renderCanvas();
                openScoutPanel(row, col);
            }
        });

        canvas.addEventListener('mouseout', () => {
            activeCell = { col: -1, row: -1 };
            renderCanvas();
        });
        
        canvas.addEventListener('touchend', () => {
            activeCell = { col: -1, row: -1 };
            renderCanvas();
        });
    }
});
