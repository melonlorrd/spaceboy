import assert from 'node:assert/strict';
import {test} from 'node:test';

import {lensPoint} from './lensing.js';

const WORMHOLE = {x: 0, y: 0, throatRadius: 36, lensRadius: 220};
const BLACK_HOLE = {x: 5000, y: 0, shadowRadius: 46, gravityRadius: 1150};

test('lensPoint', async (t) => {
    const cases = [
        ['far from everything is unchanged', 2000, 0, {x: 2000, y: 0, visible: true, stretch: 1}],
        ['inside a wormhole throat is hidden', 10, 10, {visible: false}],
        ['inside a black hole horizon is hidden', 5020, 0, {visible: false}],
        ['near a wormhole is pushed outwards', 100, 0, {visible: true}],
        ['just past the lens edge is unchanged', 220, 0, {x: 220, y: 0, stretch: 1}],
    ];
    for (const [name, x, y, want] of cases) {
        await t.test(name, () => {
            const got = lensPoint([WORMHOLE], [BLACK_HOLE], x, y);
            for (const [field, value] of Object.entries(want)) {
                assert.equal(got[field], value, field);
            }
        });
    }
});

test('lensed points appear further out and brighter, never inside the throat', () => {
    for (let dist = 36; dist < 220; dist += 7) {
        const got = lensPoint([WORMHOLE], [], dist, 0);
        assert.ok(got.x >= dist, `at ${dist} appears at ${got.x}`);
        assert.ok(got.x >= WORMHOLE.throatRadius);
        assert.ok(got.brightness >= 1 && got.brightness <= 2.5);
        assert.ok(got.stretch >= 1 && got.stretch <= 3.5);
        assert.equal(got.y, 0);
    }
});
