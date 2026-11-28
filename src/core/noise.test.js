import assert from 'node:assert/strict';
import {test} from 'node:test';

import {cells, fbm, seedOf, valueNoise} from './noise.js';

test('seedOf is repeatable and tells names apart', () => {
    assert.equal(seedOf('SOL PRIME'), seedOf('SOL PRIME'));
    assert.notEqual(seedOf('SOL PRIME'), seedOf('TERRA NOVA'));
    assert.ok(Number.isInteger(seedOf('')) && seedOf('') >= 0);
});

test('noise stays in range everywhere, including negative and large coordinates', async (t) => {
    const points = [
        [0, 0, 0],
        [0.5, 0.5, 0.5],
        [-3.7, 12.1, -0.2],
        [1e6, -1e6, 3],
        [123.456, 0, -987.6],
    ];
    for (const [name, fn, lo, hi] of /** @type {[string, (x: number, y: number, z: number) => number, number, number][]} */ ([
        ['valueNoise', (x, y, z) => valueNoise(x, y, z, 7), 0, 1],
        ['fbm', (x, y, z) => fbm(x, y, z, 7, 5), 0, 1],
        ['cells', (x, y, z) => cells(x, y, z, 7), 0, 1],
    ])) {
        await t.test(name, () => {
            for (const [x, y, z] of points) {
                const v = fn(x, y, z);
                assert.ok(v >= lo && v <= hi, `${name}(${x}, ${y}, ${z}) = ${v}`);
                assert.equal(fn(x, y, z), v, 'repeatable');
            }
        });
    }
});

test('value noise is smooth: nearby points have nearby values', () => {
    for (let i = 0; i < 50; i++) {
        const x = i * 0.37;
        assert.ok(Math.abs(valueNoise(x, 1.3, 2.1, 3) - valueNoise(x + 0.001, 1.3, 2.1, 3)) < 0.01);
    }
});

test('different seeds give different noise', () => {
    let differ = 0;
    for (let i = 0; i < 20; i++) {
        if (Math.abs(valueNoise(i * 0.7, 0.3, 0.1, 1) - valueNoise(i * 0.7, 0.3, 0.1, 2)) > 0.01) {
            differ++;
        }
    }
    assert.ok(differ > 15);
});
