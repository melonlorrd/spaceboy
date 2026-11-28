import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {asteroidKind, damageAsteroid} from './asteroids.js';

test('asteroidKind: most are dark C-types, then S-types, and a few metal M-types', async (t) => {
    const cases = [
        ['lowest roll', 0, 'C'],
        ['just under three quarters', 0.749, 'C'],
        ['three quarters', 0.75, 'S'],
        ['just under the metal line', 0.919, 'S'],
        ['metal', 0.92, 'M'],
        ['top of the range', 0.999999, 'M'],
    ];
    for (const [name, roll, want] of cases) {
        await t.test(name, () => {
            assert.equal(asteroidKind(roll), want);
        });
    }
});

test('a metal asteroid pays twice the bounty of a rocky one', () => {
    const bounty = (/** @type {import('../types.js').AsteroidKind} */ kind) => {
        const game = testGame();
        // A roll above the crate chance, so it pays rather than dropping a crate.
        game.rng = () => 0.5;
        const ast = {...game.asteroids[0], kind, radius: 10, hp: 1, maxHp: 25, dead: false};
        game.asteroids = [ast];
        damageAsteroid(game, ast, 5, ast.x, ast.y);
        return game.score;
    };
    assert.equal(bounty('M'), bounty('C') * 2);
});
