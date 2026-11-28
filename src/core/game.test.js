import assert from 'node:assert/strict';
import {test} from 'node:test';

import {idleControls, runFrames, seededRng, testGame} from '../testing.js';
import {frameStep, isOver, stepGame} from './game.js';
import {SECTOR_SIZE} from './sectors.js';
import {BOOST_COST_PER_DV, BOOST_RESTART, centerOf, createShip} from './ship.js';

/**
 * Clears away every star, planet, black hole, wormhole and asteroid, leaving flat empty space.
 * @param {import('../types.js').Game} game
 */
function emptySpace(game) {
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: [], asteroids: []});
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
    assert.ok(isOver(game), 'a bomb dropped where you stand hits you');
    assert.equal(game.projectiles.filter((b) => b.kind === 'bomb').length, 0);
});

test('flying away from your bomb keeps you safe', () => {
    const game = emptySpace(testGame());
    game.ships = [game.ships[0]];
    runFrames(game, 1, () => idleControls({bomb: true}));
    runFrames(game, 200, () => idleControls({move: {x: -1, y: 0}}));
    assert.equal(game.ships[0].hp, 100);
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

test('flying straight into wormhole Alpha comes out at Omega, and a fast transit costs more hull than a slow one', () => {
    const transit = (/** @type {boolean} */ boost) => {
        const game = testGame();
        game.ships = [game.ships[0]];
        const p = game.ships[0];
        const alpha = game.wormholes.find((w) => w.id === 'alpha');
        assert.ok(alpha);
        Object.assign(p, {x: alpha.x - 19, y: alpha.y - 19 - 300, vx: 0, vy: 0});
        let frames = 0;
        while (
            !game.wormholes.some((w) => w.id === 'omega' && Math.hypot(centerOf(p).x - w.x, centerOf(p).y - w.y) < 400) &&
            frames < 300
        ) {
            runFrames(game, 1, () => idleControls({move: {x: 0, y: 1}, moveHeld: true, boost}));
            frames++;
        }
        assert.ok(frames < 300, 'the ship came out near Omega');
        assert.ok(game.sounds.some((s) => s.name === 'wormholeEnter'));
        return 100 - p.hp;
    };
    const slow = transit(false);
    const fast = transit(true);
    assert.ok(slow > 0 && slow < 25, `slow transit cost ${slow}`);
    assert.ok(fast > slow * 1.5, `fast transit cost ${fast}, slow ${slow}`);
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
    game.ships = [game.ships[0]];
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
    const hole = {x: SECTOR_SIZE * 1.5, y: SECTOR_SIZE * 1.5};
    Object.assign(p, {x: hole.x - 19, y: hole.y - 19 - 200});
    runFrames(game, 30, () => idleControls({move: {x: 0, y: -1}, moveHeld: true, boost: true}));
    assert.ok(Math.hypot(centerOf(p).x - hole.x, centerOf(p).y - hole.y) < 200, 'pulled in despite full thrust away');
});

test('a dropped bomb falls towards the sun while the flight computer holds the ship', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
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
    game.ships = [game.ships[0]];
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
