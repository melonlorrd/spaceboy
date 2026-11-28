import assert from 'node:assert/strict';
import {test} from 'node:test';

import {blackbodyColor, blackbodyRgb, diskTemperature} from './blackbody.js';

test('blackbodyRgb matches published blackbody colours within a few levels', async (t) => {
    // Mitchell Charity's table (vendian.org), CIE 1931 2-degree observer.
    const cases = [
        ['candle-like', 2000, [255, 138, 18]],
        ['red dwarf', 3000, [255, 180, 107]],
        ['the Sun', 5800, [255, 242, 237]],
        ['A star', 10000, [204, 219, 255]],
        ['blue giant', 20000, [170, 191, 255]],
    ];
    for (const [name, kelvin, want] of cases) {
        await t.test(name, () => {
            const got = blackbodyRgb(kelvin);
            assert.ok(
                got.every((c, i) => Math.abs(c - want[i]) <= 8),
                `${got} vs ${want}`,
            );
        });
    }
});

test('hotter is bluer', () => {
    let previous = -Infinity;
    for (let kelvin = 1500; kelvin <= 40000; kelvin += 500) {
        const [r, , b] = blackbodyRgb(kelvin);
        assert.ok(b / r >= previous, `at ${kelvin} K`);
        previous = b / r;
    }
});

test('blackbodyRgb rejects temperatures that are not positive', async (t) => {
    for (const kelvin of [0, -100, Number.NaN]) {
        await t.test(String(kelvin), () => {
            assert.throws(() => blackbodyRgb(kelvin));
        });
    }
});

test('blackbodyColor', () => {
    assert.equal(blackbodyColor(5800, 0.5), 'rgba(255, 241, 235, 0.5)');
});

test('diskTemperature follows Shakura–Sunyaev with gravitational redshift', async (t) => {
    const rs = 10;
    const rIn = 30;
    const peak = 1e7;
    const redshift = (/** @type {number} */ r) => Math.sqrt(1 - (1.5 * rs) / r);
    const cases = [
        ['inside the inner edge', 20, 0],
        ['at the inner edge', 30, 0],
        ['at the hottest ring', (49 / 36) * 30, peak * redshift((49 / 36) * 30)],
        [
            'far out falls as r^(-3/4)',
            3000,
            peak * 0.4878 ** -1 * (30 / 3000) ** 0.75 * (1 - Math.sqrt(30 / 3000)) ** 0.25 * redshift(3000),
        ],
    ];
    for (const [name, r, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(diskTemperature(r, rIn, rs, peak) - want) <= want * 1e-3 + 1e-9, String(diskTemperature(r, rIn, rs, peak)));
        });
    }
});
