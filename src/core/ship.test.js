import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {
    collideShips,
    createShip,
    damageShip,
    engineLimit,
    hitDamage,
    impactDamage,
    MAX_ACCEL,
    MAX_IMPACT_DAMAGE,
    PLAYER_HP,
    SAFE_IMPACT_SPEED,
    splitBurn,
    steer,
    systemHit,
    thrustToward,
} from './ship.js';

test('splitBurn shares the push between the main engine, nose and side thrusters', async (t) => {
    const cases = [
        ['straight ahead', 0, 0.6, 0, {main: 1, reverse: 0, lateral: 0}],
        ['braking', 0, -0.6, 0, {main: 0, reverse: 1, lateral: 0}],
        ['to the right of the bow', 0, 0, 0.6, {main: 0, reverse: 0, lateral: 1}],
        ['to the left', 0, 0, -0.3, {main: 0, reverse: 0, lateral: -0.5}],
        ['bow pointing down, pushing down', Math.PI / 2, 0, 0.6, {main: 1, reverse: 0, lateral: 0}],
        ['nothing', 1, 0, 0, {main: 0, reverse: 0, lateral: 0}],
    ];
    for (const [name, bow, ax, ay, want] of cases) {
        await t.test(name, () => {
            const got = splitBurn(bow, ax, ay, 0.6);
            for (const key of /** @type {const} */ (['main', 'reverse', 'lateral'])) {
                assert.ok(Math.abs(got[key] - want[key]) < 1e-9, `${key}: ${got[key]}`);
            }
        });
    }
});

test('systemHit picks the subsystem facing the hit', async (t) => {
    const cases = [
        ['bow, low roll', 0, false, 0.1, 'sensors'],
        ['bow, high roll', 0, false, 0.9, 'weapons'],
        ['stern, low roll', Math.PI, false, 0.1, 'engine'],
        ['stern, high roll', Math.PI, false, 0.9, 'reactor'],
        ['flank with radiators out', Math.PI / 2, true, 0.3, 'radiators'],
        ['flank with radiators stowed', Math.PI / 2, false, 0.3, 'reactor'],
        ['flank, radiators out but lucky', -Math.PI / 2, true, 0.9, 'engine'],
    ];
    for (const [name, from, radiators, roll, want] of cases) {
        await t.test(name, () => {
            const ship = Object.assign(createShip(0, 0, true), {aimAngle: 0, radiators});
            assert.equal(systemHit(ship, from, roll), want);
        });
    }
});

test('impactDamage is free below a gentle bump and grows as the closing speed squared', async (t) => {
    const cases = [
        ['still', 0, 0],
        ['a bump', SAFE_IMPACT_SPEED, 0],
        ['one over', SAFE_IMPACT_SPEED + 1, 0.5],
        ['five over', SAFE_IMPACT_SPEED + 5, 12.5],
        ['a crash at full boost is capped', SAFE_IMPACT_SPEED + 20, MAX_IMPACT_DAMAGE],
    ];
    for (const [name, closing, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(impactDamage(closing) - want) < 1e-9);
        });
    }
});

test('a directed hit damages a subsystem and marks the HUD ring; a hazard does neither', () => {
    const game = testGame();
    const p = game.ships[0];
    damageShip(game, p, 30, 0, 0);
    assert.deepEqual(p.hitArcs, []);
    assert.ok(Object.values(p.systems).every((v) => v === 1));
    damageShip(game, p, 30, 0, 0, Math.PI);
    assert.equal(p.hitArcs.length, 1);
    assert.ok(p.systems.engine < 1 || p.systems.reactor < 1);
});

test('engine damage cuts thrust, down to a third', async (t) => {
    const cases = [
        ['healthy', 1, MAX_ACCEL],
        ['half', 0.5, MAX_ACCEL * 0.675],
        ['wrecked', 0, MAX_ACCEL * 0.35],
    ];
    for (const [name, health, want] of cases) {
        await t.test(name, () => {
            const ship = createShip(0, 0, true);
            ship.systems.engine = health;
            assert.ok(Math.abs(engineLimit(ship, false) - want) < 1e-9);
        });
    }
});

