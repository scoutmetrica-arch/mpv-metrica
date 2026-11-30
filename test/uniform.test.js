const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const uniformSource = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'uniform.js'), 'utf8');

function renderUniform(model, size, stripeColor = '#ef4444') {
    const window = {};
    vm.runInNewContext(uniformSource, { window });
    const team = {
        id: 'uniform-test',
        uniforme: {
            timeId: 'uniform-test',
            modelo: model,
            cores: { principal: '#155eef', faixa: stripeColor }
        }
    };
    return window.renderScoutUniform(team, size);
}

function readStripeRects(markup) {
    const group = markup.match(/<g clip-path="url\(#uniform-shirt-clip-\d+\)">([\s\S]*?)<\/g>/);
    assert.ok(group, 'stripe pattern must be clipped to the shirt silhouette');

    return [...group[1].matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="([^"]+)"\/>/g)]
        .map(([, x, y, width, height, fill]) => ({
            x: Number(x),
            y: Number(y),
            width: Number(width),
            height: Number(height),
            fill
        }));
}

test('center horizontal band uses a torso mask inside the shirt outline', () => {
    const markup = renderUniform('center-horizontal', 'small');
    const stripes = readStripeRects(markup);

    assert.match(markup, /<clipPath id="uniform-shirt-clip-\d+"><path d="M33 18 18 26 7 51 25 59 32 45 32 101 88 101 88 45 95 59 113 51 102 26 87 18Q60 32 33 18Z"\/><\/clipPath>/);
    assert.match(markup, /<clipPath id="uniform-shirt-clip-\d+-body"><path d="M33 18Q60 32 87 18L88 45V101H32V45Z"\/><\/clipPath>/);
    assert.equal(stripes.length, 1);
    assert.deepEqual(stripes[0], { x: 0, y: 53, width: 120, height: 17, fill: '#ef4444' });
});

test('vertical stripes extend across the shirt height and remain clipped to its outline', () => {
    const stripes = readStripeRects(renderUniform('vertical-stripes', 'small'));

    assert.ok(stripes.length > 0);
    assert.equal(stripes[0].x, 0);
    assert.ok(stripes.every(stripe => stripe.y === 0 && stripe.height === 120));
    assert.ok(Math.abs(stripes[0].width * stripes.length * 2 - 120) < 0.001);
    assert.ok(stripes.every(stripe => stripe.fill === '#ef4444'));
});

test('horizontal stripes extend across the shirt width and remain clipped to its outline', () => {
    const stripes = readStripeRects(renderUniform('horizontal-stripes', 'large'));

    assert.ok(stripes.length > 0);
    assert.equal(stripes[0].y, 0);
    assert.ok(stripes.every(stripe => stripe.x === 0 && stripe.width === 120));
    assert.ok(Math.abs(stripes[0].height * stripes.length * 2 - 120) < 0.001);
});

test('stripe geometry scales with the SVG and responds to color changes', () => {
    const small = readStripeRects(renderUniform('vertical-stripes', 'small', '#22c55e'));
    const large = readStripeRects(renderUniform('vertical-stripes', 'large', '#06b6d4'));

    assert.deepEqual(small.map(({ x, y, width, height }) => ({ x, y, width, height })),
        large.map(({ x, y, width, height }) => ({ x, y, width, height })));
    assert.ok(small.every(stripe => stripe.fill === '#22c55e'));
    assert.ok(large.every(stripe => stripe.fill === '#06b6d4'));
});
