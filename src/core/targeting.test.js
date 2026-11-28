import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {AU} from './navigation.js';
import {updateProjectiles} from './projectiles.js';
import {createShip} from './ship.js';
import {closestApproach, interceptTime, lockTarget, shotPath, targeting} from './targeting.js';
import {shoot} from './weapons.js';

/** @param {import('../types.js').Game} game */
function emptySpace(game) {
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    Object.assign(game.ships[0], {vx: 0, vy: 0});
    return game;
}

test('interceptTime', async (t) => {
    const cases = [
        ['still target', {x: 100, y: 0}, {x: 0, y: 0}, 10, 10],
        ['coming straight at us', {x: 100, y: 0}, {x: -10, y: 0}, 10, 5],
        ['running away slower than the shot', {x: 100, y: 0}, {x: 5, y: 0}, 10, 20],
        ['running away as fast as the shot', {x: 100, y: 0}, {x: 10, y: 0}, 10, null],
        ['running away faster', {x: 100, y: 0}, {x: 15, y: 0}, 10, null],
        ['crossing', {x: 100, y: 0}, {x: 0, y: 6}, 10, 12.5],
        ['a laser arrives at once', {x: 100, y: 0}, {x: 0, y: 6}, Infinity, 0],
        ['as fast as the shot but closing', {x: 100, y: 0}, {x: -10, y: 0}, 10, 5],
    ];
    for (const [name, r, v, speed, want] of cases) {
        await t.test(name, () => {
            const got = interceptTime(r, v, speed);
            if (want === null) {
                assert.equal(got, null);
            } else {
                assert.ok(got !== null && Math.abs(got - want) < 1e-9, `${got}`);
            }
        });
    }
});

test('closestApproach', async (t) => {
    const cases = [
        ['closing head on', {x: 100, y: 0}, {x: -10, y: 0}, 10],
        ['crossing in front', {x: 100, y: -50}, {x: 0, y: 10}, 5],
        ['separating', {x: 100, y: 0}, {x: 10, y: 0}, 0],
        ['both still', {x: 100, y: 0}, {x: 0, y: 0}, 0],
    ];
    for (const [name, r, v, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(closestApproach(r, v) - want) < 1e-9);
        });
    }
});

test('lockTarget prefers the enemy near the aim line over a slightly closer one off to the side', () => {
    const game = testGame();
    const p = game.ships[0];
    p.aimAngle = 0;
    const ahead = createShip(p.x + 500, p.y, false);
    const beside = createShip(p.x, p.y + 400, false);
    const far = createShip(p.x + 5000, p.y, false);
    game.ships = [p, beside, ahead, far];
    assert.equal(lockTarget(game, p), ahead);
    game.ships = [p, far];
    assert.equal(lockTarget(game, p), null, 'out of range');
});

test('a torpedo fired at the lead pip hits a target crossing at a steady speed', async (t) => {
    const cases = [
        ['crossing down', {x: 500, y: -150}, {x: 0, y: 4}],
        ['closing and crossing', {x: 600, y: 100}, {x: -3, y: -3}],
        ['running away', {x: 300, y: 0}, {x: 5, y: 2}],
    ];
    for (const [name, offset, velocity] of cases) {
        await t.test(name, () => {
            const game = emptySpace(testGame());
            const p = game.ships[0];
            const enemy = Object.assign(createShip(p.x + offset.x, p.y + offset.y, false), {vx: velocity.x, vy: velocity.y, hp: 1});
            game.ships = [p, enemy];
            Object.assign(p, {weaponIndex: 1, torpedoes: 1});
            const aim = targeting(game);
            assert.ok(aim.lead);
            const c = {x: p.x + 19, y: p.y + 19};
            p.aimAngle = Math.atan2(aim.lead.y - c.y, aim.lead.x - c.x);
            shoot(game, p);
            for (let i = 0; i < 200 && enemy.hp > 0; i++) {
                enemy.x += enemy.vx;
                enemy.y += enemy.vy;
                updateProjectiles(game, 1);
            }
            assert.ok(enemy.hp <= 0, 'hit');
        });
    }
});

test('shotPath falls towards the sun and stops where it hits', () => {
    const game = testGame();
    const p = Object.assign(game.ships[0], {vx: 0, vy: 0});
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    game.bodies = [sun];
    game.asteroids = [];
    Object.assign(p, {x: sun.x + sun.radius + 400 - 19, y: sun.y - 19});
    p.aimAngle = Math.PI;
    assert.equal(shotPath(game, p).end, 'impact', 'the laser stops on the Sun');
    p.weaponIndex = 1;
    const into = shotPath(game, p);
    assert.equal(into.end, 'impact');
    // Far out, a torpedo fired away from the Sun runs its whole course without falling back.
    Object.assign(p, {x: sun.x + AU * 3 - 19, y: sun.y - 19, aimAngle: 0});
    const away = shotPath(game, p);
    assert.equal(away.end, 'clear');
    assert.equal(away.path.length, 51);
    p.weapons = [null, null];
    assert.deepEqual(shotPath(game, p), {path: [], end: 'clear'});
});

test('targeting reports prograde and thrust only when there are any', () => {
    const game = emptySpace(testGame());
    const p = game.ships[0];
    assert.equal(targeting(game).prograde, null);
    assert.equal(targeting(game).thrust, null);
    Object.assign(p, {vx: 0, vy: 3, thrusting: true, aimAngle: 0, burn: {main: 1, reverse: 0, lateral: 0}});
    const aim = targeting(game);
    assert.ok(Math.abs((aim.prograde ?? 0) - Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(aim.thrust ?? 1) < 1e-9);
});
