import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {createAsteroid} from './asteroids.js';
import {
    ATMOSPHERE_REACH,
    asteroidRelief,
    exposureFor,
    parseColor,
    planetSurface,
    renderPlanet,
    renderRings,
    renderStar,
    ringDensity,
    shadeAsteroid,
} from './surfaces.js';

/** @param {number} size */
function pixels(size) {
    return {width: size, height: size, data: new Uint8ClampedArray(size * size * 4)};
}

/**
 * The average brightness and coverage of a patch of pixels around (x, y).
 * @param {{width: number, data: Uint8ClampedArray}} p
 * @param {number} x
 * @param {number} y
 */
function sample(p, x, y) {
    let light = 0;
    let alpha = 0;
    for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
            const o = ((Math.round(y) + dy) * p.width + Math.round(x) + dx) * 4;
            light += p.data[o] + p.data[o + 1] + p.data[o + 2];
            alpha += p.data[o + 3];
        }
    }
    return {light: light / 25, alpha: alpha / 25};
}

/**
 * A Sun-like star's light from angle at a brightness.
 * @param {number} angle
 * @param {number} intensity
 */
function sun(angle, intensity) {
    return {angle, intensity, kelvin: 5772};
}

/** @param {string} name */
function body(name) {
    const b = testGame().bodies.find((x) => x.name === name);
    assert.ok(b);
    return b;
}

test('parseColor', async (t) => {
    const cases = [
        ['hex', '#d97706', [217, 119, 6]],
        ['upper case hex', '#FFAA00', [255, 170, 0]],
        ['rgba', 'rgba(217, 119, 6, 0.4)', [217, 119, 6]],
        ['rgb without spaces', 'rgb(1,2,3)', [1, 2, 3]],
        ['short hex', '#fff', null],
        ['a name', 'red', null],
        ['empty', '', null],
    ];
    for (const [name, text, want] of cases) {
        await t.test(name, () => {
            if (want === null) {
                assert.throws(() => parseColor(text), /invalid colour/);
            } else {
                assert.deepEqual(parseColor(text), want);
            }
        });
    }
});

test('exposureFor follows the square root of the light, within limits', async (t) => {
    const cases = [
        ['home', 1, 1],
        ['a quarter', 0.25, 0.5],
        ['in the dark', 0, 0.12],
        ['next to the star', 100, 1.3],
    ];
    for (const [name, intensity, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(exposureFor(intensity) - want) < 1e-9);
        });
    }
});

test('planetSurface is the same every time and different for each kind', () => {
    const terra = body('TERRA NOVA');
    const a = planetSurface(terra);
    const b = planetSurface(terra);
    assert.deepEqual(a.albedo, b.albedo);
    assert.ok(
        a.shine.some((v) => v === 255),
        'oceans',
    );
    assert.ok(
        a.clouds.some((v) => v > 0),
        'clouds',
    );
    assert.ok(
        a.glow.some((v) => v > 0),
        'cities',
    );
    const giant = planetSurface(body('KRONOS IX'));
    assert.ok(giant.shine.every((v) => v === 0) && giant.clouds.every((v) => v === 0));
});

test('a planet is lit on the side facing its star and black on the other', () => {
    const terra = body('TERRA NOVA');
    const surface = planetSurface(terra);
    const size = Math.ceil(terra.radius * ATMOSPHERE_REACH) * 2;
    const out = pixels(size);
    renderPlanet(out, surface, terra, {rotation: 0, lights: [sun(0, 1)]});
    const c = size / 2;
    const r = terra.radius;
    const day = sample(out, c + r * 0.6, c);
    const night = sample(out, c - r * 0.6, c);
    assert.ok(day.light > night.light * 3 + 30, `day ${day.light}, night ${night.light}`);
    assert.equal(sample(out, 3, 3).alpha, 0, 'clear beyond the atmosphere');
    assert.equal(day.alpha, 255);
});

test('a planet between two stars is lit on both sides, each in its own star colour', () => {
    const terra = body('TERRA NOVA');
    const surface = planetSurface(terra);
    const size = Math.ceil(terra.radius * ATMOSPHERE_REACH) * 2;
    const out = pixels(size);
    renderPlanet(out, surface, {...terra, tilt: 0}, {rotation: 0, lights: [sun(0, 1), {angle: Math.PI, intensity: 1, kelvin: 11000}]});
    const c = size / 2;
    const at = (/** @type {number} */ x) => {
        let r = 0;
        let b = 0;
        for (let dy = -6; dy <= 6; dy++) {
            const o = ((c + dy) * size + Math.round(x)) * 4;
            r += out.data[o];
            b += out.data[o + 2];
        }
        return {r, b};
    };
    const right = at(c + terra.radius * 0.75);
    const left = at(c - terra.radius * 0.75);
    assert.ok(right.r + right.b > 200 && left.r + left.b > 200, 'both sides lit');
    assert.ok(left.b / left.r > right.b / right.r, 'the hot star lights its side bluer');
});

