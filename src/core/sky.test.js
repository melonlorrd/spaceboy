import assert from 'node:assert/strict';
import {test} from 'node:test';

import {createSky, skyGlow} from './sky.js';

/** @param {number} w @param {number} h */
function pixels(w, h) {
    return {width: w, height: h, data: new Uint8ClampedArray(w * h * 4)};
}

/**
 * Average brightness of a buffer pixel's colour channels.
 * @param {{width: number, data: Uint8ClampedArray}} p
 * @param {number} x
 * @param {number} y
 */
function at(p, x, y) {
    const o = (y * p.width + x) * 4;
    return (p.data[o] + p.data[o + 1] + p.data[o + 2]) / 3;
}

test('the sky is the same every game', () => {
    assert.deepEqual(createSky(), createSky());
});

test('the band glows faintly along its middle and leaves space black away from it', () => {
    const sky = createSky();
    const out = pixels(160, 100);
    skyGlow(out, sky, 1280, 800);
    let peak = 0;
    for (let i = 0; i < out.data.length; i += 4) {
        peak = Math.max(peak, out.data[i], out.data[i + 1], out.data[i + 2]);
        assert.equal(out.data[i + 3], 255);
    }
    assert.ok(peak > 8 && peak < 40, `peak ${peak}: visible but dim`);
    assert.ok(at(out, 80, 50) > at(out, 5, 95) + 3, 'brighter in the band than in a corner far off it');
});
