window.onScoutReady(() => {
    const teams = window.readScoutTeams();
    const allActions = window.readScoutActions();
    const sportFilter = document.getElementById('sport-filter');
    const surfaceFilter = document.getElementById('surface-filter');
    const teamFilter = document.getElementById('team-filter');
    const rankingList = document.getElementById('ranking-list');
    const profileRoot = document.getElementById('player-profile');
    const teamPlayersList = document.getElementById('team-players-list');
    const emptyMessage = document.getElementById('players-empty');
    const params = new URLSearchParams(location.search);
    if (params.has('id') && !params.has('timeId') && !params.has('aba') && !params.has('jogadorId')) {
        const legacyRoute = new URLSearchParams({ id: params.get('id') });
        if (params.has('partidaId')) legacyRoute.set('partidaId', params.get('partidaId'));
        location.replace(`elenco.html?${legacyRoute}`);
        return;
    }
    let selectedPlayerKey = '';
    let selectedRegion = -1;
    let activeTab = params.get('aba') === 'perfil' || (!params.has('aba') && params.has('jogadorId'))
        ? 'profile'
        : params.get('aba') === 'time' ? 'team' : 'ranking';

    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[character]));
    const capitalize = value => String(value || '').charAt(0).toUpperCase() + String(value || '').slice(1);
    const playerKey = (team, player) => `${team.id}:${player.id}`;
    const metricName = sport => sport === 'basquete' ? 'Pontos' : 'Gols';
    const metricValue = (team, stats) => team.esporte === 'basquete' ? stats.points : stats.goals;
    const statsFor = (team, player) => window.getScoutPlayerStatistics(team, player, allActions);
    const visibleTeams = () => teams.filter(team =>
        (!sportFilter.value || team.esporte === sportFilter.value)
        && (!surfaceFilter.value || team.superficie === surfaceFilter.value)
        && (!teamFilter.value || team.id === teamFilter.value));
    const allPlayers = () => visibleTeams().flatMap(team =>
        (Array.isArray(team.jogadores) ? team.jogadores : []).map(player => ({ team, player, stats: statsFor(team, player) })));
    const playerActions = (team, player) => allActions.filter(action =>
        action.lado !== 'adversario'
        && action.jogador === player.nome
        && (!action.numero || String(action.numero) === String(player.camiseta))
        && (!action.timeId || action.timeId === team.id)
        && (action.timeId || !action.time || action.time === team.nome));

    function updateSurfaceFilter() {
        const previous = surfaceFilter.value;
        const sport = sportFilter.value;
        const sports = sport ? [sport] : Object.keys(window.SCOUT_COURT_CONFIG || {});
        const surfaces = new Set(sports.flatMap(sportName => Object.keys(window.SCOUT_COURT_CONFIG[sportName] || {})));
        surfaceFilter.innerHTML = '<option value="">Todas</option>';
        [...surfaces].sort().forEach(surface => {
            const option = document.createElement('option');
            option.value = surface;
            option.textContent = window.scoutSurfaceLabel(surface);
            surfaceFilter.appendChild(option);
        });
        surfaceFilter.value = surfaces.has(previous) ? previous : '';
    }

    function fillFilters() {
        const previousTeam = teamFilter.value || params.get('timeId') || params.get('id') || '';
        teamFilter.innerHTML = '<option value="">Todos os times</option>';
        teams.forEach(team => {
            const option = document.createElement('option');
            option.value = team.id;
            option.textContent = team.nome;
            teamFilter.appendChild(option);
        });
        if (teams.some(team => team.id === previousTeam)) teamFilter.value = previousTeam;
        updateSurfaceFilter();
    }

    function setEmptyState(message) {
        emptyMessage.textContent = message;
        emptyMessage.classList.remove('hidden');
    }

    function showTab(tab) {
        activeTab = tab;
        document.querySelectorAll('[data-player-tab]').forEach(button => {
            const active = button.dataset.playerTab === tab;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.player-view').forEach(view => view.classList.add('hidden'));
        const viewIds = { ranking: 'ranking-view', profile: 'profile-view', team: 'team-players-view' };
        document.getElementById(viewIds[tab]).classList.remove('hidden');
        emptyMessage.classList.add('hidden');
        const url = new URL(location.href);
        url.searchParams.set('aba', tab === 'profile' ? 'perfil' : tab === 'team' ? 'time' : 'ranking');
        if (selectedPlayerKey) {
            const [teamId, playerId] = selectedPlayerKey.split(':');
            url.searchParams.set('timeId', teamId);
            if (tab === 'profile') url.searchParams.set('jogadorId', playerId);
        }
        if (tab !== 'profile') url.searchParams.delete('jogadorId');
        history.replaceState(null, '', url);
        renderActiveTab();
    }

    function renderRanking() {
        const players = allPlayers();
        if (!players.length) {
            rankingList.innerHTML = '';
            setEmptyState(teams.length ? 'Nenhum jogador corresponde aos filtros selecionados.' : 'Cadastre um time e jogadores para iniciar o ranking.');
            return;
        }
        emptyMessage.classList.add('hidden');
        const groups = new Map();
        players.forEach(entry => {
            if (!groups.has(entry.team.esporte)) groups.set(entry.team.esporte, []);
            groups.get(entry.team.esporte).push(entry);
        });
        rankingList.innerHTML = [...groups.entries()].map(([sport, entries]) => {
            entries.sort((a, b) => metricValue(b.team, b.stats) - metricValue(a.team, a.stats)
                || b.stats.assists - a.stats.assists
                || a.player.nome.localeCompare(b.player.nome, 'pt-BR'));
            return `<section class="ranking-sport-group">
                <h3>${escapeHtml(capitalize(sport))} <span>${escapeHtml(metricName(sport))}</span></h3>
                <ol>${entries.map(({ team, player, stats }, index) => `
                    <li class="ranking-player">
                        <span class="ranking-position" aria-label="Posição no ranking">${index + 1}</span>
                        <img src="${escapeHtml(player.foto || window.genericPlayerAvatar())}" alt="">
                        <div class="ranking-player-copy"><strong>${escapeHtml(player.nome)}</strong><span>${escapeHtml(team.nome)} · Camisa ${escapeHtml(player.camiseta ?? '—')}</span></div>
                        <div class="ranking-player-metrics"><strong>${metricValue(team, stats)}</strong><span>${escapeHtml(metricName(sport))} · ${stats.matches} partida(s) com ação</span></div>
                        <button type="button" class="secondary-button" data-open-profile="${escapeHtml(playerKey(team, player))}">Ver perfil</button>
                    </li>`).join('')}</ol>
            </section>`;
        }).join('');
    }

    function matchLabel(team, matchId) {
        const match = (team.partidas || []).find(item => item.id === matchId);
        return match ? `${team.nome} x ${match.adversario}` : 'Partida identificada no Scout';
    }

    function renderStatCards(team, stats) {
        const cards = [
            ['Partidas com ação registrada', stats.matches],
            ['Ações registradas', stats.actions]
        ];
        if (team.esporte === 'basquete') {
            cards.push(['Pontos', stats.points], ['Assistências', stats.assists], ['Rebotes', stats.rebounds], ['Bloqueios', stats.blocks], ['Roubos de bola', stats.steals], ['Turnovers', stats.turnovers]);
            if (stats.shots) cards.push(['Arremessos convertidos', `${stats.convertedShots}/${stats.shots}`]);
        } else if (team.esporte === 'handebol') {
            cards.push(['Gols', stats.goals], ['Assistências', stats.assists], ['Defesas registradas', stats.saves], ['Bloqueios', stats.blocks]);
            if (stats.shots) cards.push(['Arremessos convertidos', `${stats.convertedShots}/${stats.shots}`]);
        } else {
            cards.push(['Gols', stats.goals], ['Assistências', stats.assists], ['Cartões registrados', stats.cards], ['Passes registrados', stats.passes]);
            if (stats.completedPasses) cards.push(['Passes completos registrados', stats.completedPasses]);
            if (stats.shots) cards.push(['Finalizações convertidas', `${stats.convertedShots}/${stats.shots}`]);
        }
        return `<div class="player-stat-grid">${cards.map(([label, value]) => `<article><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></article>`).join('')}</div>`;
    }

    function regionFor(action) {
        const position = action.posicao || {};
        const x = Number.isFinite(Number(position.xPercent)) ? Number(position.xPercent) : ((Number(position.coluna || 1) - 0.5) / 53) * 100;
        const y = Number.isFinite(Number(position.yPercent)) ? Number(position.yPercent) : ((Number(position.linha || 1) - 0.5) / 30) * 100;
        return Math.min(2, Math.floor(y / (100 / 3))) * 3 + Math.min(2, Math.floor(x / (100 / 3)));
    }

    function renderActionMap(team, actions) {
        const config = window.getScoutCourtConfig(team.esporte, team.superficie);
        const positioned = actions.filter(action => action.posicao && (action.posicao.xPercent != null || action.posicao.linha != null));
        const counts = Array(9).fill(0);
        positioned.forEach(action => { counts[regionFor(action)] += 1; });
        const max = Math.max(1, ...counts);
        const labels = ['Esquerda superior', 'Centro superior', 'Direita superior', 'Esquerda central', 'Centro', 'Direita central', 'Esquerda inferior', 'Centro inferior', 'Direita inferior'];
        const dots = positioned.map(action => {
            const position = action.posicao;
            const x = Number.isFinite(Number(position.xPercent)) ? Number(position.xPercent) : ((Number(position.coluna || 1) - 0.5) / 53) * 100;
            const y = Number.isFinite(Number(position.yPercent)) ? Number(position.yPercent) : ((Number(position.linha || 1) - 0.5) / 30) * 100;
            return `<span class="action-heat-dot" style="left:${x}%;top:${y}%;--dot-size:${12 + Math.min(24, counts[regionFor(action)] / max * 24)}px" aria-hidden="true"></span>`;
        }).join('');
        return `<div class="action-map-tools"><button type="button" data-region="-1" class="${selectedRegion === -1 ? 'selected' : ''}">Todas as regiões</button><span>${positioned.length} ação(ões) com posição</span></div>
            <div class="player-action-map" role="group" aria-label="Mapa de ações por região">
                ${config?.surfaceImage ? `<img class="map-surface" src="${escapeHtml(config.surfaceImage)}" alt="">` : ''}
                ${config?.courtImage ? `<img class="map-court" src="${escapeHtml(config.courtImage)}" alt="">` : ''}
                <div class="map-regions">${labels.map((label, index) => `<button type="button" data-region="${index}" aria-label="${label}: ${counts[index]} ações" title="${label}: ${counts[index]}" class="${selectedRegion === index ? 'selected' : ''}">${counts[index] || ''}</button>`).join('')}</div>
                ${dots}
            </div>`;
    }

    function renderMatchChart(team, player, actions) {
        const byMatch = new Map();
        actions.forEach(action => {
            if (!action.partidaId) return;
            const match = (team.partidas || []).find(item => item.id === action.partidaId);
            if (!byMatch.has(action.partidaId)) byMatch.set(action.partidaId, { label: matchLabel(team, action.partidaId), score: 0, actions: 0 });
            const entry = byMatch.get(action.partidaId);
            entry.actions += 1;
            entry.score += window.scoutActionPoints(action, team.esporte);
        });
        const matches = [...byMatch.values()];
        if (!matches.length) return '<p class="empty-state">Ainda não há partidas identificadas nas ações deste jogador.</p>';
        const max = Math.max(1, ...matches.map(match => match.score));
        return `<div class="player-match-chart">${matches.map(match => `<article><div><strong>${escapeHtml(match.label)}</strong><span>${match.score} ${team.esporte === 'basquete' ? 'ponto(s)' : 'gol(s)'} · ${match.actions} ação(ões)</span></div><div class="match-stat-bar"><i style="width:${match.score / max * 100}%"></i></div></article>`).join('')}</div>`;
    }

    function filteredRegionActions(team, player) {
        const actions = playerActions(team, player);
        return selectedRegion < 0 ? actions : actions.filter(action => regionFor(action) === selectedRegion);
    }

    function renderProfile() {
        const players = allPlayers();
        let selected = players.find(entry => playerKey(entry.team, entry.player) === selectedPlayerKey);
        if (!selected) selected = players[0];
        if (!selected) {
            profileRoot.innerHTML = '';
            setEmptyState('Selecione um time com jogadores para consultar perfis.');
            return;
        }
        emptyMessage.classList.add('hidden');
        selectedPlayerKey = playerKey(selected.team, selected.player);
        const profileUrl = new URL(location.href);
        profileUrl.searchParams.set('aba', 'perfil');
        profileUrl.searchParams.set('timeId', selected.team.id);
        profileUrl.searchParams.set('jogadorId', selected.player.id);
        history.replaceState(null, '', profileUrl);
        const { team, player } = selected;
        const actions = filteredRegionActions(team, player);
        const visibleStats = window.getScoutPlayerStatistics(team, player, actions);
        const allPlayerActions = playerActions(team, player);
        profileRoot.innerHTML = `
            <div class="profile-heading-row">
                <div class="profile-player-heading">
                    <img class="profile-avatar" src="${escapeHtml(player.foto || window.genericPlayerAvatar())}" alt="Foto de ${escapeHtml(player.nome)}">
                    <div><span class="eyebrow">PERFIL DO JOGADOR</span><h2>${escapeHtml(player.nome)}</h2><p>${escapeHtml(team.nome)} · Camisa ${escapeHtml(player.camiseta ?? '—')} · ${escapeHtml(player.posicao || 'Posição não informada')}</p></div>
                </div>
                <button type="button" id="edit-profile-toggle" class="profile-edit-toggle" aria-controls="profile-edit-form">✎ Editar</button>
            </div>
            <div class="profile-player-select"><label>Jogador<select id="profile-player-select">${players.map(entry => `<option value="${escapeHtml(playerKey(entry.team, entry.player))}" ${playerKey(entry.team, entry.player) === selectedPlayerKey ? 'selected' : ''}>${escapeHtml(entry.player.nome)} — ${escapeHtml(entry.team.nome)}</option>`).join('')}</select></label></div>
            <form id="profile-edit-form" class="panel profile-edit-form hidden">
                <h3>Editar informações</h3>
                <label>Nome completo<input id="profile-name" type="text" value="${escapeHtml(player.nome)}" required pattern="[\\p{L}\\p{M}]+(?:(?:[ .’']|-)[\\p{L}\\p{M}]+)*" title="Use somente letras e separadores apropriados para nomes. Números não são permitidos."></label>
                <label>Idade<input id="profile-age" type="number" min="1" max="120" step="1" value="${escapeHtml(player.idade ?? '')}"></label>
                <label>Estado<input id="profile-state" type="text" maxlength="100" value="${escapeHtml(player.estado || '')}"></label>
                <label>País / Nacionalidade<input id="profile-country" type="text" maxlength="100" value="${escapeHtml(player.pais || '')}"></label>
                <label>Foto do jogador<input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
                <img id="profile-photo-preview" class="profile-edit-avatar" src="${escapeHtml(player.foto || window.genericPlayerAvatar())}" alt="Prévia da foto de ${escapeHtml(player.nome)}">
                <p id="profile-edit-error" class="error" role="alert" aria-live="polite"></p>
                <button class="primary-button" type="submit">Salvar</button>
                <button type="button" id="profile-edit-cancel" class="secondary-button">Cancelar</button>
            </form>
            <section class="panel profile-personal"><h3>Informações</h3><dl><div><dt>Idade</dt><dd>${player.idade ? `${escapeHtml(player.idade)} anos` : 'Não informado'}</dd></div><div><dt>Estado</dt><dd>${escapeHtml(player.estado || 'Não informado')}</dd></div><div><dt>País</dt><dd>${escapeHtml(player.pais || 'Não informado')}</dd></div><div><dt>Esporte e superfície</dt><dd>${escapeHtml(capitalize(team.esporte))} · ${escapeHtml(window.scoutSurfaceLabel(team.superficie))}</dd></div></dl></section>
            <section><div class="section-heading"><span class="eyebrow">ESTATÍSTICAS REAIS</span><h3>Desempenho registrado</h3></div>${renderStatCards(team, visibleStats)}</section>
            <section class="panel"><div class="panel-heading"><h3>Desempenho por partida</h3></div>${renderMatchChart(team, player, actions)}</section>
            <section class="panel"><div class="panel-heading"><h3>Mapa de ações</h3><span class="panel-note">Selecione uma região para filtrar as estatísticas e partidas</span></div>${renderActionMap(team, allPlayerActions)}</section>`;
        profileRoot.querySelector('#profile-player-select').addEventListener('change', event => {
            selectedPlayerKey = event.target.value;
            selectedRegion = -1;
            renderProfile();
        });
        const editForm = profileRoot.querySelector('#profile-edit-form');
        const nameInput = profileRoot.querySelector('#profile-name');
        const photoInput = profileRoot.querySelector('#profile-photo');
        const photoPreview = profileRoot.querySelector('#profile-photo-preview');
        const editError = profileRoot.querySelector('#profile-edit-error');
        let selectedPhoto = '';
        profileRoot.querySelector('#edit-profile-toggle').addEventListener('click', () => {
            editForm.classList.remove('hidden');
            profileRoot.querySelector('#edit-profile-toggle').classList.add('hidden');
            nameInput.focus();
        });
        profileRoot.querySelector('#profile-edit-cancel').addEventListener('click', renderProfile);
        const validateProfileName = () => {
            const value = nameInput.value.trim();
            const valid = window.isValidScoutPlayerName(value);
            const message = !value
                ? 'Informe o nome completo do jogador.'
                : !valid && /[\p{N}]/u.test(value)
                ? 'Digite um nome válido. Números não são permitidos.'
                : !valid
                    ? 'Digite um nome válido usando letras e separadores apropriados.'
                    : '';
            nameInput.setCustomValidity(message);
            editError.textContent = message;
            return valid;
        };
        nameInput.addEventListener('invalid', validateProfileName);
        nameInput.addEventListener('input', validateProfileName);
        nameInput.addEventListener('blur', () => {
            if (validateProfileName()) nameInput.value = window.capitalizeScoutName(nameInput.value);
        });
        validateProfileName();
        photoInput.addEventListener('change', async () => {
            const file = photoInput.files[0];
            selectedPhoto = '';
            if (!file) {
                photoPreview.src = player.foto || window.genericPlayerAvatar();
                return;
            }
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                editError.textContent = 'Escolha uma foto JPG, PNG ou WEBP.';
                photoInput.value = '';
                photoPreview.src = player.foto || window.genericPlayerAvatar();
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                editError.textContent = 'A foto deve ter no máximo 5 MB.';
                photoInput.value = '';
                photoPreview.src = player.foto || window.genericPlayerAvatar();
                return;
            }
            try {
                selectedPhoto = await window.readScoutPlayerPhoto(file);
                photoPreview.src = selectedPhoto;
                editError.textContent = '';
            } catch (error) {
                editError.textContent = 'Não foi possível carregar a foto selecionada.';
                console.error(error);
            }
        });
        editForm.addEventListener('submit', event => {
            event.preventDefault();
            if (!validateProfileName()) return;
            const ageInput = profileRoot.querySelector('#profile-age');
            const ageValue = ageInput.value;
            const age = ageValue ? Number(ageValue) : '';
            if (ageValue && (!Number.isInteger(age) || age < 1 || age > 120)) {
                editError.textContent = 'Informe uma idade válida entre 1 e 120 anos.';
                ageInput.focus();
                return;
            }
            if (photoInput.files[0] && !selectedPhoto) {
                editError.textContent = 'Aguarde o carregamento da foto ou selecione outro arquivo.';
                return;
            }

            const previousPlayer = { ...player };
            const previousTeams = window.scoutStorage.getItem(window.SCOUT_TEAMS_KEY);
            const previousActions = window.scoutStorage.getItem('scoutData');
            const previousSession = window.scoutStorage.getItem(window.SCOUT_SESSION_KEY);
            player.nome = window.capitalizeScoutName(nameInput.value);
            player.idade = age;
            player.estado = profileRoot.querySelector('#profile-state').value.trim();
            player.pais = profileRoot.querySelector('#profile-country').value.trim();
            if (selectedPhoto) player.foto = selectedPhoto;
            try {
                window.saveScoutTeams(teams);
                window.renameScoutPlayerActions(team, player, previousPlayer.nome, player.nome);
                const session = window.readScoutSession();
                if (session.timeSelecionado === team.id) {
                    window.setScoutTeamContext(team, session.partidaSelecionada || '');
                }
            } catch (saveError) {
                Object.keys(player).forEach(key => delete player[key]);
                Object.assign(player, previousPlayer);
                try {
                    if (previousTeams === null) window.scoutStorage.removeItem(window.SCOUT_TEAMS_KEY);
                    else window.scoutStorage.setItem(window.SCOUT_TEAMS_KEY, previousTeams);
                    if (previousActions === null) window.scoutStorage.removeItem('scoutData');
                    else window.scoutStorage.setItem('scoutData', previousActions);
                    if (previousSession === null) window.scoutStorage.removeItem(window.SCOUT_SESSION_KEY);
                    else window.scoutStorage.setItem(window.SCOUT_SESSION_KEY, previousSession);
                } catch (restoreError) {
                    console.error('Não foi possível restaurar os dados após falha ao salvar o perfil.', restoreError);
                }
                editError.textContent = 'Não foi possível salvar as informações do jogador. Tente novamente.';
                console.error(saveError);
                return;
            }
            nameInput.value = player.nome;
            renderProfile();
        });
        profileRoot.querySelectorAll('[data-region]').forEach(button => button.addEventListener('click', () => {
            selectedRegion = Number(button.dataset.region);
            renderProfile();
        }));
    }

    function renderTeamPlayers() {
        const team = teams.find(item => item.id === teamFilter.value);
        document.getElementById('team-players-title').textContent = team ? `Jogadores do Time — ${team.nome}` : 'Jogadores do Time';
        if (!team) {
            teamPlayersList.innerHTML = '<p class="empty-state">Selecione um time no filtro para consultar seu elenco.</p>';
            return;
        }
        const players = Array.isArray(team.jogadores) ? team.jogadores : [];
        teamPlayersList.innerHTML = players.length ? players.map(player => {
            const stats = statsFor(team, player);
            return `<article class="team-player-card">
                <img src="${escapeHtml(player.foto || window.genericPlayerAvatar())}" alt="">
                <div><strong>${escapeHtml(player.nome)}</strong><span>Camisa ${escapeHtml(player.camiseta ?? '—')} · ${escapeHtml(player.posicao || 'Posição não informada')}</span><small>${stats.matches} partida(s) com ação · ${stats.actions} ação(ões)</small></div>
                <button type="button" class="secondary-button" data-open-profile="${escapeHtml(playerKey(team, player))}">Ver perfil</button>
            </article>`;
        }).join('') : '<p class="empty-state">Este time ainda não possui jogadores no elenco.</p>';
    }

    function renderActiveTab() {
        if (activeTab === 'ranking') renderRanking();
        if (activeTab === 'profile') renderProfile();
        if (activeTab === 'team') renderTeamPlayers();
    }

    document.querySelectorAll('[data-player-tab]').forEach(button => button.addEventListener('click', () => showTab(button.dataset.playerTab)));
    document.addEventListener('click', event => {
        const button = event.target.closest('[data-open-profile]');
        if (!button) return;
        selectedPlayerKey = button.dataset.openProfile;
        selectedRegion = -1;
        showTab('profile');
    });
    sportFilter.addEventListener('change', () => {
        updateSurfaceFilter();
        renderActiveTab();
    });
    surfaceFilter.addEventListener('change', renderActiveTab);
    teamFilter.addEventListener('change', renderActiveTab);
    fillFilters();
    if (params.has('jogadorId')) selectedPlayerKey = `${params.get('timeId')}:${params.get('jogadorId')}`;
    showTab(activeTab);
});
