import assert from 'node:assert/strict';
import {test} from 'node:test';

import {idleControls, runFrames, seededRng, testGame} from '../testing.js';
import {alarmList} from './alarms.js';
import {frameStep, isOver, stepGame, timeWarp} from './game.js';
import {navigation} from './navigation.js';
import {SECTOR_SIZE} from './sectors.js';
import {BOOST_COST_PER_DV, BOOST_RESTART, centerOf, createShip} from './ship.js';

/**
 * Clears away every star, planet, black hole, wormhole and asteroid, leaving flat empty space.
 * @param {import('../types.js').Game} game
 */
function emptySpace(game) {
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
    Object.assign(game.ships[0], {vx: 0, vy: 0});
    return game;
}

test('frameStep', async (t) => {
    const cases = [
        ['first frame has no previous timestamp', 0, 1],
        ['clock went backwards', -5, 1],
        ['60 Hz', 1000 / 60, 1],
        ['120 Hz', 1000 / 120, 0.5],
        ['30 Hz', 1000 / 30, 2],
        ['stall is capped at four frames', 5000, 4],
    ];
    for (const [name, deltaMs, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(frameStep(deltaMs) - want) < 1e-9, String(frameStep(deltaMs)));
        });
    }
});

test('the same seed plays the same game', () => {
    const play = () => {
        const game = testGame({seed: 42});
        const rng = seededRng(7);
        runFrames(game, 300, () => idleControls({move: {x: rng() - 0.5, y: rng() - 0.5}, fire: rng() > 0.5}));
        const p = game.ships[0];
        return [p.x, p.y, p.hp, game.score, game.ships.length, game.asteroids.length];
    };
    assert.deepEqual(play(), play());
});

test('long random play keeps every number finite', () => {
    const game = testGame({seed: 3, difficulty: 'hard'});
    game.ships[0].hp = 1e9;
    const rng = seededRng(11);
    const controls = () =>
        idleControls({
            move: {x: rng() * 2 - 1, y: rng() * 2 - 1},
            aimKeys: rng() > 0.7 ? {x: 1, y: 0} : null,
            fire: rng() > 0.3,
            boost: rng() > 0.6,
            swap: rng() > 0.95,
            bomb: rng() > 0.99,
        });
    for (let i = 0; i < 3000; i++) {
        stepGame(game, controls(), 0.5 + rng() * 3);
    }
    const p = game.ships[0];
    for (const value of [p.x, p.y, p.vx, p.vy, p.fuel, game.camera.x, game.camera.y, game.shake, game.score]) {
        assert.ok(Number.isFinite(value), String(value));
    }
    assert.ok(Number.isSafeInteger(game.score));
});

test('a bomb explodes without stopping the game and damages ships in range', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    runFrames(game, 1, () => idleControls({bomb: true}));
    assert.equal(p.bombs, 4);
    runFrames(game, 200);
    assert.ok(p.hp < p.maxHp - 140, 'a bomb dropped where you stand hits you hard');
    assert.ok(!isOver(game), 'but the suit survives one');
    assert.equal(game.projectiles.filter((b) => b.kind === 'bomb').length, 0);
});

test('flying away from your bomb keeps you safe', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    runFrames(game, 1, () => idleControls({bomb: true}));
    runFrames(game, 200, () => idleControls({move: {x: -1, y: 0}, moveHeld: true}));
    assert.equal(game.ships[0].hp, game.ships[0].maxHp);
});

test('a torpedo hit does not stop the game', () => {
    const game = testGame();
    const p = game.ships[0];
    p.weapons = ['torpedo', null];
    // Close enough that the slow torpedo lands before the enemy can strafe away.
    game.ships = [p, createShip(p.x + 70, p.y, false)];
    runFrames(game, 1, () => idleControls({aimKeys: {x: 1, y: 0}, fire: true}));
    runFrames(game, 10);
    assert.equal(game.ships.length, 1, 'the enemy was destroyed');
    assert.ok(game.score >= 1500);
});

