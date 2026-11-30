window.SCOUT_SESSION_KEY = 'scoutSession';
window.SCOUT_TEAMS_KEY = 'scoutTeams';

window.readScoutSession = function readScoutSession() {
    try {
        const value = JSON.parse(window.scoutStorage.getItem(window.SCOUT_SESSION_KEY) || '{}');
        return value && typeof value === 'object' ? value : {};
    } catch (error) {
        return {};
    }
};

window.saveScoutSession = function saveScoutSession(session) {
    const previous = window.readScoutSession();
    window.scoutStorage.setItem(window.SCOUT_SESSION_KEY, JSON.stringify(session));
    return window.queueScoutLocalSave?.('session', session, previous);
};

window.readScoutPreferences = function readScoutPreferences() {
    try {
        const value = JSON.parse(window.scoutStorage.getItem('scoutPreferences') || '{}');
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) {
        throw new Error('As preferências locais estão inválidas.', { cause: error });
    }
};

window.saveScoutPreferences = function saveScoutPreferences(preferences) {
    const previous = window.readScoutPreferences();
    try {
        window.scoutStorage.setItem('scoutPreferences', JSON.stringify(preferences));
    } catch (error) {
        window.scoutSetLocalStatus?.();
        throw error;
    }
    return window.queueScoutLocalSave?.('preferences', preferences, previous);
};

window.parseScoutCsvLine = function parseScoutCsvLine(line, separator) {
    const fields = [];
    let field = '';
    let insideQuotes = false;
    for (let index = 0; index < line.length; index += 1) {
        const character = line[index];
        if (character === '"') {
            if (insideQuotes && line[index + 1] === '"') { field += '"'; index += 1; }
            else insideQuotes = !insideQuotes;
        } else if (character === separator && !insideQuotes) {
            fields.push(field.trim());
            field = '';
        } else field += character;
    }
    fields.push(field.trim());
    return fields;
};

window.normalizeScoutHeader = function normalizeScoutHeader(value) {
    return String(value).replace(/^\uFEFF/, '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
};

window.readScoutPlayersFromCsv = function readScoutPlayersFromCsv(text) {
    const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
    if (!lines.length) throw new Error('CSV_INVALID_HEADERS');

    const separator = lines[0].includes(';') ? ';' : ',';
    const rows = lines.map(line => window.parseScoutCsvLine(line, separator));
    const headers = rows[0].map(window.normalizeScoutHeader);
    if (headers[0] !== 'time' || headers[1] !== 'jogador' || headers[2] !== 'camiseta') throw new Error('CSV_INVALID_HEADERS');

    const players = [];
    rows.slice(1).forEach((row, rowIndex) => {
        const lineNumber = rowIndex + 2;
        if (row.every(value => !String(value || '').trim())) return;
        const team = String(row[0] ?? '').trim();
        const player = String(row[1] ?? '').trim();
        const shirt = String(row[2] ?? '').trim();
        if (!player) throw new Error(`CSV_MISSING_PLAYER:${lineNumber}`);
        if (!team) throw new Error(`CSV_MISSING_TEAM:${lineNumber}`);
        if (!/^\d+$/.test(shirt)) throw new Error(`CSV_MISSING_SHIRT:${lineNumber}`);

        players.push({ time: team, jogador: player, camiseta: shirt, numero: shirt });
    });

    console.table(players);

    const teams = {};
    players.forEach(player => {
        if (!teams[player.time]) teams[player.time] = [];
        teams[player.time].push({ jogador: player.jogador, camiseta: player.camiseta });
    });

    const groupedTeams = Object.entries(teams).map(([nome, jogadores], index) => ({ id: index + 1, nome, jogadores }));
    players.teamGroups = groupedTeams;
    return players;
};

window.readScoutTeams = function readScoutTeams() {
    try {
        const teams = JSON.parse(window.scoutStorage.getItem(window.SCOUT_TEAMS_KEY) || '[]');
        return Array.isArray(teams) ? teams : [];
    } catch {
        return [];
    }
};

window.saveScoutTeams = function saveScoutTeams(teams) {
    const previous = window.readScoutTeams();
    try {
        window.scoutStorage.setItem(window.SCOUT_TEAMS_KEY, JSON.stringify(teams));
    } catch (error) {
        window.scoutSetLocalStatus?.();
        throw error;
    }
    return window.queueScoutLocalSave?.('teams', teams, previous);
};

window.capitalizeScoutName = function capitalizeScoutName(value) {
    return String(value ?? '').trim().replace(/(^|[ .’'-])(\p{L})/gu, (_, separator, letter) =>
        `${separator}${letter.toLocaleUpperCase('pt-BR')}`);
};

window.isValidScoutPlayerName = function isValidScoutPlayerName(value) {
    return /^[\p{L}\p{M}]+(?:[ .’'-][\p{L}\p{M}]+)*$/u.test(String(value ?? '').trim());
};

window.readScoutPlayerPhoto = function readScoutPlayerPhoto(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener('load', () => {
            const image = new Image();
            image.addEventListener('load', () => {
                const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext('2d');
                if (!context) {
                    reject(new Error('PLAYER_PHOTO_CANVAS_UNAVAILABLE'));
                    return;
                }
                context.fillStyle = '#fff';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.82));
            });
            image.addEventListener('error', () => reject(new Error('PLAYER_PHOTO_DECODE_FAILED')));
            image.src = String(reader.result || '');
        });
        reader.addEventListener('error', () => reject(new Error('PLAYER_PHOTO_READ_FAILED')));
        reader.readAsDataURL(file);
    });
};

window.scoutSurfaceLabel = function scoutSurfaceLabel(surface) {
    const value = String(surface ?? '');
    if (value.toLocaleLowerCase('pt-BR') === 'assoalho') return 'Quadra';
    return value ? value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1) : '';
};

