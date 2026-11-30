window.onScoutReady(() => {
    const container = document.getElementById('teams-list');
    const params = new URLSearchParams(location.search);
    const selectedSport = params.get('esporte');
    const sportLabels = { futebol: 'Futebol', basquete: 'Basquete', handebol: 'Handball' };
    const createLink = document.getElementById('create-team-link');
    const title = document.getElementById('teams-title');
    const description = document.getElementById('teams-description');

    if (selectedSport && !sportLabels[selectedSport]) {
        throw new Error(`Modalidade inválida: ${selectedSport}`);
    }

    if (selectedSport) {
        title.textContent = `Times de ${sportLabels[selectedSport]}`;
        description.textContent = `Selecione um time de ${sportLabels[selectedSport]} ou cadastre uma nova equipe.`;
        createLink.href = `criar-time.html?esporte=${encodeURIComponent(selectedSport)}`;
    }

    function render() {
        const teams = window.readScoutTeams().filter(team => !selectedSport || team.esporte === selectedSport);

        if (!teams.length) {
            container.innerHTML = `
                <section class="empty-state">
                    <h2>${selectedSport ? `Você ainda não possui times de ${sportLabels[selectedSport]}.` : 'Você ainda não possui nenhum time.'}</h2>
                    <p>Crie seu primeiro time para cadastrar jogadores, partidas e iniciar o scout.</p>
                    <a class="primary-button" href="${createLink.href}">+ Criar novo time</a>
                </section>`;
            return;
        }

        container.innerHTML = teams.map(team => `
            <article class="team-card">
                <div class="team-card-content">
                    <div class="team-card-top">
                        ${window.renderScoutTeamIdentity(team, 'small')}
                        ${window.renderScoutUniform(team, 'card')}
                    </div>
                    <strong>${Array.isArray(team.jogadores) ? team.jogadores.length : 0} jogador(es)</strong>
                    <div class="team-card-actions">
                        <a class="primary-button" href="time.html?id=${encodeURIComponent(team.id)}">Abrir dashboard</a>
                        <a class="secondary-button" href="elenco.html?id=${encodeURIComponent(team.id)}">Elenco</a>
                        <a class="secondary-button" href="jogadores.html?timeId=${encodeURIComponent(team.id)}&aba=time">Jogadores do Time</a>
                        <a class="secondary-button" href="partidas.html?id=${encodeURIComponent(team.id)}">Partidas (${Array.isArray(team.partidas) ? team.partidas.length : 0})</a>
                        <a class="text-button" href="criar-time.html?id=${encodeURIComponent(team.id)}">Editar time</a>
                    </div>
                </div>
            </article>
        `).join('');
    }

    render();
    window.addEventListener('storage', render);
    
});

