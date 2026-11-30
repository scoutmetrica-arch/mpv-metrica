window.onScoutReady(() => {
    const params = new URLSearchParams(location.search);
    const session = window.readScoutSession();
    const teamId = params.get('id') || params.get('timeId') || session.timeSelecionado || '';
    const team = window.getScoutTeam(teamId);
    const content = document.getElementById('team-dashboard-content');

    if (!team) {
        content.innerHTML = '<section class="empty-state"><h1>Selecione um time</h1><p>O Dashboard mostra o resumo do time selecionado.</p><a class="primary-button" href="times.html">Ver meus times</a></section>';
        return;
    }

    const matchId = params.get('partidaId')
        || (session.timeSelecionado === team.id ? session.partidaSelecionada : '')
        || '';
    window.setScoutTeamContext(team, matchId);
    document.getElementById('page-title').textContent = team.nome;
    document.getElementById('team-identity').innerHTML = window.renderScoutTeamIdentity(team, 'large');
    document.getElementById('dashboard-sport').textContent = `${team.esporte[0].toUpperCase()}${team.esporte.slice(1)}`;
    document.getElementById('dashboard-player-count').textContent = Array.isArray(team.jogadores) ? team.jogadores.length : 0;
    document.getElementById('dashboard-match-count').textContent = Array.isArray(team.partidas) ? team.partidas.length : 0;
});