window.renameScoutPlayerActions = function renameScoutPlayerActions(team, player, previousName, nextName) {
    if (!team || !player || previousName === nextName) return;
    const key = 'scoutData';
    const raw = window.scoutStorage.getItem(key);
    if (!raw) return;
    const stored = JSON.parse(raw);
    const groups = Array.isArray(stored) ? [stored] : Object.values(stored || {});
    let changed = false;

    groups.forEach(actions => {
        if (!Array.isArray(actions)) return;
        actions.forEach(action => {
            if (!action || action.lado === 'adversario' || action.jogador !== previousName) return;
            if (action.timeId ? action.timeId !== team.id : action.time && action.time !== team.nome) return;
            if (action.numero && String(action.numero) !== String(player.camiseta)) return;
            if (action.esporte && action.esporte !== team.esporte) return;
            action.jogador = nextName;
            changed = true;
        });
    });

    if (changed) {
        const previous = JSON.parse(raw);
        window.scoutStorage.setItem(key, JSON.stringify(stored));
        window.queueScoutLocalSave?.('actions', stored, previous);
    }
};

window.createScoutId = function createScoutId(prefix = 'id') {
    return window.crypto?.randomUUID?.()
        || `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

window.getScoutTeam = function getScoutTeam(id) {
    return window.readScoutTeams().find(team => team.id === id) || null;
};

window.renderScoutTeamIdentity = function renderScoutTeamIdentity(team, size = 'medium') {
    if (!team) return '';
    const sport = String(team.esporte || '');
    const surface = String(team.superficie || '');
    const sportLabel = sport ? sport.charAt(0).toUpperCase() + sport.slice(1) : '';
    const surfaceLabel = window.scoutSurfaceLabel(surface);
    const photo = team.foto || window.createGenericTeamImage?.(sport) || '';
    const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[character]));
    return `<div class="team-identity-component team-identity-${escape(size)}">
        <img class="team-avatar" src="${escape(photo)}" alt="Escudo do time ${escape(team.nome)}">
        <div class="team-identity-copy">
            <strong>${escape(team.nome)}</strong>
            <span>${escape(sportLabel)}${surfaceLabel ? ` | ${escape(surfaceLabel)}` : ''}</span>
        </div>
    </div>`;
};

window.SCOUT_FORMATION_CONFIG = {
    futebol: {
        assoalho: {
            jogadores: 5,
            posicoes: [
                { nome: 'Goleiro', abreviacao: 'GK', x: 50, y: 88 },
                { nome: 'Fixo', abreviacao: 'FIXO', x: 50, y: 61 },
                { nome: 'Ala Esquerdo', abreviacao: 'AE', x: 25, y: 42 },
                { nome: 'Ala Direito', abreviacao: 'AD', x: 75, y: 42 },
                { nome: 'Pivô', abreviacao: 'PIVÔ', x: 50, y: 16 }
            ]
        },
        areia: {
            jogadores: 5,
            posicoes: [
                { nome: 'Goleiro', abreviacao: 'GK', x: 50, y: 87 },
                { nome: 'Defensor', abreviacao: 'DEF', x: 50, y: 60 },
                { nome: 'Ala Esquerdo', abreviacao: 'AE', x: 19, y: 51 },
                { nome: 'Ala Direito', abreviacao: 'AD', x: 81, y: 51 },
                { nome: 'Atacante', abreviacao: 'ATA', x: 50, y: 18 }
            ]
        },
        grama: {
            jogadores: 11,
            posicoes: [
                { nome: 'Goleiro', abreviacao: 'GK', x: 50, y: 88 },
                { nome: 'Lateral Esquerdo', abreviacao: 'LE', x: 16, y: 72 },
                { nome: 'Zagueiro Esquerdo', abreviacao: 'ZAG', x: 38, y: 73 },
                { nome: 'Zagueiro Direito', abreviacao: 'ZAG', x: 62, y: 73 },
                { nome: 'Lateral Direito', abreviacao: 'LD', x: 84, y: 72 },
                { nome: 'Volante', abreviacao: 'VOL', x: 50, y: 57 },
                { nome: 'Meia Esquerdo', abreviacao: 'ME', x: 28, y: 48 },
                { nome: 'Meia Direito', abreviacao: 'MD', x: 72, y: 48 },
                { nome: 'Ponta Esquerda', abreviacao: 'PE', x: 18, y: 33 },
                { nome: 'Ponta Direita', abreviacao: 'PD', x: 82, y: 33 },
                { nome: 'Atacante', abreviacao: 'ATA', x: 50, y: 22 }
            ]
        }
    },
    handebol: {
        assoalho: {
            jogadores: 7,
            posicoes: [
                { nome: 'Goleiro', abreviacao: 'GK', x: 50, y: 89 },
                { nome: 'Ala Esquerda', abreviacao: 'AE', x: 10, y: 68 },
                { nome: 'Armador Esquerdo', abreviacao: 'AE', x: 27, y: 52 },
                { nome: 'Armador Central', abreviacao: 'AC', x: 50, y: 43 },
                { nome: 'Armador Direito', abreviacao: 'AD', x: 73, y: 52 },
                { nome: 'Ala Direita', abreviacao: 'AD', x: 90, y: 68 },
                { nome: 'Pivô', abreviacao: 'PIVÔ', x: 50, y: 16 }
            ]
        }
    },
    basquete: {
        assoalho: {
            jogadores: 5,
            posicoes: [
                { nome: 'Armador', abreviacao: 'ARM', x: 50, y: 26 },
                { nome: 'Ala Armador', abreviacao: 'AA', x: 20, y: 39 },
                { nome: 'Ala', abreviacao: 'ALA', x: 80, y: 39 },
                { nome: 'Ala Pivô', abreviacao: 'AP', x: 30, y: 60 },
                { nome: 'Pivô', abreviacao: 'PIVÔ', x: 70, y: 60 }
            ]
        }
    }
};

window.getScoutFormationConfig = function getScoutFormationConfig(sport, surface) {
    return window.SCOUT_FORMATION_CONFIG[sport]?.[surface] || null;
};

window.getScoutPositionBounds = function getScoutPositionBounds(sport, surface, referenceY = 50) {
    const bounds = { minX: 2, maxX: 98, minY: 4, maxY: 96 };
    if (String(sport).toLowerCase() === 'futebol' && String(surface).toLowerCase() === 'areia') {
        return { ...bounds, minY: 4, maxY: 96 };
    }
    return bounds;
};

window.clampScoutPosition = function clampScoutPosition(sport, surface, x, y, referenceY = y) {
    const bounds = window.getScoutPositionBounds(sport, surface, referenceY);
    return {
        x: Math.max(bounds.minX, Math.min(bounds.maxX, Number(x))),
        y: Math.max(bounds.minY, Math.min(bounds.maxY, Number(y)))
    };
};

window.createGenericTeamImage = function createGenericTeamImage(sport) {
    const labels = {
        futebol: 'FUTEBOL',
        basquete: 'BASQUETE',
        handebol: 'HANDEBOL'
    };
    const label = labels[sport] || 'SCOUT';
    const colors = {
        futebol: ['#177b74', '#e65c2f'],
        basquete: ['#a83b21', '#e65c2f'],
        handebol: ['#17232d', '#177b74']
    };
    const [primary, secondary] = colors[sport] || ['#17232d', '#e65c2f'];
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
            <defs>
                <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
                    <stop stop-color="${primary}"/>
                    <stop offset="1" stop-color="${secondary}"/>
                </linearGradient>
            </defs>
            <rect width="640" height="360" fill="url(#bg)"/>
            <circle cx="320" cy="170" r="92" fill="#f5f7f4" opacity=".96"/>
            <path d="M320 78v184M228 170h184M255 105c42 35 88 35 130 0M255 235c42-35 88-35 130 0" fill="none" stroke="${primary}" stroke-width="12" opacity=".9"/>
            <path d="M320 78c-22 31-22 62 0 92M320 170c22 31 22 62 0 92" fill="none" stroke="${secondary}" stroke-width="12"/>
            <text x="320" y="325" fill="#fff" font-family="Montserrat,sans-serif" font-size="30" font-weight="700" text-anchor="middle" letter-spacing="4">${label}</text>
        </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

window.teamPlayersForScout = function teamPlayersForScout(team) {
    return (team?.jogadores || []).map(player => ({
        id: player.id,
        jogador: player.nome,
        nome: player.nome,
        foto: player.foto || '',
        numero: String(player.camiseta),
        camiseta: String(player.camiseta),
        time: team.nome,
        timeId: team.id
    }));
};

window.setScoutTeamContext = function setScoutTeamContext(team, matchId = '') {
    if (!team) throw new Error('Não é possível selecionar um time inexistente.');
    const players = window.teamPlayersForScout(team);
    const context = {
        ...window.readScoutSession(),
        esporte: team.esporte,
        superficie: team.superficie,
        modalidade: window.getScoutCourtConfig?.(team.esporte, team.superficie)?.modalidade || '',
        timeSelecionado: team.id,
        partidaSelecionada: matchId,
        jogadores: players,
        times: [team.nome],
        timeA: players,
        timeB: []
    };
    window.saveScoutSession(context);
    return context;
};

window.readScoutActions = function readScoutActions() {
    try {
        const stored = JSON.parse(window.scoutStorage.getItem('scoutData') || '{}');
        if (Array.isArray(stored)) return stored.filter(action => action && typeof action === 'object');
        if (!stored || typeof stored !== 'object') return [];
        return Object.values(stored).flatMap(actions => Array.isArray(actions) ? actions : [])
            .filter(action => action && typeof action === 'object');
    } catch {
        return [];
    }
};

window.scoutActionPoints = function scoutActionPoints(action, sport) {
    const details = action?.detalhes || {};
    const type = String(action?.tipo || '');
    if (sport === 'basquete') {
        if (type === 'Cesta de 2 pontos') return 2;
        if (type === 'Cesta de 3 pontos') return 3;
        if (type === 'Lance livre' && details.resultado === 'Convertido') return 1;
        if (type === 'Arremesso' && details.resultado === 'Convertido') {
            if (details.tipoArremesso === '2 pontos') return 2;
            if (details.tipoArremesso === '3 pontos') return 3;
            if (details.tipoArremesso === 'Lance livre') return 1;
        }
        return 0;
    }
    if (type === 'Gol') return 1;
    if ((sport === 'futebol' && type === 'Finalização')
        || (sport === 'handebol' && type === 'Arremesso')) {
        return details.resultado === 'Gol' ? 1 : 0;
    }
    return 0;
};

window.getScoutMatchScore = function getScoutMatchScore(team, matchId) {
    const score = { team: 0, opponent: 0 };
    window.readScoutActions().forEach(action => {
        if (action.partidaId !== matchId) return;
        if (action.timeId && action.timeId !== team.id) return;
        if (!action.timeId && action.time && action.time !== team.nome) return;
        const points = window.scoutActionPoints(action, team.esporte);
        if (action.lado === 'adversario') score.opponent += points;
        else score.team += points;
    });
    return score;
};

window.getScoutPlayerStatistics = function getScoutPlayerStatistics(team, player, actions = window.readScoutActions()) {
    const stats = {
        matches: new Set(),
        actions: 0,
        goals: 0,
        points: 0,
        assists: 0,
        rebounds: 0,
        steals: 0,
        blocks: 0,
        turnovers: 0,
        passes: 0,
        completedPasses: 0,
        cards: 0,
        shots: 0,
        convertedShots: 0,
        saves: 0
    };
    actions.forEach(action => {
        if (action.lado === 'adversario' || action.jogador !== player.nome) return;
        if (action.numero && String(action.numero) !== String(player.camiseta)) return;
        if (action.timeId && action.timeId !== team.id) return;
        if (!action.timeId && action.time && action.time !== team.nome) return;
        stats.actions += 1;
        if (action.partidaId) stats.matches.add(action.partidaId);
        const points = window.scoutActionPoints(action, team.esporte);
        stats.points += points;
        if (points && team.esporte !== 'basquete') stats.goals += points;
        if (action.tipo === 'Assistência') stats.assists += 1;
        if (/^Rebote/.test(action.tipo || '')) stats.rebounds += 1;
        if (action.tipo === 'Roubo de bola') stats.steals += 1;
        if (['Toco', 'Bloqueio', 'Bloqueio de arremesso'].includes(action.tipo)) stats.blocks += 1;
        if (action.tipo === 'Turnover') stats.turnovers += 1;
        if (['Passe', 'Passe progressivo', 'Cruzamento', 'Lançamento'].includes(action.tipo)) {
            stats.passes += 1;
            if (action.detalhes?.resultado === 'Completo') stats.completedPasses += 1;
        }
        if (String(action.tipo || '').startsWith('Cartão')) stats.cards += 1;
        if ((team.esporte === 'basquete' && action.tipo === 'Arremesso')
            || (team.esporte === 'futebol' && action.tipo === 'Finalização')
            || (team.esporte === 'handebol' && action.tipo === 'Arremesso')) {
            stats.shots += 1;
            if (points) stats.convertedShots += 1;
        }
        if (action.tipo === 'Defesa' || action.tipo === 'Defesa do goleiro'
            || action.detalhes?.resultado === 'Defesa do goleiro') stats.saves += 1;
    });
    stats.matches = stats.matches.size;
    return stats;
};

window.genericPlayerAvatar = function genericPlayerAvatar() {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="#e8eef5"/><circle cx="60" cy="43" r="22" fill="#94a3b8"/><path d="M20 112c3-25 18-39 40-39s37 14 40 39" fill="#94a3b8"/></svg>';
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};
