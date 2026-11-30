window.onScoutReady(() => {
    const params = new URLSearchParams(location.search);
    const session = window.readScoutSession?.() || {};
    const teamId = params.get('id') || params.get('timeId') || session.timeSelecionado || '';
    const matchId = params.has('geral')
        ? ''
        : params.get('partidaId')
        || (session.timeSelecionado === teamId ? session.partidaSelecionada : '')
        || '';
    const query = new URLSearchParams();

    if (teamId) query.set('id', teamId);
    if (matchId) query.set('partidaId', matchId);
    if (params.has('geral')) query.set('geral', '1');
    const suffix = query.size ? `?${query}` : '';
    const currentPage = location.pathname.split('/').pop().toLowerCase();
    const relatedPages = {
        'criar-time.html': 'times.html',
        'elenco.html': 'times.html',
        'partidas.html': 'times.html',
        'basquete.html': 'esportes.html',
        'futebol.html': 'esportes.html',
        'handball.html': 'esportes.html'
    };

    document.querySelectorAll('[data-team-route]').forEach(link => {
        const routes = {
            dashboard: 'time.html',
            roster: 'elenco.html',
            matches: 'partidas.html',
            scout: 'scout.html',
            analysis: 'analise.html'
        };
        const route = routes[link.dataset.teamRoute];
        if (!route) return;
        if (link.dataset.analysisScope === 'team') {
            const teamQuery = new URLSearchParams();
            if (teamId) teamQuery.set('id', teamId);
            teamQuery.set('geral', '1');
            link.href = `analise.html?${teamQuery}`;
            return;
        }
        link.href = `${route}${suffix}`;
    });

    document.querySelectorAll('.tool-navigation a').forEach(link => {
        const targetPage = new URL(link.href, location.href).pathname.split('/').pop().toLowerCase();
        if (targetPage === 'jogadores.html' && teamId) {
            link.href = `jogadores.html?${new URLSearchParams({ timeId: teamId })}`;
        }
        const isCurrentPage = targetPage === currentPage
            || (relatedPages[currentPage] && targetPage === relatedPages[currentPage]);
        link.classList.toggle('active', Boolean(isCurrentPage));
        if (isCurrentPage) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
});
