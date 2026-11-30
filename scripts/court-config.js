window.SCOUT_COURT_CONFIG = {
    basquete: {
        assoalho: { modalidade: 'Basquete', surfaceImage: '../imagens/assoalho.jpg', courtImage: '../imagens/basquete.png', label: 'Quadra de basquete' }
    },
    futebol: {
        assoalho: { modalidade: 'Futsal', surfaceImage: '../imagens/assoalho.jpg', courtImage: '../imagens/futebol.png', label: 'Quadra de futsal' },
        areia: { modalidade: 'Futebol de Areia', surfaceImage: '../imagens/areia.jpg', courtImage: '../imagens/futebol.png', label: 'Campo de futebol de areia' },
        grama: { modalidade: 'Futebol de Campo', surfaceImage: '../imagens/grama.jpg', courtImage: '../imagens/futebol.png', label: 'Campo de futebol' }
    },
    handebol: {
        assoalho: { modalidade: 'Handebol', surfaceImage: '../imagens/assoalho.jpg', courtImage: '../imagens/handball.png', label: 'Quadra de handebol' }
    }
};

window.getScoutCourtConfig = function getScoutCourtConfig(sport, surface) {
    return window.SCOUT_COURT_CONFIG[sport]?.[surface] || null;
};
