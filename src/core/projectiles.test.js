import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {
    boltColor,
    ENEMY_BOLT,
    PD_RANGE,
    PLAYER_BOLT,
    pointDefense,
    proportionalNavigation,
    spawnBullet,
    TORPEDO_DELTA_V,
    updateProjectiles,
} from './projectiles.js';
import {createShip} from './ship.js';

/** @param {import('../types.js').Game} game */
function emptySpace(game) {
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    Object.assign(game.ships[0], {vx: 0, vy: 0});
    return game;
}

test('a blaster bolt does the same damage head on or chasing, and is blue from Spaceboy, red from the spacemen', async (t) => {
    const cases = [
        ['head on', -10],
        ['standing still', 0],
        ['running away', 10],
    ];
    for (const [name, targetVx] of cases) {
        await t.test(name, () => {
            const game = emptySpace(testGame());
            const player = game.ships[0];
            const enemy = Object.assign(createShip(player.x + 60, player.y, false), {vx: targetVx});
            game.ships = [player, enemy];
            spawnBullet(game, player.x + 50, player.y + 19, 0, player, 18, 15, 'normal');
            updateProjectiles(game, 1);
            assert.equal(enemy.hp, 35);
        });
    }
    assert.equal(boltColor(createShip(0, 0, true)), PLAYER_BOLT);
    assert.equal(boltColor(createShip(0, 0, false)), ENEMY_BOLT);
});

test('proportionalNavigation steers across a turning line of sight and caps its push', async (t) => {
    const cases = [
        ['dead ahead and closing: no turn', {x: 100, y: 0}, {x: -10, y: 0}, {x: 0, y: 0}],
        ['line of sight turning left: push left', {x: 100, y: 0}, {x: -10, y: 0.2}, {x: 0, y: 0.08}],
        ['not closing yet: push straight at it', {x: 100, y: 0}, {x: 0, y: 0}, {x: 0.45, y: 0}],
        ['capped', {x: 10, y: 0}, {x: -10, y: 30}, null],
    ];
    for (const [name, r, v, want] of cases) {
        await t.test(name, () => {
            const a = proportionalNavigation(r, v, 0.45);
            assert.ok(Math.hypot(a.x, a.y) <= 0.45 + 1e-9);
            if (want) {
                assert.ok(Math.abs(a.x - want.x) < 1e-9 && Math.abs(a.y - want.y) < 1e-9, `${a.x}, ${a.y}`);
            }
        });
    }
    assert.deepEqual(proportionalNavigation({x: 0, y: 0}, {x: 1, y: 1}, 0.45), {x: 0, y: 0});
});

test('a torpedo homes onto a target crossing its path and spends delta-v doing it', () => {
    const game = emptySpace(testGame());
    const player = game.ships[0];
    const enemy = Object.assign(createShip(player.x + 400, player.y - 120, false), {vy: 2.5});
    game.ships = [player, enemy];
    spawnBullet(game, player.x + 47, player.y + 19, 0, player, 6, 50, 'torpedo');
    const torpedo = /** @type {import('../types.js').Bullet} */ (game.projectiles[0]);
    for (let i = 0; i < 200 && enemy.hp > 0; i++) {
        enemy.x += enemy.vx;
        enemy.y += enemy.vy;
        updateProjectiles(game, 1);
    }
    assert.ok(enemy.hp <= 0, 'hit');
    assert.ok(torpedo.fuel < TORPEDO_DELTA_V, 'steered');
});

test('an unguided bullet keeps going straight', () => {
    const game = emptySpace(testGame());
    const player = game.ships[0];
    game.ships = [player, createShip(player.x + 400, player.y - 300, false)];
    spawnBullet(game, 0, 0, 0, player, 18, 15, 'normal');
    updateProjectiles(game, 10);
    const b = /** @type {import('../types.js').Bullet} */ (game.projectiles[0]);
    assert.equal(b.vy, 0);
});

test('point defense shoots down an incoming torpedo, warming the hull', () => {
    const game = emptySpace(testGame());
    const player = game.ships[0];
    const enemy = createShip(player.x + 600, player.y, false);
    game.ships = [player, enemy];
    spawnBullet(game, player.x + 19 + PD_RANGE - 10, player.y + 19, Math.PI, enemy, 0, 50, 'torpedo');
    const before = player.temp;
    for (let i = 0; i < 200 && game.projectiles.some((p) => p.kind === 'torpedo' && p.timer > 0); i++) {
        player.pdCooldown = 0;
        pointDefense(game, player);
    }
    assert.equal(game.projectiles.filter((p) => p.timer > 0 && p.kind === 'torpedo').length, 0);
    assert.ok(player.temp > before);
});

test('point defense ignores torpedoes out of reach and its own', () => {
    const game = emptySpace(testGame());
    const player = game.ships[0];
    spawnBullet(game, player.x + 19 + PD_RANGE * 2, player.y + 19, 0, createShip(0, 0, false), 0, 50, 'torpedo');
    spawnBullet(game, player.x + 19 + 50, player.y + 19, 0, player, 0, 50, 'torpedo');
    pointDefense(game, player);
    assert.equal(player.pdCooldown, 0);
});