test('a dimmer star lights a planet less', () => {
    const terra = body('TERRA NOVA');
    const surface = planetSurface(terra);
    const size = Math.ceil(terra.radius * ATMOSPHERE_REACH) * 2;
    const bright = pixels(size);
    const dim = pixels(size);
    renderPlanet(bright, surface, terra, {rotation: 0, lights: [sun(0, 1)]});
    renderPlanet(dim, surface, terra, {rotation: 0, lights: [sun(0, 0.1)]});
    const at = size / 2 + terra.radius * 0.5;
    assert.ok(sample(bright, at, size / 2).light > sample(dim, at, size / 2).light * 1.5);
});

test('ringDensity has a dark gap and nothing outside the rings', async (t) => {
    const cases = [
        ['inside the inner edge', -0.1, 0],
        ['outside the outer edge', 1.1, 0],
        ['in the gap', 0.61, 0.04],
    ];
    for (const [name, at, want] of cases) {
        await t.test(name, () => {
            assert.equal(ringDensity(at, 5), want);
        });
    }
    assert.ok(ringDensity(0.4, 5) > 0.5, 'the main ring is solid');
});

test('rings split into a far half and a near half, with the planet shadow across them', () => {
    const kronos = body('KRONOS IX');
    const size = Math.ceil(kronos.ringOuter) * 2;
    const back = pixels(size);
    const front = pixels(size);
    renderRings(back, front, {...kronos, tilt: 0}, {light: Math.PI, intensity: 1});
    const c = size / 2;
    const mid = (kronos.ringInner + kronos.ringOuter * 0.55) / 2 + kronos.ringInner / 2;
    const near = sample(front, c, c + mid * 0.38);
    const far = sample(back, c, c - mid * 0.38);
    assert.ok(near.alpha > 0 && far.alpha > 0);
    assert.equal(sample(back, c, c + mid * 0.38).alpha, 0);
    const lit = sample(front, c - mid, c);
    const shadowed = sample(front, c + mid, c);
    assert.ok(lit.light > shadowed.light * 2, `lit ${lit.light}, shadow ${shadowed.light}`);
});

test('a star is overexposed to white at the centre and darker and redder at the limb', () => {
    const sun = body('SOL PRIME');
    const size = sun.radius * 2;
    const out = pixels(size);
    renderStar(out, sun);
    const c = size / 2;
    let white = 0;
    for (let i = 0; i < out.data.length; i += 4) {
        white += out.data[i] === 255 && out.data[i + 1] === 255 && out.data[i + 2] === 255 ? 1 : 0;
    }
    assert.ok(white > 50, 'the middle saturates');
    const middle = sample(out, c - 8, c - 8);
    const limb = sample(out, c + sun.radius * 0.93, c);
    assert.ok(limb.light < middle.light * 0.8, `limb ${limb.light}, middle ${middle.light}`);
    const o = (Math.round(c) * size + Math.round(c + sun.radius * 0.93)) * 4;
    assert.ok(out.data[o] > out.data[o + 2], 'redder at the limb');
    assert.equal(sample(out, 3, 3).alpha, 0);
});

test('an asteroid is lit on one side and black on the other, and glows when molten', () => {
    const ast = createAsteroid(() => 0.5, 0, 0, 30, 0, 0, 'ast_test');
    const relief = asteroidRelief(ast);
    assert.equal(relief.alpha[0], 0, 'corner is empty');
    const out = pixels(relief.size);
    shadeAsteroid(out, relief, {lights: [sun(0, 1)], molten: 0, metal: false});
    const c = relief.size / 2;
    let lit = 0;
    let dark = 0;
    for (let y = 0; y < relief.size; y++) {
        for (let x = 0; x < relief.size; x++) {
            const o = (y * relief.size + x) * 4;
            const v = out.data[o] + out.data[o + 1] + out.data[o + 2];
            if (x > c + 5) {
                lit += v;
            } else if (x < c - 5) {
                dark += v;
            }
        }
    }
    assert.ok(lit > dark * 2, `lit ${lit}, dark ${dark}`);
    const hot = pixels(relief.size);
    shadeAsteroid(hot, relief, {lights: [sun(0, 1)], molten: 1, metal: false});
    assert.ok(sample(hot, c - 15, c).light > sample(out, c - 15, c).light + 100, 'glows on the night side too');
});
