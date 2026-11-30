window.onScoutReady(() => {
    const params = new URLSearchParams(location.search);
    const editingId = params.get('id');
    const preselectedSport = params.get('esporte');
    let teams = window.readScoutTeams();
    let team = editingId ? teams.find(item => item.id === editingId) : null;
    if (editingId && !team) {
        throw new Error(`Não foi possível editar o time "${editingId}" porque ele não existe.`);
    }
    let selectedImage = team?.foto || null;
    let photoWasUploaded = Boolean(selectedImage && !selectedImage.startsWith('data:image/svg+xml'));
    const savedUniform = window.getScoutUniformForTeam(team);

    const form = document.getElementById('team-form');
    const name = document.getElementById('team-name');
    const sport = document.getElementById('team-sport');
    const surface = document.getElementById('team-surface');
    const photo = document.getElementById('team-photo');
    const error = document.getElementById('team-error');
    const saveButton = document.getElementById('save-team');
    const uniformEditor = window.mountScoutUniformEditor({
        root: document.getElementById('uniform-editor'),
        teamId: team?.id || '',
        initialUniform: savedUniform
    });

    document.getElementById('uniform-cancel').addEventListener('click', () => {
        uniformEditor.restore(savedUniform);
    });
    document.getElementById('uniform-reset').addEventListener('click', () => {
        uniformEditor.restore(window.getDefaultScoutUniform(team?.id || ''));
    });

    function updateSurfaces() {
        surface.innerHTML = '<option value="">Selecione</option>';
        Object.keys(window.SCOUT_COURT_CONFIG[sport.value] || {}).forEach(value => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = window.scoutSurfaceLabel(value);
            surface.appendChild(option);
        });
        if (team?.superficie) surface.value = team.superficie;
    }

    if (team) {
        document.getElementById('page-title').textContent = 'Editar time';
        saveButton.textContent = 'Salvar alterações';
        name.value = window.capitalizeScoutName(team.nome);
        sport.value = team.esporte;
        updateSurfaces();
        document.getElementById('editing-team-identity').innerHTML = window.renderScoutTeamIdentity(team, 'large');
        document.getElementById('editing-team-identity').classList.remove('hidden');
    } else if (preselectedSport && window.SCOUT_COURT_CONFIG[preselectedSport]) {
        sport.value = preselectedSport;
        updateSurfaces();
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[character]));
    }

    sport.addEventListener('change', updateSurfaces);
    name.addEventListener('blur', () => {
        name.value = window.capitalizeScoutName(name.value);
    });
    photo.addEventListener('change', async event => {
        const file = event.target.files[0];
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            error.textContent = 'Selecione uma foto JPG, PNG ou WEBP.';
            photo.value = '';
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            error.textContent = 'A foto deve ter no máximo 5 MB.';
            photo.value = '';
            return;
        }
        try {
            selectedImage = await window.readScoutPlayerPhoto(file);
            photoWasUploaded = true;
            error.textContent = '';
        } catch (photoError) {
            error.textContent = 'Não foi possível carregar a foto selecionada.';
            console.error(photoError);
        }
    });

    form.addEventListener('submit', event => {
        event.preventDefault();
        const teamName = window.capitalizeScoutName(name.value);
        if (!teamName || !sport.value || !surface.value) {
            error.textContent = 'Preencha nome, esporte e superfície.';
            return;
        }
        name.value = teamName;

        const savedTeam = team || {
            id: window.createScoutId('team'),
            jogadores: [],
            criadoEm: new Date().toISOString()
        };
        savedTeam.nome = teamName;
        savedTeam.esporte = sport.value;
        savedTeam.superficie = surface.value;
        savedTeam.uniforme = uniformEditor.getValue();
        savedTeam.uniforme.timeId = String(savedTeam.id);
        savedTeam.foto = photoWasUploaded && selectedImage
            ? selectedImage
            : window.createGenericTeamImage(sport.value);

        teams = team
            ? teams.map(item => item.id === savedTeam.id ? savedTeam : item)
            : [...teams, savedTeam];
        window.saveScoutTeams(teams);
        location.href = `time.html?id=${encodeURIComponent(savedTeam.id)}`;
    });
});
