import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {angleBetween, inPulsarBeam, passingTide, TIDAL_DAMAGE, TIDAL_TOLERANCE, tidalDamage} from './hazards.js';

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

test('the tide on the way through a stellar black hole horizon shreds a ship but not an indestructible one', () => {
    const hole = testGame().sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    const damage = tidalDamage(passingTide(hole) * 38);
    assert.ok(damage > 1000, `only ${damage}`);
    assert.ok(damage < 1e9);
});
