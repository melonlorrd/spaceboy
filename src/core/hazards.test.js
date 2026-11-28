import assert from 'node:assert/strict';
import {test} from 'node:test';

import {angleBetween, HEAT_DAMAGE, heatDamage, inPulsarBeam, TIDAL_DAMAGE, TIDAL_TOLERANCE, tidalDamage} from './hazards.js';

test('angleBetween', async (t) => {
    const cases = [
        ['same', 1, 1, 0],
        ['quarter turn', 0, Math.PI / 2, Math.PI / 2],
        ['wraps across zero', 0.1, Math.PI * 2 - 0.1, 0.2],
        ['opposite', 0, Math.PI, Math.PI],
        ['many turns apart', 0, Math.PI * 6 + 0.3, 0.3],
        ['negative angles', -0.2, 0.2, 0.4],
    ];
    for (const [name, a, b, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(angleBetween(a, b) - want) < 1e-9);
        });
    }
});

test('inPulsarBeam', async (t) => {
    const cases = [
        ['on the beam', 1, 1, true],
        ['just inside', 1.11, 1, true],
        ['just outside', 1.13, 1, false],
        ['on the opposite beam', 1 + Math.PI, 1, true],
        ['opposite beam across zero', 0.05, Math.PI + 0.1, true],
        ['side on', 1 + Math.PI / 2, 1, false],
    ];
    for (const [name, shipAngle, beamAngle, want] of cases) {
        await t.test(name, () => {
            assert.equal(inPulsarBeam(shipAngle, beamAngle), want);
        });
    }
});

test('heatDamage grows with the excess absorbed flux, (reach / distance)^2 - 1', async (t) => {
    const cases = [
        ['outside the reach', 200, 250, 0],
        ['at the reach', 200, 200, 0],
        ['half way in is three times the hull limit', 200, 100, 3 * HEAT_DAMAGE],
        ['a tenth of the way', 200, 20, 99 * HEAT_DAMAGE],
        ['a star that does not radiate', 0, 50, 0],
        ['at the centre', 200, 0, 0],
    ];
    for (const [name, reach, dist, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(heatDamage(reach, dist) - want) < 1e-12);
        });
    }
});

test('tidalDamage starts at the hull tolerance and grows linearly', async (t) => {
    const cases = [
        ['no stress', 0, 0],
        ['below tolerance', TIDAL_TOLERANCE * 0.9, 0],
        ['at tolerance', TIDAL_TOLERANCE, 0],
        ['one unit above', TIDAL_TOLERANCE + 1, TIDAL_DAMAGE],
    ];
    for (const [name, stress, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(tidalDamage(stress) - want) < 1e-12);
        });
    }
});
