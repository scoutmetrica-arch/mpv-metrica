const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const sessionSource = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'session.js'), 'utf8');

function loadSessionWindow() {
    const window = {
        scoutStorage: {
            getItem: () => null,
            setItem: () => {}
        },
        onScoutReady: () => {}
    };
    vm.runInNewContext(sessionSource, { window });
    return window;
}

test('beach football players stay inside the visible half-court', () => {
    const window = loadSessionWindow();

    const upper = window.clampScoutPosition('futebol', 'areia', 80, 20, 24);
    const lower = window.clampScoutPosition('futebol', 'areia', 80, 80, 65);
    const crossedCentralLine = window.clampScoutPosition('futebol', 'areia', 50, 98, 65);
    const crossedTopEdge = window.clampScoutPosition('futebol', 'areia', 50, 1, 24);

    assert.equal(upper.y, 20);
    assert.equal(lower.y, 80);
    assert.equal(crossedCentralLine.y, 96);
    assert.equal(crossedTopEdge.y, 4);
});

test('futsal retains unrestricted position bounds', () => {
    const window = loadSessionWindow();
    const clamped = window.clampScoutPosition('futebol', 'assoalho', 10, 20, 88);

    assert.equal(clamped.x, 10);
    assert.equal(clamped.y, 20);
});

test('beach football formation is spread across the half-court', () => {
    const window = loadSessionWindow();
    const positions = window.getScoutFormationConfig('futebol', 'areia').posicoes;
    const byName = Object.fromEntries(positions.map(position => [position.nome, position]));
    const goalkeeper = byName.Goleiro;
    const defender = byName.Defensor;
    const leftWing = byName['Ala Esquerdo'];
    const rightWing = byName['Ala Direito'];
    const attacker = byName.Atacante;

    assert.ok(attacker.y < leftWing.y);
    assert.ok(attacker.y < rightWing.y);
    assert.ok(leftWing.x < 30);
    assert.ok(rightWing.x > 70);
    assert.equal(defender.x, 50);
    assert.ok(defender.y >= leftWing.y + 5);
    assert.ok(goalkeeper.y - defender.y >= 25);
    assert.equal(goalkeeper.x, 50);
    assert.ok(goalkeeper.y >= 80 && goalkeeper.y <= 94);
    assert.ok(positions.every(({ x, y }) => x >= 6 && x <= 94 && y >= 4 && y <= 96));
});

test('elenco marker markup and CSS do not render player face avatars', () => {
    const rosterScript = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'jogadores.js'), 'utf8');
    const rosterCss = fs.readFileSync(path.join(__dirname, '..', 'estilos', 'meus-times.css'), 'utf8');

    assert.doesNotMatch(rosterScript, /player-marker-avatar/);
    assert.doesNotMatch(rosterCss, /\.player-marker-avatar\b/);
});