test('flying straight into wormhole Alpha comes out at Omega, and the wide throat is gentle', () => {
    const transit = (/** @type {boolean} */ boost) => {
        const game = testGame();
        game.ships = [game.ships[0]];
        const p = game.ships[0];
        const alpha = game.wormholes.find((w) => w.id === 'alpha');
        assert.ok(alpha);
        Object.assign(p, {x: alpha.x - 19, y: alpha.y - 19 - alpha.throatRadius * 8, vx: 0, vy: 0});
        let frames = 0;
        while (
            !game.wormholes.some((w) => w.id === 'omega' && Math.hypot(centerOf(p).x - w.x, centerOf(p).y - w.y) < w.throatRadius * 11) &&
            frames < 600
        ) {
            runFrames(game, 1, () => idleControls({move: {x: 0, y: 1}, moveHeld: true, boost}));
            frames++;
        }
        assert.ok(frames < 600, 'the ship came out near Omega');
        assert.ok(game.sounds.some((s) => s.name === 'wormholeEnter'));
        return p.maxHp - p.hp;
    };
    const slow = transit(false);
    const fast = transit(true);
    // Throat tides go as v^2 / b0^2: a throat this wide is gentle at any speed a ship reaches, and faster is never gentler.
    assert.ok(slow < 10, `slow transit cost ${slow}`);
    assert.ok(fast >= slow, `fast transit cost ${fast}, slow ${slow}`);
});

test('crossing an event horizon ends the game', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    p.hp = 1e9;
    Object.assign(p, {x: SECTOR_SIZE * 1.5 - 19, y: SECTOR_SIZE * 1.5 - 19 - 60});
    runFrames(game, 120);
    assert.ok(isOver(game));
    assert.ok(game.texts.some((t) => t.text === 'CRUSHED BY SINGULARITY'));
});

test('tides shred a ship before it reaches a stellar black hole horizon', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    Object.assign(p, {x: SECTOR_SIZE * 1.5 - 19, y: SECTOR_SIZE * 1.5 - 19 - 120});
    runFrames(game, 120);
    assert.ok(isOver(game));
    assert.ok(!game.texts.some((t) => t.text === 'CRUSHED BY SINGULARITY'));
});

test('with no input the flight computer holds the ship still against the sun pull', () => {
    const game = testGame();
    // Nothing else around: no arrivals, and no asteroid drifting through.
    game.ships = [Object.assign(game.ships[0], {vx: 0, vy: 0, holding: true})];
    game.spawnTimerMs = -1e9;
    game.asteroids = [];
    const start = centerOf(game.ships[0]);
    runFrames(game, 600);
    const end = centerOf(game.ships[0]);
    assert.ok(Math.hypot(end.x - start.x, end.y - start.y) < 5);
});

test('engines cannot hold a ship that close to a black hole', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    p.hp = 1e9;
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    const start = hole.rs * 2.5;
    Object.assign(p, {x: hole.x - 19, y: hole.y - 19 - start, vx: hole.vx, vy: hole.vy});
    runFrames(game, 30, () => idleControls({move: {x: 0, y: -1}, moveHeld: true, boost: true}));
    assert.ok(Math.hypot(centerOf(p).x - hole.x, centerOf(p).y - hole.y) < start, 'pulled in despite full thrust away');
});

test('a dropped bomb falls towards the sun while the flight computer holds the ship', () => {
    const game = testGame();
    game.ships = [Object.assign(game.ships[0], {vx: 0, vy: 0, holding: true})];
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    runFrames(game, 1, () => idleControls({bomb: true}));
    const bomb = game.projectiles.find((b) => b.kind === 'bomb');
    assert.ok(bomb && bomb.kind === 'bomb');
    const before = Math.hypot(bomb.x - sun.x, bomb.y - sun.y);
    runFrames(game, 100);
    assert.ok(Math.hypot(bomb.x - sun.x, bomb.y - sun.y) < before - 30);
});

test('planets move along their Kepler orbits', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const terra = testGame().bodies.find((b) => b.name === 'TERRA NOVA');
    assert.ok(terra?.orbit);
    game.bodies = [terra];
    const period = (2 * Math.PI) / terra.orbit.rate;
    const start = {x: terra.x, y: terra.y};
    runFrames(game, Math.round(period / 4));
    const turned =
        Math.atan2(terra.y - terra.orbit.cy, terra.x - terra.orbit.cx) - Math.atan2(start.y - terra.orbit.cy, start.x - terra.orbit.cx);
    assert.ok(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)) - Math.PI / 2) < 0.01);
    assert.ok(Math.abs(Math.hypot(terra.x - terra.orbit.cx, terra.y - terra.orbit.cy) - terra.orbit.radius) < 1e-9);
});

