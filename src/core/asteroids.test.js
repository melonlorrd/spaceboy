import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {ABLATION_K, asteroidKind, BREAKUP_FRAMES, damageAsteroid, RUBBLE_RADIUS, updateAsteroids} from './asteroids.js';
import {rocheLimit} from './roche.js';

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

/**
 * A game with one asteroid of a given radius parked at a point, with everything else removed but the masses.
 * @param {number} radius
 * @param {(game: import('../types.js').Game) => {x: number, y: number}} at
 */
function lone(radius, at) {
    const game = testGame();
    const ast = {...game.asteroids[0], radius, dead: false, temp: 0, breakup: 0, stretch: null, throat: null};
    Object.assign(ast, at(game), {vx: 0, vy: 0});
    game.asteroids = [ast];
    return {game, ast};
}

test('inside a Roche limit a big rubble pile comes apart into smaller rocks after a moment', () => {
    const {game, ast} = lone(30, (g) => {
        const terra = g.bodies.find((b) => b.name === 'TERRA NOVA');
        assert.ok(terra);
        g.bodies = [terra];
        return {x: terra.x + (terra.radius + rocheLimit(terra)) / 2 + 30, y: terra.y};
    });
    updateAsteroids(game, BREAKUP_FRAMES - 2);
    assert.equal(game.asteroids.length, 1, 'holds together at first');
    updateAsteroids(game, 3);
    assert.ok(ast.dead);
    assert.equal(game.asteroids.length, 3);
    assert.ok(game.asteroids.every((a) => a.radius < ast.radius && a.kind === ast.kind));
});

test('small rubble inside a Roche limit becomes a dust stream that drifts on', () => {
    const {game} = lone(RUBBLE_RADIUS, (g) => {
        const terra = g.bodies.find((b) => b.name === 'TERRA NOVA');
        assert.ok(terra);
        g.bodies = [terra];
        return {x: terra.x + terra.radius + 60, y: terra.y};
    });
    const dust = game.debris.length;
    updateAsteroids(game, BREAKUP_FRAMES + 1);
    assert.equal(game.asteroids.length, 0);
    assert.ok(game.debris.length > dust, 'turned to dust, not nothing');
});

test('a sungrazer heats up, boils away into a tail and shrinks before it can reach the surface', () => {
    const {game, ast} = lone(30, (g) => {
        const sun = g.bodies.find((b) => b.name === 'SOL PRIME');
        assert.ok(sun);
        g.bodies = [sun];
        return {x: sun.x + rocheLimit(sun) + 60, y: sun.y};
    });
    const sun = game.bodies[0];
    ast.vy = Math.sqrt(sun.mu / (ast.x - sun.x));
    for (let i = 0; i < 120; i++) {
        updateAsteroids(game, 1);
    }
    assert.ok(ast.temp > ABLATION_K, `${ast.temp} K`);
    assert.ok(ast.radius < 30, 'lost rock');
    assert.ok(
        game.particles.some((p) => p.kind === 'gas'),
        'a vapour tail',
    );
});

test('far from any star an asteroid stays cold and whole', () => {
    const {game, ast} = lone(30, (g) => {
        g.bodies = [];
        g.blackHoles = [];
        return {x: 0, y: 0};
    });
    for (let i = 0; i < 120; i++) {
        updateAsteroids(game, 1);
    }
    assert.ok(ast.temp < 10);
    assert.equal(ast.radius, 30);
    assert.ok(!ast.dead);
});
