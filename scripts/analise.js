window.onScoutReady(() => {
    const params = new URLSearchParams(location.search);
    const session = window.readScoutSession?.() || {};
    const teamId = params.get('id') || params.get('timeId') || session.timeSelecionado || '';
    const team = window.getScoutTeam?.(teamId);
    const matchId = params.has('geral')
        ? ''
        : params.get('partidaId')
            || (session.timeSelecionado === team?.id ? session.partidaSelecionada : '')
            || '';
    const match = team?.partidas?.find(item => item.id === matchId);
    if (team && (params.has('id') || params.has('partidaId') || params.has('geral'))) {
        window.setScoutTeamContext(team, matchId);
    }
    const playerFilter = document.getElementById('filter-player');
    const metricGrid = document.getElementById('metric-grid');
    const teamIdentity = document.getElementById('analysis-team-identity');
    const roster = team?.jogadores || [];

    if (teamIdentity && team) teamIdentity.innerHTML = window.renderScoutTeamIdentity(team, 'medium');

    function readActions() {
        return window.readScoutActions();
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[character]));
    }

    function unique(values) {
        return [...new Set(values.filter(Boolean))].sort((first, second) => first.localeCompare(second, 'pt-BR'));
    }

    function detailsOf(action) {
        return action.detalhes || action.atributos || {};
    }

    function teamActions() {
        if (!team) return [];
        return readActions().filter(action => {
            const belongsToTeam = action.timeId
                ? action.timeId === team.id
                : action.time === team.nome
                    && action.esporte === team.esporte
                    && action.superficie === team.superficie;
            return belongsToTeam && action.lado !== 'adversario' && (!matchId || action.partidaId === matchId);
        });
    }

    function visibleActions(actions) {
        const selectedPlayer = playerFilter.value;
        return selectedPlayer ? actions.filter(action => action.jogador === selectedPlayer) : actions;
    }

    function renderPlayerOptions() {
        const previous = playerFilter.value;
        playerFilter.innerHTML = '<option value="">Todos os jogadores</option>' + roster
            .map(player => `<option value="${escapeHtml(player.nome)}">${escapeHtml(player.nome)}</option>`)
            .join('');
        playerFilter.value = roster.some(player => player.nome === previous) ? previous : '';
    }

    function renderMetrics(actions, selectedPlayer) {
        const playerCount = new Set(actions.map(action => action.jogador).filter(Boolean)).size;
        const indicatorCount = unique(actions.map(action => action.tipo)).length;
        const periodsCount = unique(actions.map(action => action.periodo)).length;
        const metrics = selectedPlayer
            ? [['Ações registradas', actions.length], ['Indicadores registrados', indicatorCount], ['Períodos com ações', periodsCount]]
            : [['Ações registradas', actions.length], ['Jogadores em ação', playerCount], ['Indicadores registrados', indicatorCount]];
        metricGrid.innerHTML = metrics.map(([label, value]) => `<article class="metric"><strong>${value}</strong><span>${label}</span></article>`).join('');
    }

    function renderBars(elementId, rows, noteId) {
        const element = document.getElementById(elementId);
        const note = document.getElementById(noteId);
        if (!rows.length) {
            element.innerHTML = `<p class="empty-state">Ainda não há ações registradas ${match ? 'para esta partida' : 'para este time'}.</p>`;
            note.textContent = '';
            return;
        }
        const max = Math.max(1, ...rows.map(([, value]) => value));
        element.innerHTML = rows.map(([label, value]) => `<div class="bar-row"><span>${escapeHtml(label)}</span><div class="bar-track"><div class="bar-fill" style="width:${(value / max) * 100}%"></div></div><strong>${value}</strong></div>`).join('');
        note.textContent = `${rows.length} jogador(es)`;
    }

    function renderComparison(actions) {
        const content = document.getElementById('comparison-content');
        const note = document.getElementById('comparison-note');
        const players = roster.map(player => player.nome).filter(Boolean);
        const indicators = unique(actions.map(action => action.tipo));
        if (!players.length || !indicators.length) {
            content.innerHTML = '<p class="empty-state">A comparação aparecerá quando houver ações registradas.</p>';
            note.textContent = '';
            return;
        }
        const header = players.map(player => `<th>${escapeHtml(player)}</th>`).join('');
        const rows = indicators.map(indicator => {
            const cells = players.map(player => {
                const count = actions.filter(action => action.tipo === indicator && action.jogador === player).length;
                return `<td>${count}</td>`;
            }).join('');
            return `<tr><th scope="row">${escapeHtml(indicator)}</th>${cells}</tr>`;
        }).join('');
        content.innerHTML = `<table class="comparison-table"><thead><tr><th>Indicador</th>${header}</tr></thead><tbody>${rows}</tbody></table>`;
        note.textContent = `${indicators.length} indicador(es) do Scout`;
    }

    function renderDonut(actions, selectedPlayer) {
        const content = document.getElementById('donut-content');
        const title = document.getElementById('donut-title');
        const note = document.getElementById('donut-note');
        title.textContent = selectedPlayer ? `Distribuição das ações de ${selectedPlayer}` : 'Distribuição das ações do time';
        const totals = actions.reduce((groups, action) => {
            const label = action.tipo || 'Ação sem tipo';
            groups[label] = (groups[label] || 0) + 1;
            return groups;
        }, {});
        const entries = Object.entries(totals).sort((first, second) => second[1] - first[1]);
        const total = entries.reduce((sum, [, value]) => sum + value, 0);
        if (!total) {
            content.innerHTML = '<p class="empty-state">Ainda não há dados para distribuir.</p>';
            note.textContent = '';
            return;
        }
        const palette = ['--chart-blue', '--chart-cyan', '--chart-blue-dark', '--chart-navy', '--chart-lime', '--chart-sky'];
        const styles = getComputedStyle(document.documentElement);
        const colors = palette.map(color => styles.getPropertyValue(color).trim());
        let cursor = 0;
        const segments = entries.map(([, value], index) => {
            const start = cursor;
            cursor += (value / total) * 100;
            return `${colors[index % colors.length]} ${start}% ${cursor}%`;
        }).join(', ');
        const legend = entries.map(([label, value], index) => `<li><span class="legend-swatch" style="background:${colors[index % colors.length]}"></span><span>${escapeHtml(label)}</span><strong>${value} (${Math.round((value / total) * 100)}%)</strong></li>`).join('');
        content.innerHTML = `<div class="donut-chart" style="--donut-segments:${segments}"><div class="donut-center"><strong>${total}</strong><span>Ações</span></div></div><ul class="donut-legend">${legend}</ul>`;
        note.textContent = `${total} registro(s) considerados`;
    }

    function positionPercent(action) {
        const position = action.posicao || {};
        const left = Number.isFinite(Number(position.xPercent)) ? Number(position.xPercent) : ((Number(position.coluna) - 0.5) / 53) * 100;
        const top = Number.isFinite(Number(position.yPercent)) ? Number(position.yPercent) : ((Number(position.linha) - 0.5) / 30) * 100;
        return { left: Math.max(0, Math.min(100, left)), top: Math.max(0, Math.min(100, top)) };
    }

    function renderMap(actions) {
        const map = document.getElementById('action-map');
        const court = team && window.getScoutCourtConfig?.(team.esporte, team.superficie);
        if (!actions.length || !actions.some(action => action.posicao)) {
            map.innerHTML = '<p class="empty-state">Não há posições para exibir.</p>';
            return;
        }
        if (!court) {
            map.innerHTML = '<p class="empty-state">Não há uma representação cadastrada para esta combinação.</p>';
            return;
        }
        const markers = actions.filter(action => action.posicao).map(action => {
            const position = positionPercent(action);
            const result = detailsOf(action).resultado;
            return `<span class="map-dot" style="left:${position.left}%;top:${position.top}%" data-label="${escapeHtml(action.tipo)}${result ? `: ${escapeHtml(result)}` : ''}"></span>`;
        }).join('');
        map.innerHTML = `<div class="map-surface" style="background-image:url('${court.surfaceImage}')"><img src="${court.courtImage}" alt="${escapeHtml(court.label)}"><div class="map-markers">${markers}</div></div>`;
    }

    function renderTable(actions, selectedPlayer) {
        const tableBody = document.getElementById('actions-table');
        tableBody.innerHTML = actions.length ? actions.map(action => `<tr><td>${escapeHtml(action.tempo || '--:--')}</td><td>${escapeHtml(action.jogador || 'Sem nome')}</td><td>${escapeHtml(action.tipo || 'Ação sem tipo')}</td><td>${escapeHtml(detailsOf(action).resultado || 'Sem resultado')}</td><td>${action.posicao ? `${action.posicao.linha}, ${action.posicao.coluna}` : 'Sem posição'}</td></tr>`).join('') : `<tr><td colspan="5" class="empty-state">Ainda não há ações registradas ${match ? 'para esta partida' : 'para este time'}.</td></tr>`;
        document.getElementById('table-note').textContent = `${actions.length} registro(s)${selectedPlayer ? ` de ${selectedPlayer}` : ''}`;
    }

    function render() {
        renderPlayerOptions();
        const selectedPlayer = playerFilter.value;
        const actions = teamActions();
        const selectedActions = visibleActions(actions);
        const isIndividual = Boolean(selectedPlayer);
        document.getElementById('analysis-mode').textContent = match
            ? (isIndividual ? 'ANÁLISE INDIVIDUAL DA PARTIDA' : 'ANÁLISE DA PARTIDA')
            : (isIndividual ? 'ANÁLISE INDIVIDUAL' : 'ANÁLISE GERAL DO TIME');
        document.getElementById('selected-player').textContent = selectedPlayer || 'Todos os jogadores';
        document.getElementById('result-count').textContent = `${selectedActions.length} ação(ões) encontrada(s)`;
        const score = team && match ? window.getScoutMatchScore(team, match.id) : null;
        document.getElementById('analysis-context').textContent = team
            ? `${team.nome} • ${team.esporte?.charAt(0).toUpperCase()}${team.esporte?.slice(1)}${team.superficie ? ` • ${window.scoutSurfaceLabel(team.superficie)}` : ''}${match ? ` • vs. ${match.adversario} • placar Scout ${score.team}–${score.opponent}` : matchId ? ' • partida não encontrada' : ''}`
            : 'Time não selecionado';
        renderMetrics(selectedActions, isIndividual);
        document.getElementById('actions-chart-title').textContent = isIndividual ? `Indicadores de ${selectedPlayer}` : 'Participação dos jogadores';
        if (isIndividual) {
            const counts = selectedActions.reduce((totals, action) => {
                const label = action.tipo || 'Ação sem tipo';
                totals[label] = (totals[label] || 0) + 1;
                return totals;
            }, {});
            renderBars('actions-chart', Object.entries(counts).sort((first, second) => second[1] - first[1]), 'actions-chart-note');
        } else {
            const participation = roster.map(player => [player.nome, actions.filter(action => action.jogador === player.nome).length]);
            renderBars('actions-chart', participation, 'actions-chart-note');
        }
        document.getElementById('comparison-panel').hidden = isIndividual;
        if (!isIndividual) renderComparison(actions);
        renderDonut(selectedActions, selectedPlayer);
        renderMap(selectedActions);
        renderTable(selectedActions, selectedPlayer);
    }

    playerFilter.addEventListener('change', render);
    window.addEventListener('storage', render);
    render();
});