window.onScoutReady(() => {
    const sport = document.body.dataset.sport;
    const config = window.SCOUT_COURT_CONFIG[sport];
    const labels = { futebol: 'Futebol', basquete: 'Basquete', handebol: 'Handball' };
    const surfaces = document.getElementById('sport-surfaces');

    if (!config || !surfaces) {
        throw new Error(`Configuração esportiva ausente: ${sport}`);
    }

    document.title = `${labels[sport]} | Métrica`;
    document.getElementById('sport-heading').textContent = labels[sport];
    document.getElementById('sport-description').textContent =
        `Selecione ${labels[sport]} para acessar os times, jogadores, partidas e análises desta modalidade.`;

    surfaces.innerHTML = Object.values(config).map(surface => `
        <article class="surface-chip">
            <span class="surface-mark" aria-hidden="true">✓</span>
            <div><strong>${surface.label}</strong><span>${surface.modalidade}</span></div>
        </article>
    `).join('');
});
