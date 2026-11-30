window.onScoutReady(() => {
    const params = new URLSearchParams(location.search);
    const session = window.readScoutSession();
    const teamId = params.get('id') || params.get('timeId') || session.timeSelecionado || '';
    const selectedMatchId = params.get('partidaId') || session.partidaSelecionada || '';
    const team = window.getScoutTeam(teamId);
    const form = document.getElementById('match-form');
    const matchList = document.getElementById('matches-list');
    const error = document.getElementById('match-error');

    if (!team) {
        document.querySelector('.matches-layout').innerHTML = `
            <section class="empty-state">
                <h2>Selecione um time para gerenciar as partidas.</h2>
                <a class="primary-button" href="times.html">Ver times</a>
            </section>`;
        return;
    }

    team.partidas = Array.isArray(team.partidas) ? team.partidas : [];
    document.getElementById('match-team-identity').innerHTML = window.renderScoutTeamIdentity(team, 'small');
    function todayAsInputDate() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    document.getElementById('match-date').value = todayAsInputDate();

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[character]));
    }

    function formatDate(value) {
        if (!value) return 'Data não informada';
        const [year, month, day] = value.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString('pt-BR');
    }

    function saveTeam() {
        const teams = window.readScoutTeams().map(item => item.id === team.id ? team : item);
        window.saveScoutTeams(teams);
    }

    function saveContext(match) {
        window.setScoutTeamContext(team, match.id);
    }

    function launchScout(match) {
        saveContext(match);
        const formation = window.getScoutFormationConfig(team.esporte, team.superficie);
        const configuredPositions = new Set(team.jogadores.map(player => player.posicao).filter(Boolean));
        const missingPlayers = formation?.posicoes.some(position => !configuredPositions.has(position.nome));
        if (missingPlayers) {
            location.href = `elenco.html?id=${encodeURIComponent(team.id)}&partidaId=${encodeURIComponent(match.id)}`;
            return;
        }
        location.href = `scout.html?id=${encodeURIComponent(team.id)}&partidaId=${encodeURIComponent(match.id)}`;
    }

    function renderMatches() {
        const activeMatch = team.partidas.find(match => match.id === selectedMatchId);
        const context = document.getElementById('match-context-state');
        context.textContent = activeMatch
            ? `Partida selecionada: ${team.nome} x ${activeMatch.adversario} — ${formatDate(activeMatch.data)}`
            : 'Selecione uma partida para iniciar o Scout ou consultar sua análise.';

        if (!team.partidas.length) {
            matchList.innerHTML = '<p class="empty-state">Este time ainda não possui partidas. Registre uma acima para iniciar o fluxo de Scout.</p>';
            return;
        }

        matchList.innerHTML = team.partidas.map(match => `
            <article class="match-card${match.id === selectedMatchId ? ' is-selected' : ''}">
                <div class="match-card-heading">
                    <span class="match-date">${escapeHtml(formatDate(match.data))}</span>
                    ${match.id === selectedMatchId ? '<span class="match-selected">Selecionada</span>' : ''}
                </div>
                <h3>${escapeHtml(team.nome)} <span>×</span> ${escapeHtml(match.adversario)}</h3>
                <div class="match-scoreboard" aria-label="Placar das ações registradas">
                    <strong>${window.getScoutMatchScore(team, match.id).team}</strong><span>—</span><strong>${window.getScoutMatchScore(team, match.id).opponent}</strong>
                    <small>Placar das ações pontuáveis registradas no Scout</small>
                </div>
                <div class="match-card-actions">
                    <button class="primary-button" type="button" data-launch="${escapeHtml(match.id)}">Iniciar Scout</button>
                    <a class="secondary-button" href="analise.html?id=${encodeURIComponent(team.id)}&partidaId=${encodeURIComponent(match.id)}">Ver análise</a>
                </div>
            </article>
        `).join('');
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        const opponent = document.getElementById('match-opponent').value.trim();
        const date = document.getElementById('match-date').value;
        if (!opponent || !date) {
            error.textContent = 'Informe o adversário e a data da partida.';
            return;
        }

        team.partidas.push({
            id: window.createScoutId('match'),
            adversario: opponent,
            data: date,
            criadoEm: new Date().toISOString()
        });
        saveTeam();
        form.reset();
        document.getElementById('match-date').value = todayAsInputDate();
        error.textContent = '';
        renderMatches();
    });

    matchList.addEventListener('click', event => {
        const button = event.target.closest('[data-launch]');
        if (!button) return;
        const match = team.partidas.find(item => item.id === button.dataset.launch);
        if (!match) {
            error.textContent = 'A partida selecionada não foi encontrada.';
            return;
        }
        launchScout(match);
    });

    renderMatches();
});
