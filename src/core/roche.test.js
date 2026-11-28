import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {createAsteroid} from './asteroids.js';
import {rocheLimit} from './roche.js';

/** @param {string} name */
function body(name) {
    const game = testGame();
    const found = [...game.bodies, ...[...game.sectors.values()].flatMap((s) => s.blackHoles)].find((b) => b.name === name);
    assert.ok(found, name);
    return found;
}

test('rocheLimit in units of the body radius follows real densities', async (t) => {
    const cases = [
        ['the Sun at 2.17 solar radii', 'SOL PRIME', 2.17],
        ['an Earth at 3.42 Earth radii', 'TERRA NOVA', 3.42],
        ['a Jupiter at 2.13 radii, its rings inside', 'KRONOS IX', 2.13],
    ];
    for (const [name, which, want] of cases) {
        await t.test(name, () => {
            const b = body(which);
            assert.ok(Math.abs(rocheLimit(b) / b.radius - want) < 0.01, `${rocheLimit(b) / b.radius}`);
        });
    }
    const kronos = body('KRONOS IX');
    assert.ok(kronos.ringOuter < rocheLimit(kronos), 'rings live inside the Roche limit, as Saturn’s do');
});

test('a black hole tears rubble apart far outside its horizon, further the heavier it is', () => {
    const gargantua = /** @type {import('../types.js').BlackHole} */ (body('GARGANTUA SINGULARITY'));
    const sun = body('SOL PRIME');
    const limit = rocheLimit(gargantua);
    assert.ok(limit > gargantua.rs * 10, `${limit} vs rs ${gargantua.rs}`);
    const want = gargantua.rs + rocheLimit(sun) * 25 ** (1 / 3);
    assert.ok(Math.abs(limit - want) < 1e-6);
});

test('a red supergiant is so thin rubble reaches its surface whole', () => {
    const giant = {...body('SOL PRIME'), subtype: /** @type {const} */ ('red_supergiant')};
    assert.ok(rocheLimit(giant) < giant.radius);
});

test('a white dwarf is as dense as a black hole for this, so its limit comes from its tide', () => {
    const sun = body('SOL PRIME');
    const dwarf = {...sun, subtype: /** @type {const} */ ('white_dwarf'), mu: sun.mu * 0.6};
    assert.ok(Math.abs(rocheLimit(dwarf) - rocheLimit(sun) * 0.6 ** (1 / 3)) < 1e-6);
});

test('no asteroid starts life inside a Roche limit', () => {
    const game = testGame();
    for (const ast of game.asteroids) {
        for (const mass of [...game.bodies, ...game.blackHoles]) {
            const surface = 'rs' in mass ? mass.rs : mass.radius;
            const dist = Math.hypot(ast.x - mass.x, ast.y - mass.y);
            assert.ok(!(dist < rocheLimit(mass) && dist > surface), `${ast.id} inside ${mass.name}`);
        }
    }
});

test('an asteroid created by hand has its own temperature and breakup clock', () => {
    const ast = createAsteroid(() => 0.5, 0, 0, 20, 0, 0, 'x');
    assert.equal(ast.temp, 0);
    assert.equal(ast.breakup, 0);
});
