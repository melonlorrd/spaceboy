import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {HULL_MELTING_K} from './sectors.js';
import {createShip} from './ship.js';
import {LASER_HEAT_LIMIT, LASER_HEAT_RESET} from './thermal.js';
import {
    cycleWeapon,
    firePulse,
    LASER_FOCUS,
    LASER_INTERVAL,
    LASER_PULSE_DAMAGE,
    LASER_PULSE_HEAT,
    pulseDamage,
    shoot,
    TORPEDO,
    traceLaser,
} from './weapons.js';

test('cycleWeapon', async (t) => {
    const cases = [
        ['from the laser to torpedoes', ['laser', 'torpedo'], 0, 1],
        ['back to the laser', ['laser', 'torpedo'], 1, 0],
        ['stays when the other slot is empty', ['laser', null], 0, 0],
    ];
    for (const [name, weapons, from, want] of cases) {
        await t.test(name, () => {
            const ship = Object.assign(createShip(0, 0, true), {weapons, weaponIndex: from});
            cycleWeapon(ship);
            assert.equal(ship.weaponIndex, want);
            assert.equal(ship.swapCooldown, 15);
        });
    }
});

test('shoot', async (t) => {
    const cases = [
        ['a torpedo uses one of the stock', 1, 2, {fireCooldown: 50, projectiles: 1, recoil: 4.8, left: 1, heat: 20, sound: 'torpedo'}],
        ['no torpedoes left, nothing happens', 1, 0, {fireCooldown: 0, projectiles: 0, recoil: 0, left: 0, heat: 0, sound: null}],
        [
            'a laser pulse has no recoil, and the next one waits',
            0,
            2,
            {fireCooldown: LASER_INTERVAL, projectiles: 1, recoil: 0, left: 2, heat: LASER_PULSE_HEAT, sound: 'laser'},
        ],
    ];
    for (const [name, index, stock, want] of cases) {
        await t.test(name, () => {
            const game = testGame();
            game.ships = [game.ships[0]];
            const ship = game.ships[0];
            Object.assign(ship, {weaponIndex: index, torpedoes: stock, aimAngle: 0, vx: 0, vy: 0});
            const before = ship.temp;
            shoot(game, ship);
            assert.equal(ship.fireCooldown, want.fireCooldown);
            assert.ok(Math.abs(ship.temp - before - want.heat) < 1e-9, 'waste heat');
            assert.equal(game.projectiles.length, want.projectiles);
            assert.ok(Math.abs(ship.vx + want.recoil) < 1e-9, 'recoil pushes away from the aim');
            assert.equal(ship.torpedoes, want.left);
            assert.deepEqual(game.sounds[0] ?? null, want.sound && {name: 'shoot', variant: want.sound});
        });
    }
});

test('the laser burns an asteroid it stops on', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: []});
    const player = Object.assign(game.ships[0], {aimAngle: 0, vx: 0, vy: 0});
    const ast = {...game.asteroids[0], x: player.x + 19 + 150, y: player.y + 19, radius: 20, hp: 50, dead: false};
    game.asteroids = [ast];
    firePulse(game, player);
    assert.ok(ast.hp < 50);
});

test('an overheated laser shuts off and stays off until the hull has cooled well back', async (t) => {
    const cases = [
        ['cool hull fires', 1200, false, true],
        ['at the limit it locks', HULL_MELTING_K * LASER_HEAT_LIMIT, false, false],
        ['locked and still hot', HULL_MELTING_K * 0.9, true, false],
        ['locked but cooled to the reset', HULL_MELTING_K * LASER_HEAT_RESET, true, true],
    ];
    for (const [name, temp, locked, fires] of cases) {
        await t.test(name, () => {
            const game = testGame();
            const ship = Object.assign(game.ships[0], {weapons: ['laser', null], temp, laserLocked: locked});
            firePulse(game, ship);
            assert.equal(game.projectiles.length > 0, fires);
            assert.equal(ship.laserLocked, !fires);
        });
    }
});

