import assert from 'node:assert/strict';
import {test} from 'node:test';

import {createSky, skyGlow, skyStars} from './sky.js';

/**
 * @param {number} w
 * @param {number} h
 */
function pixels(w, h) {
    return {width: w, height: h, data: new Uint8ClampedArray(w * h * 4)};
}

/**
 * Average brightness of a patch of a buffer around (x, y).
 * @param {{width: number, data: Uint8ClampedArray}} p
 * @param {number} x
 * @param {number} y
 */
function patch(p, x, y) {
    let sum = 0;
    for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
            const o = ((y + dy) * p.width + x + dx) * 4;
            sum += (p.data[o] + p.data[o + 1] + p.data[o + 2]) / 3;
        }
    }
    return sum / 25;
}

test('the sky is the same every game', () => {
    assert.deepEqual(createSky(), createSky());
});

test('the band glows along its middle, with bright star clouds, while space away from it stays black', () => {
    const out = pixels(320, 200);
    skyGlow(out, createSky(), 1280, 800);
    let peak = 0;
    for (let i = 0; i < out.data.length; i += 4) {
        peak = Math.max(peak, out.data[i], out.data[i + 1], out.data[i + 2]);
        assert.equal(out.data[i + 3], 255);
    }
    assert.ok(peak > 30 && peak < 160, `peak ${peak}: bright star clouds, never glaring`);
    assert.ok(patch(out, 176, 100) > patch(out, 10, 10) + 3, 'brighter in the band than in a corner far off it');
    assert.equal(patch(out, 10, 10), 0, 'black far from the band');
});

test('stars crowd towards the band, most faint and a few bright, the same for the same screen', () => {
    const sky = createSky();
    const a = pixels(400, 250);
    const b = pixels(400, 250);
    skyStars(a, sky);
    skyStars(b, sky);
    assert.deepEqual(a.data, b.data);
    let lit = 0;
    let bright = 0;
    for (let i = 0; i < a.data.length; i += 4) {
        const v = Math.max(a.data[i], a.data[i + 1], a.data[i + 2]);
        lit += v > 0 ? 1 : 0;
        bright += v > 200 ? 1 : 0;
    }
    assert.ok(lit > (400 * 250) / 80, `${lit} lit pixels`);
    assert.ok(bright > 0 && bright < lit / 10, `${bright} bright of ${lit}`);
});