test('an enemy that falls into a star pays its bounty', () => {
    const game = testGame();
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    const enemy = createShip(sun.x - 19, sun.y - 19, false);
    game.ships = [game.ships[0], enemy];
    stepGame(game, idleControls(), 1);
    assert.ok(enemy.hp <= 0);
    assert.equal(game.score, 1500);
    assert.equal(game.kills, 1);
});

test('shooting an asteroid to pieces pays out or drops a crate', () => {
    const game = testGame({seed: 8});
    game.ships = [Object.assign(game.ships[0], {vx: 0, vy: 0})];
    const p = game.ships[0];
    const ast = game.asteroids[0];
    Object.assign(ast, {x: p.x + 19 + 120, y: p.y + 19, vx: 0, vy: 0, radius: 30, hp: 1});
    game.bodies = [];
    game.blackHoles = [];
    game.wormholes = [];
    runFrames(game, 20, () => idleControls({aimKeys: {x: 1, y: 0}, fire: true}));
    assert.ok(ast.dead);
    assert.ok(game.destroyedAsteroids.has(ast.id));
    assert.ok(game.score > 0 || game.crates.length > 0);
});

test('peaceful mode has no enemies, ever, and offers no hunting jobs', () => {
    const game = testGame({difficulty: 'peaceful'});
    assert.equal(game.ships.length, 1);
    runFrames(game, 60 * 60);
    assert.equal(game.ships.length, 1);
    assert.notEqual(game.contracts.current?.kind, 'hunt');
});

test('in peaceful mode the player is a spectator: parked in the Sun, nothing happens', () => {
    const game = testGame({difficulty: 'peaceful'});
    const p = game.ships[0];
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    Object.assign(p, {x: sun.x - 19, y: sun.y - 19, vx: 0, vy: 0});
    runFrames(game, 300);
    assert.equal(p.hp, p.maxHp);
    assert.ok(Math.hypot(p.x + 19 - sun.x, p.y + 19 - sun.y) < 1, 'no pull either');
    assert.deepEqual(alarmList(game, navigation(game)), []);
});

test('in peaceful mode the player flies straight through a black hole and out the other side', () => {
    const game = testGame({difficulty: 'peaceful'});
    const p = game.ships[0];
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    Object.assign(p, {x: hole.x - 300 - 19, y: hole.y - 19});
    runFrames(game, 120, () => idleControls({move: {x: 1, y: 0}, moveHeld: true}));
    assert.equal(p.hp, p.maxHp);
    assert.ok(p.x + 19 > hole.x + 200, `got to ${p.x + 19 - hole.x} past the hole`);
});

test('damage control patches the hull on every level but hard', async (t) => {
    const cases = [
        ['peaceful', 'peaceful', true],
        ['easy', 'easy', true],
        ['medium', 'medium', true],
        ['hard', 'hard', false],
    ];
    for (const [name, difficulty, heals] of cases) {
        await t.test(name, () => {
            const game = emptySpace(testGame({difficulty}));
            game.ships = [game.ships[0]];
            game.spawnTimerMs = -1e9;
            const p = game.ships[0];
            p.hp = 50;
            runFrames(game, 600);
            assert.equal(p.hp > 50, heals);
            assert.ok(p.hp <= p.maxHp);
        });
    }
});

test('let go of the controls and the engines rest: the game starts on an orbit, and you coast round it', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    game.spawnTimerMs = -1e9;
    game.asteroids = [];
    const p = game.ships[0];
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    const r0 = Math.hypot(p.x + 19 - sun.x, p.y + 19 - sun.y);
    const start = {x: p.x, y: p.y};
    runFrames(game, 600);
    const r1 = Math.hypot(p.x + 19 - sun.x, p.y + 19 - sun.y);
    // Terra Nova is heavy enough to nudge the orbit, but it stays an orbit round the Sun.
    assert.ok(r1 > r0 * 0.7 && r1 < r0 * 1.5, `${r0} then ${r1}`);
    assert.ok(Math.hypot(p.x - start.x, p.y - start.y) > 1000, 'while going round');
    assert.equal(p.thrusting, false);
});

test('G holds position against gravity instead, and lets go again', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const p = Object.assign(game.ships[0], {vx: 3, vy: 0});
    runFrames(game, 1, () => idleControls({hold: true}));
    assert.ok(p.holding);
    runFrames(game, 60);
    assert.ok(Math.hypot(p.vx, p.vy) < 0.01, 'brought to a stop');
    runFrames(game, 1, () => idleControls({hold: true}));
    assert.ok(!p.holding);
});

