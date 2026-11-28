import assert from 'node:assert/strict';
import {test} from 'node:test';

import {angleBetween, inPulsarBeam} from './hazards.js';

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
