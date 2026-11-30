window.onScoutReady(() => {
    const id = new URLSearchParams(location.search).get('id');
    const teams = window.readScoutTeams();
    const team = teams.find(item => item.id === id);
    const markerContainer = document.getElementById('position-markers');
    const editor = document.getElementById('editor-panel');
    const form = document.getElementById('player-form');
    const error = document.getElementById('player-error');
    const removeButton = document.getElementById('remove-player');
    const nameInput = document.getElementById('player-name');
    const photoPreview = document.getElementById('player-photo-preview');
    let selectedPosition = null;
    let currentPlayerPhoto = '';
    let draggingMarker = null;
    let suppressMarkerClick = false;

    if (!team) {
        document.querySelector('.formation-shell').innerHTML = '<section class="missing-team"><h1>Time não encontrado</h1><a class="primary-button" href="times.html">Voltar para Times</a></section>';
        return;
    }

    team.jogadores = Array.isArray(team.jogadores) ? team.jogadores : [];
    const formation = window.getScoutFormationConfig(team.esporte, team.superficie);
    if (!formation) {
        document.querySelector('.formation-shell').innerHTML = `<section class="missing-team"><h1>Formação não configurada para este esporte e superfície.</h1><a class="primary-button" href="time.html?id=${encodeURIComponent(team.id)}">Voltar para o dashboard</a></section>`;
        return;
    }
    const positionsForTeam = formation.posicoes.map(position => [position.nome, position.x, position.y]);
    const knownPositions = new Set(team.jogadores.map(player => player.posicao).filter(Boolean));
    team.jogadores.filter(player => !player.posicao).forEach(player => {
        const nextPosition = positionsForTeam.find(([position]) => !knownPositions.has(position));
        if (nextPosition) {
            player.posicao = nextPosition[0];
            knownPositions.add(nextPosition[0]);
        }
    });
    if (team.jogadores.some(player => player.posicao)) window.saveScoutTeams(teams);
    const config = window.getScoutCourtConfig(team.esporte, team.superficie);
    const sportLabel = capitalize(team.esporte);
    const surfaceLabel = window.scoutSurfaceLabel(team.superficie);
    const courtStage = document.querySelector('.court-stage');
    courtStage?.classList.toggle('sand-rotated', team.esporte === 'futebol' && team.superficie === 'areia');
    document.getElementById('sport-label').textContent = sportLabel;
    document.getElementById('surface-label').textContent = surfaceLabel;
    document.getElementById('team-context').innerHTML = window.renderScoutTeamIdentity(team, 'medium');
    const courtSurface = document.getElementById('court-surface');
    const courtMarkings = document.getElementById('court-markings');
    courtSurface.alt = config?.label || `${sportLabel} ${surfaceLabel}`;
    courtMarkings.alt = `Marcações de ${config?.label || sportLabel}`;
    loadCourtSurface(courtSurface, config?.surfaceImage || '');
    loadCourtMarkings(courtMarkings, team.esporte, team.superficie, config?.courtImage || '');

    function capitalize(value) {
        return String(value || '').charAt(0).toUpperCase() + String(value || '').slice(1);
    }

    function loadCourtSurface(imageElement, source) {
        if (!source) {
            imageElement.removeAttribute('src');
            return;
        }
        const courtStage = imageElement.closest('.court-stage');
        if (team.esporte === 'futebol' && team.superficie === 'areia') {
            courtStage?.classList.remove('court-stage--landscape');
            loadPortraitImage(imageElement, source);
            imageElement.style.objectFit = 'contain';
            return;
        }
        courtStage?.classList.remove('court-stage--landscape');
        loadPortraitImage(imageElement, source);
    }

    function loadCourtMarkings(imageElement, sport, surface, markingSource) {
        if (sport === 'futebol' && surface === 'areia') {
            imageElement.style.display = '';
            imageElement.src = createBeachHalfCourtMarkings();
            return;
        }
        imageElement.style.display = '';
        if (!markingSource) {
            imageElement.removeAttribute('src');
            return;
        }
        loadPortraitImage(imageElement, markingSource);
    }

    function loadPortraitImage(imageElement, source) {
        const sourceImage = new Image();
        sourceImage.addEventListener('load', () => {
            const cropWidth = Math.floor(sourceImage.naturalWidth / 2);
            const cropHeight = sourceImage.naturalHeight;
            const canvas = document.createElement('canvas');
            canvas.width = cropHeight;
            canvas.height = cropWidth;
            const context = canvas.getContext('2d');
            if (!context) {
                imageElement.src = source;
                return;
            }
            context.translate(0, canvas.height);
            context.rotate(-Math.PI / 2);
            context.drawImage(sourceImage, 0, 0, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
            imageElement.src = canvas.toDataURL('image/png');
        });
        sourceImage.addEventListener('error', () => {
            imageElement.removeAttribute('src');
        });
        sourceImage.src = source;
    }

    function createBeachHalfCourtMarkings() {
        const svg = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 152" preserveAspectRatio="none">
                <g fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="6" y="4" width="88" height="144"/>
                    <line x1="6" y1="148" x2="94" y2="148" stroke-width="2"/>
                    <rect x="24" y="4" width="52" height="25"/>
                    <rect x="36" y="4" width="28" height="9"/>
                    <circle cx="50" cy="148" r="10"/>
                    <circle cx="50" cy="148" r="1" fill="#fff"/>
                    <circle cx="50" cy="29" r="8"/>
                    <circle cx="50" cy="29" r="1" fill="#fff"/>
                </g>
            </svg>`;
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[character]));
    }

    function persist() {
        window.saveScoutTeams(teams);
        const session = window.readScoutSession();
        if (session.timeSelecionado === team.id) {
            const players = window.teamPlayersForScout(team);
            window.saveScoutSession({
                ...session,
                esporte: team.esporte,
                superficie: team.superficie,
                jogadores: players,
                times: [team.nome],
                timeA: players,
                timeB: []
            });
        }
    }

    function getPlayer(position) {
        return team.jogadores.find(player => player.posicao === position);
    }

    function renderMarkers() {
        const positions = formation.posicoes.map(position => [position.nome, position.x, position.y]);
        markerContainer.innerHTML = positions.map(([position, left, top]) => {
            const player = getPlayer(position);
            const customPosition = player?.elencoPosicao;
            let markerLeft = left;
            let markerTop = top;
            if (customPosition && Number.isFinite(Number(customPosition.x)) && Number.isFinite(Number(customPosition.y))) {
                const clamped = window.clampScoutPosition(team.esporte, team.superficie, customPosition.x, customPosition.y, top);
                markerLeft = clamped.x;
                markerTop = clamped.y;
            }
            return `<button type="button" class="position-marker${player ? ' filled' : ''}" data-position="${escapeHtml(position)}" style="left:${markerLeft}%;top:${markerTop}%">
                <span class="shirt-number">${player ? escapeHtml(player.camiseta) : '＋'}</span>
                <small>${escapeHtml(player?.nome || position)}</small>
            </button>`;
        }).join('');
        document.getElementById('start-scout').disabled = positions.some(([position]) => !getPlayer(position));
    }

    function openEditor(position) {
        selectedPosition = position;
        const player = getPlayer(position);
        document.getElementById('editor-position').textContent = position;
        nameInput.value = player?.nome || '';
        document.getElementById('player-number').value = player?.camiseta ?? '';
        document.getElementById('player-age').value = player?.idade ?? '';
        document.getElementById('player-state').value = player?.estado || '';
        document.getElementById('player-country').value = player?.pais || '';
        document.getElementById('player-photo').value = '';
        currentPlayerPhoto = player?.foto || '';
        photoPreview.src = currentPlayerPhoto || window.genericPlayerAvatar();
        error.textContent = '';
        validatePlayerName(false);
        removeButton.classList.toggle('hidden', !player);
        editor.classList.add('open');
        editor.setAttribute('aria-hidden', 'false');
        document.getElementById('player-name').focus();
    }

    function validatePlayerName(showError = true) {
        const value = nameInput.value.trim();
        const valid = window.isValidScoutPlayerName(value);
        const message = !value
            ? 'Informe o nome do jogador.'
            : !valid && /[\p{N}]/u.test(value)
            ? 'Digite um nome válido. Números não são permitidos.'
            : !valid
                ? 'Digite um nome válido usando letras e separadores apropriados.'
                : '';
        nameInput.setCustomValidity(message);
        if (showError) error.textContent = message;
        return valid;
    }

    nameInput.addEventListener('invalid', () => validatePlayerName());
    nameInput.addEventListener('input', () => validatePlayerName());
    nameInput.addEventListener('blur', () => {
        if (validatePlayerName(false)) nameInput.value = window.capitalizeScoutName(nameInput.value);
    });
    document.getElementById('player-photo').addEventListener('change', event => {
        const file = event.target.files[0];
        if (!file) {
            photoPreview.src = currentPlayerPhoto || window.genericPlayerAvatar();
            return;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            error.textContent = 'Escolha uma foto JPG, PNG ou WEBP.';
            event.target.value = '';
            photoPreview.src = currentPlayerPhoto || window.genericPlayerAvatar();
            return;
        }
        const reader = new FileReader();
        reader.addEventListener('load', () => { photoPreview.src = reader.result; });
        reader.addEventListener('error', () => { error.textContent = 'Não foi possível carregar a foto selecionada.'; });
        reader.readAsDataURL(file);
    });

    markerContainer.addEventListener('pointerdown', event => {
        const marker = event.target.closest('[data-position]');
        if (!marker) return;
        const position = marker.dataset.position;
        const player = getPlayer(position);
        if (!player) return;
        const rect = markerContainer.getBoundingClientRect();
        const originalStyleLeft = parseFloat(marker.style.left);
        const originalStyleTop = parseFloat(marker.style.top);
        draggingMarker = {
            marker,
            position,
            rect,
            referenceY: originalStyleTop,
            moved: false
        };
        marker.setPointerCapture?.(event.pointerId);
    });

    markerContainer.addEventListener('pointermove', event => {
        if (!draggingMarker) return;
        const rect = draggingMarker.rect;
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        const clamped = window.clampScoutPosition(
            team.esporte,
            team.superficie,
            x,
            y,
            draggingMarker.referenceY
        );
        draggingMarker.marker.style.left = `${clamped.x}%`;
        draggingMarker.marker.style.top = `${clamped.y}%`;
        draggingMarker.moved = true;
    });

    function finishMarkerDrag(event) {
        if (!draggingMarker) return;
        const { marker, position, moved } = draggingMarker;
        marker.releasePointerCapture?.(event.pointerId);
        if (moved) {
            suppressMarkerClick = true;
            const player = getPlayer(position);
            if (player) {
                player.elencoPosicao = {
                    x: parseFloat(marker.style.left),
                    y: parseFloat(marker.style.top)
                };
                persist();
            }
            setTimeout(() => { suppressMarkerClick = false; }, 0);
        }
        draggingMarker = null;
    }

    markerContainer.addEventListener('pointerup', finishMarkerDrag);
    markerContainer.addEventListener('pointercancel', finishMarkerDrag);

    markerContainer.addEventListener('click', event => {
        if (suppressMarkerClick) return;
        const marker = event.target.closest('[data-position]');
        if (marker) openEditor(marker.dataset.position);
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const name = window.capitalizeScoutName(nameInput.value);
        const number = Number(document.getElementById('player-number').value);
        const ageValue = document.getElementById('player-age').value;
        const age = ageValue ? Number(ageValue) : '';
        const state = document.getElementById('player-state').value.trim();
        const country = document.getElementById('player-country').value.trim();
        const photoInput = document.getElementById('player-photo');
        const photoFile = photoInput.files[0];
        if (!validatePlayerName()) {
            return;
        }
        if (!name || !Number.isInteger(number) || number < 0 || number > 99) {
            error.textContent = 'Informe um nome e uma camisa entre 0 e 99.';
            return;
        }
        if (ageValue && (!Number.isInteger(age) || age < 1 || age > 120)) {
            error.textContent = 'Informe uma idade válida entre 1 e 120 anos.';
            return;
        }
        if (team.jogadores.some(player => player.posicao !== selectedPosition && Number(player.camiseta) === number)) {
            error.textContent = 'Este número de camisa já está sendo utilizado.';
            return;
        }
        if (photoFile && !['image/jpeg', 'image/png', 'image/webp'].includes(photoFile.type)) {
            error.textContent = 'Escolha uma foto JPG, PNG ou WEBP.';
            return;
        }
        if (photoFile && photoFile.size > 5 * 1024 * 1024) {
            error.textContent = 'A foto deve ter no máximo 5 MB.';
            return;
        }
        if (photoFile) {
            try {
                currentPlayerPhoto = await window.readScoutPlayerPhoto(photoFile);
            } catch {
                error.textContent = 'Não foi possível carregar a foto selecionada.';
                return;
            }
        }
        const current = getPlayer(selectedPosition);
        const previousPlayer = current ? { ...current } : null;
        const previousName = current?.nome || '';
        const storageSnapshots = ['scoutTeams', 'scoutSession', 'scoutData'].map(key => ({
            key,
            value: window.scoutStorage.getItem(key)
        }));
        let addedPlayer = null;
        nameInput.value = name;
        if (current) {
            current.nome = name;
            current.camiseta = number;
            current.idade = age;
            current.estado = state;
            current.pais = country;
            if (currentPlayerPhoto) current.foto = currentPlayerPhoto;
        } else {
            addedPlayer = {
                id: window.createScoutId('player'),
                nome: name,
                camiseta: number,
                posicao: selectedPosition,
                idade: age,
                estado: state,
                pais: country,
                foto: currentPlayerPhoto
            };
            team.jogadores.push(addedPlayer);
        }
        try {
            persist();
            if (current) window.renameScoutPlayerActions(team, previousPlayer, previousName, name);
        } catch (saveError) {
            if (current && previousPlayer) {
                Object.keys(current).forEach(key => delete current[key]);
                Object.assign(current, previousPlayer);
            } else if (addedPlayer) {
                team.jogadores = team.jogadores.filter(player => player !== addedPlayer);
            }
            try {
                storageSnapshots.forEach(({ key, value }) => {
                    if (value === null) window.scoutStorage.removeItem(key);
                    else window.scoutStorage.setItem(key, value);
                });
            } catch (restoreError) {
                console.error('Não foi possível restaurar os dados após falha ao salvar o jogador.', restoreError);
            }
            error.textContent = 'Não foi possível salvar o jogador. Tente novamente.';
            console.error(saveError);
            return;
        }
        renderMarkers();
        editor.classList.remove('open');
        editor.setAttribute('aria-hidden', 'true');
        document.getElementById('player-name').setCustomValidity('');
    });

    removeButton.addEventListener('click', () => {
        team.jogadores = team.jogadores.filter(player => player.posicao !== selectedPosition);
        persist();
        renderMarkers();
        editor.classList.remove('open');
        editor.setAttribute('aria-hidden', 'true');
    });

    document.getElementById('close-editor').addEventListener('click', () => {
        editor.classList.remove('open');
        editor.setAttribute('aria-hidden', 'true');
    });

    document.getElementById('start-scout').addEventListener('click', () => {
        const positions = formation.posicoes.map(position => [position.nome, position.x, position.y]);
        if (positions.some(([position]) => !getPlayer(position))) {
            return;
        }
        const params = new URLSearchParams(location.search);
        const previousSession = window.readScoutSession();
        const matchId = params.get('partidaId')
            || (previousSession.timeSelecionado === team.id ? previousSession.partidaSelecionada : '')
            || '';
        window.setScoutTeamContext(team, matchId);
        location.href = matchId
            ? `scout.html?id=${encodeURIComponent(team.id)}&partidaId=${encodeURIComponent(matchId)}`
            : `partidas.html?id=${encodeURIComponent(team.id)}`;
    });

    renderMarkers();
});