test('the high score follows the score up but never down', () => {
    const game = testGame({highScore: 500});
    game.ships = [game.ships[0]];
    stepGame(game, idleControls(), 1);
    assert.equal(game.highScore, 500);
    game.score = 800;
    stepGame(game, idleControls(), 1);
    assert.equal(game.highScore, 800);
});

test('the afterburner spends power for the velocity change it delivers, not for speed', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    const boostDown = () => idleControls({move: {x: 0, y: 1}, moveHeld: true, boost: true});
    runFrames(game, 60, boostDown);
    const spent = 100 - p.fuel;
    const speed = Math.hypot(p.vx, p.vy);
    assert.ok(Math.abs(spent - BOOST_COST_PER_DV * speed) < BOOST_COST_PER_DV * 0.5, `spent ${spent} reaching ${speed}`);
    runFrames(game, 60, boostDown);
    assert.ok(100 - p.fuel - spent < 0.5, 'coasting at boost speed is free');
    assert.ok(p.boosting);
});

test('weaving on the afterburner drains it, it stays off while held, and relights after recharging', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const p = game.ships[0];
    const weave = (/** @type {number} */ i) => idleControls({move: {x: i % 40 < 20 ? 1 : -1, y: 0}, moveHeld: true, boost: true});
    runFrames(game, 400, weave);
    assert.equal(p.fuel, 0);
    assert.ok(!p.boosting);
    runFrames(game, 60, weave);
    assert.equal(p.fuel, 0, 'no recharge while boost is held');
    runFrames(game, Math.ceil(BOOST_RESTART / 0.8) - 2, () => idleControls());
    runFrames(game, 1, weave);
    assert.ok(!p.boosting, 'not relit below the restart level');
    runFrames(game, 10, () => idleControls());
    runFrames(game, 1, weave);
    assert.ok(p.boosting, 'relit once recharged');
});

test('timeWarp: a slow clock means more universe time per frame, at most twice as much', async (t) => {
    const cases = [
        ['far from any mass', 1, 1],
        ['near the Sun', 0.992, 1 / 0.992],
        ['at Gargantua ISCO', Math.sqrt(1 - 1 / 3), 1 / Math.sqrt(2 / 3)],
        ['at the cap', 0.5, 2],
        ['deeper still', 0.1, 2],
    ];
    for (const [name, rate, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(timeWarp(rate) - want) < 1e-9);
        });
    }
});

test('deep in a black hole well the universe clock runs ahead of the pilot', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    Object.assign(game.ships[0], {x: hole.x + 120 - 19, y: hole.y - 19, hp: 1e9});
    stepGame(game, idleControls(), 1);
    assert.equal(game.shipTime, 1);
    assert.ok(game.time > 1.05, `${game.time}`);
});

test('holding the laser heats the hull until it locks out', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    const p = Object.assign(game.ships[0], {weapons: ['laser', null], temp: 1200});
    let beams = 0;
    for (let i = 0; i < 200; i++) {
        stepGame(game, idleControls({fire: true, aimKeys: {x: 1, y: 0}}), 1);
        beams += p.beam ? 1 : 0;
    }
    assert.ok(beams > 20 && beams < 200, `${beams} frames of beam`);
    assert.ok(p.temp > 1700);
});

test('radiators bring a hot hull down faster, and R and T flip radiators and sensors', () => {
    const cool = (/** @type {boolean} */ deployed) => {
        const game = emptySpace(testGame());
        game.ships = [game.ships[0]];
        const p = Object.assign(game.ships[0], {temp: 1800});
        if (deployed) {
            stepGame(game, idleControls({radiators: true}), 1);
        }
        runFrames(game, 60);
        return p.temp;
    };
    assert.ok(cool(true) < cool(false) - 100);
    const game = testGame();
    stepGame(game, idleControls({sensors: true}), 1);
    assert.equal(game.ships[0].activeSensors, false);
});

test('an enemy finds a player whose radar transmits, but not a cold passive one at the same range', () => {
    const notices = (/** @type {boolean} */ active) => {
        const game = emptySpace(testGame());
        const p = Object.assign(game.ships[0], {activeSensors: active, temp: 300});
        const enemy = createShip(p.x + 500, p.y, false);
        game.ships = [p, enemy];
        game.spawnTimerMs = -1e9;
        stepGame(game, idleControls(), 1);
        return enemy.alertTimer > 0;
    };
    assert.equal(notices(true), true);
    assert.equal(notices(false), false);
});