test('pulseDamage is full inside the focal range and falls as the spot spreads', async (t) => {
    const cases = [
        ['at the muzzle', 0, LASER_PULSE_DAMAGE],
        ['inside focus', LASER_FOCUS / 2, LASER_PULSE_DAMAGE],
        ['at focus', LASER_FOCUS, LASER_PULSE_DAMAGE],
        ['twice focus is a quarter', LASER_FOCUS * 2, LASER_PULSE_DAMAGE / 4],
        ['three times focus is a ninth', LASER_FOCUS * 3, LASER_PULSE_DAMAGE / 9],
    ];
    for (const [name, dist, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(pulseDamage(dist) - want) < 1e-9);
        });
    }
});

test('a laser goes straight through empty space for its full length', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const paths = traceLaser(game, {x: 0, y: 0}, 0, () => {});
    assert.equal(paths.length, 1);
    assert.equal(paths[0].length, 151);
    assert.ok(Math.abs(paths[0][150].x - 1200) < 1e-9 && paths[0][150].y === 0);
});

test('a laser bends towards a black hole and stops at an asteroid', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], wormholes: [], asteroids: []});
    game.blackHoles = [{...game.sectors.get('1,1')?.blackHoles[0], x: 400, y: 200}];
    const bent = traceLaser(game, {x: 0, y: 0}, 0, () => {}).flat();
    assert.ok(bent[bent.length - 1].y > 0, 'pulled towards +y');

    game.blackHoles = [];
    game.asteroids = [{...game.sectors.get('0,0')?.asteroids[0], x: 300, y: 0, radius: 20, dead: false}];
    const stopped = traceLaser(game, {x: 0, y: 0}, 0, () => {}).flat();
    assert.ok(stopped[stopped.length - 1].x < 300 && stopped.length < 40);
});

test('one laser pulse hits every enemy on its line at once, and it takes a few to kill', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const player = Object.assign(game.ships[0], {aimAngle: 0, temp: 300});
    const c = {x: player.x + 19, y: player.y + 19};
    game.ships = [
        player,
        createShip(c.x + 100, c.y - 19, false),
        createShip(c.x + 300, c.y - 19, false),
        createShip(c.x + 300, c.y + 200, false),
    ];
    firePulse(game, player);
    assert.deepEqual(
        game.ships.map((s) => s.hp),
        [player.maxHp, 50 - LASER_PULSE_DAMAGE, 50 - LASER_PULSE_DAMAGE, 50],
        'both in line hit by the one pulse, the one off to the side untouched',
    );
    firePulse(game, player);
    firePulse(game, player);
    assert.deepEqual(
        game.ships.map((s) => s.hp <= 0),
        [false, true, true, false],
    );
    assert.equal(game.kills, 2);
});

test('a torpedo leaves the tube with the shooter velocity added to its launch speed', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const player = Object.assign(game.ships[0], {vx: 3, vy: -2, aimAngle: 0, weaponIndex: 1});
    shoot(game, player);
    const torpedo = /** @type {import('../types.js').Bullet} */ (game.projectiles[0]);
    assert.equal(torpedo.vx, 3 + TORPEDO.speed);
    assert.equal(torpedo.vy, -2);
});

test('a laser aimed into a wormhole mouth comes out of the other mouth', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], asteroids: []});
    const alpha = game.wormholes.find((w) => w.id === 'alpha');
    assert.ok(alpha);
    game.wormholes = [alpha, {...alpha, id: 'omega', targetId: 'alpha', x: alpha.x + 5000, y: alpha.y}];
    const paths = traceLaser(game, {x: alpha.x - 300, y: alpha.y}, 0, () => {});
    assert.equal(paths.length, 2);
    const exit = paths[1][paths[1].length - 1];
    assert.ok(exit.x > alpha.x + 5000 && Math.abs(exit.y - alpha.y) < 1, `ended at ${exit.x}, ${exit.y}`);
});