test('ships that ram each other bounce apart and both take damage', () => {
    const game = testGame();
    const a = Object.assign(createShip(0, 0, true), {vx: 6});
    const b = Object.assign(createShip(30, 0, false), {vx: -6});
    game.ships = [a, b];
    collideShips(game);
    assert.ok(a.vx < 0 && b.vx > 0, 'bounced');
    assert.ok(a.hp < PLAYER_HP && b.hp < 50, 'both hurt');
    assert.ok(Math.abs(PLAYER_HP - a.hp - (50 - b.hp)) < 1e-9, 'equally');
});

test('hitDamage scales only enemy hits on the player, by the difficulty', async (t) => {
    const cases = [
        ['enemy hits the player on easy', 'easy', false, true, 4],
        ['enemy hits the player on hard', 'hard', false, true, 10],
        ['the player hits an enemy', 'easy', true, false, 10],
        ['the player hits themself', 'easy', true, true, 10],
        ['an enemy hits an enemy', 'easy', false, false, 10],
    ];
    for (const [name, difficulty, attackerIsPlayer, targetIsPlayer, want] of cases) {
        await t.test(name, () => {
            const game = testGame({difficulty});
            const attacker = createShip(0, 0, attackerIsPlayer);
            const target = createShip(0, 0, targetIsPlayer);
            assert.ok(Math.abs(hitDamage(game, attacker, target, 10) - want) < 1e-9);
        });
    }
});

test('ships drifting together gently only bump', () => {
    const game = testGame();
    const a = Object.assign(createShip(0, 0, true), {vx: 1});
    const b = Object.assign(createShip(30, 0, false), {vx: -1});
    game.ships = [a, b];
    collideShips(game);
    assert.equal(a.hp, PLAYER_HP);
    assert.equal(b.hp, 50);
});

test('the flight computer brings a ship to the velocity it is asked for', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    const ship = createShip(0, 0, false);
    for (let i = 0; i < 120; i++) {
        const a = thrustToward(game, ship, 3, -2, false, 1);
        ship.vx += a.x;
        ship.vy += a.y;
    }
    assert.ok(Math.abs(ship.vx - 3) < 1e-6 && Math.abs(ship.vy + 2) < 1e-6);
});

test('steering while coasting pushes towards the stick but never brakes a fall the pilot steers into', async (t) => {
    const cases = [
        ['from rest it speeds up that way', {vx: 0, vy: 0}, {x: 1, y: 0}, (a) => a.x > 0],
        ['already faster that way, it leaves the speed alone', {vx: 30, vy: 0}, {x: 1, y: 0}, (a) => Math.abs(a.x) < 1e-9],
        ['drifting sideways, it trims the drift', {vx: 0, vy: 3}, {x: 1, y: 0}, (a) => a.y < 0],
        ['moving the other way, it pushes back towards the stick', {vx: -5, vy: 0}, {x: 1, y: 0}, (a) => a.x > 0],
    ];
    for (const [name, velocity, stick, check] of cases) {
        await t.test(name, () => {
            const game = testGame();
            Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
            const ship = Object.assign(createShip(0, 0, true), velocity);
            assert.ok(check(steer(game, ship, stick.x, stick.y, false, 1)));
        });
    }
});

test('steering into a black hole lets it pull, where holding fights it', () => {
    const game = testGame();
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    const at = {x: hole.x - 19, y: hole.y - 2000 - 19, vx: hole.vx, vy: hole.vy + 15};
    const steering = steer(game, Object.assign(createShip(0, 0, true), at), 0, 1, false, 1);
    const holding = thrustToward(game, Object.assign(createShip(0, 0, true), at), 0, 9, false, 1);
    assert.ok(steering.y >= 0, 'no push away from the hole');
    assert.ok(holding.y < 0, 'the old flight computer brakes the fall');
});
