(() => {
    const MODELS = [
        { id: 'plain', label: 'Lisa' },
        { id: 'vertical-stripes', label: 'Listras verticais', color: 'stripe' },
        { id: 'horizontal-stripes', label: 'Listras horizontais', color: 'stripe' },
        { id: 'diagonal-stripes', label: 'Listras diagonais', color: 'stripe' },
        { id: 'center-vertical', label: 'Faixa central vertical', color: 'stripe' },
        { id: 'center-horizontal', label: 'Faixa central horizontal', color: 'stripe' },
        { id: 'split-vertical', label: 'Dividida na vertical', color: 'secondary' },
        { id: 'split-horizontal', label: 'Dividida na horizontal', color: 'secondary' },
        { id: 'different-sleeves', label: 'Mangas diferentes', color: 'sleeves' },
        { id: 'side-details', label: 'Detalhes laterais', color: 'detail' }
    ];
    const DEFAULTS = Object.freeze({
        modelo: 'plain',
        cores: Object.freeze({
            principal: '#155eef',
            secundaria: '#ffffff',
            faixa: '#ffffff',
            mangas: '#f97316',
            detalhes: '#facc15'
        })
    });
    const PALETTE = [
        '#111827', '#334155', '#64748b', '#ffffff',
        '#155eef', '#06b6d4', '#22c55e', '#facc15',
        '#f97316', '#ef4444', '#ec4899', '#7c3aed'
    ];
    const COLOR_CONTROLS = {
        principal: { label: 'Cor principal do corpo', palette: true },
        secundaria: { label: 'Cor secundária', palette: true },
        faixa: { label: 'Cor das listras/faixas', palette: true },
        mangas: { label: 'Cor das mangas', palette: true },
        detalhes: { label: 'Cor dos detalhes', palette: true }
    };
    const SHIRT_PATH = 'M33 18 18 26 7 51 25 59 32 45 32 101 88 101 88 45 95 59 113 51 102 26 87 18Q60 32 33 18Z';
    const SHIRT_BODY_PATH = 'M33 18Q60 32 87 18L88 45V101H32V45Z';
    const SHIRT_BOUNDS = { left: 7, top: 18, right: 113, bottom: 101 };
    const SHIRT_VIEWBOX = { width: 120, height: 120 };
    let nextClipId = 0;

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[character]));
    }

    function safeColor(value, fallback) {
        return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
    }

    function stripeRects(axis, color) {
        const vertical = axis === 'x';
        const extent = vertical ? SHIRT_VIEWBOX.width : SHIRT_VIEWBOX.height;
        const shapeExtent = vertical
            ? SHIRT_BOUNDS.right - SHIRT_BOUNDS.left
            : SHIRT_BOUNDS.bottom - SHIRT_BOUNDS.top;
        const count = Math.max(1, Math.ceil(shapeExtent / (extent / 10)));
        const step = extent / count;
        const stripeSize = step / 2;

        return Array.from({ length: count }, (_, index) => {
            const position = index * step;
            return vertical
                ? `<rect x="${position}" y="0" width="${stripeSize}" height="${SHIRT_VIEWBOX.height}" fill="${color}"/>`
                : `<rect x="0" y="${position}" width="${SHIRT_VIEWBOX.width}" height="${stripeSize}" fill="${color}"/>`;
        }).join('');
    }

    function normalizeUniform(uniform, teamId) {
        const model = MODELS.some(option => option.id === uniform?.modelo) ? uniform.modelo : DEFAULTS.modelo;
        const colors = uniform?.cores || {};
        return {
            timeId: String(teamId ?? uniform?.timeId ?? ''),
            modelo: model,
            cores: {
                principal: safeColor(colors.principal, DEFAULTS.cores.principal),
                secundaria: safeColor(colors.secundaria, DEFAULTS.cores.secundaria),
                faixa: safeColor(colors.faixa, DEFAULTS.cores.faixa),
                mangas: safeColor(colors.mangas, DEFAULTS.cores.mangas),
                detalhes: safeColor(colors.detalhes, DEFAULTS.cores.detalhes)
            }
        };
    }

    function uniformForTeam(team) {
        const uniform = team?.uniforme;
        if (!team || !uniform || String(uniform.timeId) !== String(team.id)) {
            return normalizeUniform(null, team?.id);
        }
        return normalizeUniform(uniform, team.id);
    }

    window.getDefaultScoutUniform = function getDefaultScoutUniform(teamId = '') {
        return normalizeUniform(null, teamId);
    };
    window.getScoutUniformForTeam = uniformForTeam;

    function shirtMarkup(uniform, label, decorative = false) {
        const value = normalizeUniform(uniform, uniform?.timeId);
        const { principal, secundaria, faixa, mangas, detalhes } = value.cores;
        const clipId = `uniform-shirt-clip-${nextClipId++}`;
        const bodyClipId = `${clipId}-body`;
        let pattern = '';

        switch (value.modelo) {
            case 'vertical-stripes':
                pattern = stripeRects('x', faixa);
                break;
            case 'horizontal-stripes':
                pattern = stripeRects('y', faixa);
                break;
            case 'diagonal-stripes':
                pattern = Array.from({ length: 12 }, (_, index) => {
                    const stripe = index - 2;
                    return `<rect x="${8 + stripe * 18}" y="5" width="8" height="112" transform="rotate(35 ${12 + stripe * 18} 60)" fill="${faixa}"/>`;
                }).join('');
                break;
            case 'center-vertical':
                pattern = `<rect x="52" y="25" width="16" height="78" fill="${faixa}"/>`;
                break;
            case 'center-horizontal':
                pattern = `<rect x="0" y="53" width="120" height="17" fill="${faixa}"/>`;
                break;
            case 'split-vertical':
                pattern = `<path d="M60 0H120V120H60Z" fill="${secundaria}"/>`;
                break;
            case 'split-horizontal':
                pattern = `<path d="M0 62H120V120H0Z" fill="${secundaria}"/>`;
                break;
            case 'different-sleeves':
                pattern = `<path d="M33 18 18 26 7 51 25 59 32 45Z M87 18 102 26 113 51 95 59 88 45Z" fill="${mangas}"/>`;
                break;
            case 'side-details':
                pattern = `<path d="M36 47H43V100H36Z M77 47H84V100H77Z" fill="${detalhes}"/>`;
                break;
            default:
                break;
        }

        const accessibleLabel = decorative ? 'aria-hidden="true"' : `role="img" aria-label="${escapeHtml(label || 'Camiseta lisa')}"`;
        return `<svg class="team-uniform-svg" viewBox="0 0 120 120" ${accessibleLabel}>
            <defs>
                <clipPath id="${clipId}"><path d="${SHIRT_PATH}"/></clipPath>
                ${value.modelo === 'center-horizontal' ? `<clipPath id="${bodyClipId}"><path d="${SHIRT_BODY_PATH}"/></clipPath>` : ''}
            </defs>
            <path d="${SHIRT_PATH}" fill="${principal}"/>
            <g clip-path="url(#${clipId})">${value.modelo === 'center-horizontal' ? `<g clip-path="url(#${bodyClipId})">${pattern}</g>` : pattern}</g>
            <path d="${SHIRT_PATH}" fill="none" stroke="rgba(255,255,255,.82)" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M46 23Q60 35 74 23" fill="none" stroke="rgba(255,255,255,.82)" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
    }

    window.renderScoutUniform = function renderScoutUniform(team, size = 'small') {
        const uniform = uniformForTeam(team);
        const model = MODELS.find(option => option.id === uniform.modelo) || MODELS[0];
        return `<div class="team-uniform team-uniform-${escapeHtml(size)}" title="Uniforme: ${escapeHtml(model.label)}">
            ${shirtMarkup(uniform, `Camiseta ${model.label}`)}
            ${size === 'card' ? `<span>${escapeHtml(model.label)}</span>` : ''}
        </div>`;
    };

    window.mountScoutUniformEditor = function mountScoutUniformEditor(options = {}) {
        const root = options.root;
        if (!root) throw new Error('A área de personalização do uniforme não foi encontrada.');

        const teamId = options.teamId || '';
        let value = normalizeUniform(options.initialUniform, teamId);
        const modelGrid = root.querySelector('[data-uniform-models]');
        const colorControls = root.querySelector('[data-uniform-colors]');
        const preview = root.querySelector('[data-uniform-preview]');
        const modelName = root.querySelector('[data-uniform-model-name]');

        function renderModelGrid() {
            modelGrid.innerHTML = MODELS.map(model => `
                <button class="uniform-model-option${value.modelo === model.id ? ' is-selected' : ''}"
                    type="button" data-uniform-model="${model.id}" aria-pressed="${value.modelo === model.id}">
                    ${shirtMarkup({ ...value, modelo: model.id }, model.label, true)}
                    <span>${model.label}</span>
                </button>`).join('');
        }

        function renderColorControls() {
            const model = MODELS.find(option => option.id === value.modelo) || MODELS[0];
            const colorKeys = ['principal'];
            if (model.color === 'stripe') colorKeys.push('faixa');
            if (model.color === 'secondary') colorKeys.push('secundaria');
            if (model.color === 'sleeves') colorKeys.push('mangas');
            if (model.color === 'detail') colorKeys.push('detalhes');

            colorControls.innerHTML = colorKeys.map(key => {
                const color = COLOR_CONTROLS[key];
                return `<label class="uniform-color-control">
                    <span>${color.label}</span>
                    <span class="uniform-color-input-row">
                        <input type="color" data-uniform-color="${key}" value="${value.cores[key]}" aria-label="${color.label}">
                        <span class="uniform-palette" aria-label="Paleta de ${color.label}">
                            ${PALETTE.map(swatches => `<button type="button" class="uniform-swatch${value.cores[key] === swatches ? ' is-selected' : ''}"
                                data-uniform-swatch="${swatches}" data-color-key="${key}"
                                style="--swatch-color:${swatches}" aria-label="${color.label}: ${swatches}"
                                aria-pressed="${value.cores[key] === swatches}"></button>`).join('')}
                        </span>
                    </span>
                </label>`;
            }).join('');
        }

        function updatePreview() {
            const model = MODELS.find(option => option.id === value.modelo) || MODELS[0];
            preview.innerHTML = shirtMarkup(value, `Prévia do uniforme: ${model.label}`);
            modelName.textContent = model.label;
        }

        function updateModelThumbnails() {
            modelGrid.querySelectorAll('[data-uniform-model]').forEach(button => {
                const model = MODELS.find(option => option.id === button.dataset.uniformModel);
                button.classList.toggle('is-selected', value.modelo === model.id);
                button.setAttribute('aria-pressed', String(value.modelo === model.id));
                button.querySelector('.team-uniform-svg').outerHTML = shirtMarkup({ ...value, modelo: model.id }, model.label, true);
            });
        }

        modelGrid.addEventListener('click', event => {
            const button = event.target.closest('[data-uniform-model]');
            if (!button) return;
            value.modelo = button.dataset.uniformModel;
            renderModelGrid();
            renderColorControls();
            updatePreview();
        });

        colorControls.addEventListener('input', event => {
            const input = event.target.closest('[data-uniform-color]');
            if (!input) return;
            value.cores[input.dataset.uniformColor] = safeColor(input.value, DEFAULTS.cores[input.dataset.uniformColor]);
            colorControls.querySelectorAll('[data-uniform-swatch]').forEach(button => {
                const selected = button.dataset.colorKey === input.dataset.uniformColor
                    && button.dataset.uniformSwatch === value.cores[input.dataset.uniformColor];
                button.classList.toggle('is-selected', selected);
                button.setAttribute('aria-pressed', String(selected));
            });
            updateModelThumbnails();
            updatePreview();
        });

        colorControls.addEventListener('click', event => {
            const button = event.target.closest('[data-uniform-swatch]');
            if (!button) return;
            const key = button.dataset.colorKey;
            value.cores[key] = button.dataset.uniformSwatch;
            const input = colorControls.querySelector(`[data-uniform-color="${key}"]`);
            input.value = value.cores[key];
            colorControls.querySelectorAll(`[data-color-key="${key}"]`).forEach(swatch => {
                const selected = swatch.dataset.uniformSwatch === value.cores[key];
                swatch.classList.toggle('is-selected', selected);
                swatch.setAttribute('aria-pressed', String(selected));
            });
            updateModelThumbnails();
            updatePreview();
        });

        renderModelGrid();
        renderColorControls();
        updatePreview();

        return {
            getValue() {
                return normalizeUniform(value, teamId);
            },
            restore(uniform) {
                value = normalizeUniform(uniform, teamId);
                renderModelGrid();
                renderColorControls();
                updatePreview();
            }
        };
    };
})();
