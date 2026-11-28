import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {createShip} from './ship.js';
import {cycleWeapon, shoot, traceLaser} from './weapons.js';

test('cycleWeapon', async (t) => {
    const cases = [
        ['to the second slot', ['pistol', 'smg'], 0, 1],
        ['back to the first slot', ['pistol', 'smg'], 1, 0],
        ['stays when the other slot is empty', ['pistol', null], 0, 0],
        ['from an empty first slot', [null, 'laser'], 1, 1],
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
        ['pistol', 'pistol', {fireCooldown: 15, projectiles: 1, recoil: 2.2, after: 'pistol'}],
        ['smg', 'smg', {fireCooldown: 5, projectiles: 1, recoil: 1.2, after: 'smg'}],
        ['torpedo is single use', 'torpedo', {fireCooldown: 50, projectiles: 1, recoil: 4.8, after: 'pistol'}],
        ['charged laser', 'laser', {fireCooldown: 40, projectiles: 1, recoil: 3.2, after: 'laser'}],
    ];
    for (const [name, weapon, want] of cases) {
        await t.test(name, () => {
            const game = testGame();
            game.ships = [game.ships[0]];
            const ship = game.ships[0];
            ship.weapons = [weapon, null];
            ship.aimAngle = 0;
            shoot(game, ship);
            assert.equal(ship.fireCooldown, want.fireCooldown);
            assert.equal(game.projectiles.length, want.projectiles);
            assert.ok(Math.abs(ship.vx + want.recoil) < 1e-9, 'recoil pushes away from the aim');
            assert.equal(ship.weapons[0], want.after);
            assert.deepEqual(game.sounds[0], {name: 'shoot', variant: weapon});
        });
    }
});

test('an uncharged player laser only clicks', () => {
    const game = testGame();
    const ship = game.ships[0];
    ship.weapons = ['laser', null];
    ship.fuel = 99;
    shoot(game, ship);
    assert.equal(game.projectiles.length, 0);
    assert.equal(ship.fireCooldown, 0);
    assert.equal(ship.fuel, 99);
    assert.equal(game.sounds.length, 1);
});

test('a laser goes straight through empty space for its full length', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const path = traceLaser(game, {x: 0, y: 0}, 0, () => {});
    assert.equal(path.length, 151);
    assert.ok(Math.abs(path[150].x - 1200) < 1e-9 && path[150].y === 0);
});

test('a laser bends towards a black hole and stops at an asteroid', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], wormholes: [], asteroids: []});
    game.blackHoles = [{...game.sectors.get('1,1')?.blackHoles[0], x: 400, y: 200}];
    const bent = traceLaser(game, {x: 0, y: 0}, 0, () => {});
    assert.ok(bent[bent.length - 1].y > 0, 'pulled towards +y');

    game.blackHoles = [];
    game.asteroids = [{...game.sectors.get('0,0')?.asteroids[0], x: 300, y: 0, radius: 20, dead: false}];
    const stopped = traceLaser(game, {x: 0, y: 0}, 0, () => {});
    assert.ok(stopped[stopped.length - 1].x < 300 && stopped.length < 40);
});

test('a laser hits every enemy in its path once', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const player = game.ships[0];
    player.weapons = ['laser', null];
    player.aimAngle = 0;
    const c = {x: player.x + 19, y: player.y + 19};
    game.ships = [
        player,
        createShip(c.x + 100, c.y - 19, false),
        createShip(c.x + 300, c.y - 19, false),
        createShip(c.x + 300, c.y + 200, false),
    ];
    shoot(game, player);
    assert.deepEqual(
        game.ships.map((s) => s.hp <= 0),
        [false, true, true, false],
    );
    assert.equal(game.kills, 2);
});
