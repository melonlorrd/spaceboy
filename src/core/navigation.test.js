import assert from 'node:assert/strict';
import {test} from 'node:test';

import {runFrames, testGame} from '../testing.js';
import {alarmList} from './alarms.js';
import {clocks, muOf} from './gravity.js';
import {clock} from './hud.js';
import {navigation, oberthGain, orbitAround, spectralType} from './navigation.js';
import {HULL_MELTING_K, SECTOR_SIZE} from './sectors.js';
import {environmentKelvin} from './thermal.js';

test('spectralType matches real stars', async (t) => {
    const cases = [
        ['the Sun', 5772, 'G2'],
        ['Proxima Centauri', 3042, 'M5'],
        ['Betelgeuse', 3600, 'M0'],
        ['Sirius A', 9940, 'A0'],
        ['Rigel', 12100, 'B8'],
        ['hottest O stars', 50000, 'O0'],
        ['hot O star', 45000, 'O2'],
        ['cooler than any class', 1500, 'M9'],
    ];
    for (const [name, kelvin, want] of cases) {
        await t.test(name, () => {
            assert.equal(spectralType(kelvin), want);
        });
    }
});

test('orbitAround', async (t) => {
    const sun = {x: 0, y: 0, mu: muOf(1)};
    const circular = Math.sqrt(sun.mu / 500);
    const cases = [
        [
            'circular',
            {x: 500, y: 0},
            {vx: 0, vy: circular},
            {bound: true, periapsis: 500, apoapsis: 500, period: 2 * Math.PI * Math.sqrt(500 ** 3 / sun.mu)},
        ],
        ['released at rest falls straight in', {x: 500, y: 0}, {vx: 0, vy: 0}, {bound: true, periapsis: 0, apoapsis: 500}],
        ['at apoapsis of an ellipse', {x: 500, y: 0}, {vx: 0, vy: circular * 0.8}, {bound: true, apoapsis: 500}],
        [
            'exactly escape speed plus a bit',
            {x: 500, y: 0},
            {vx: 0, vy: Math.sqrt((2 * sun.mu) / 500) * 1.1},
            {bound: false, periapsis: 500, apoapsis: Infinity},
        ],
    ];
    for (const [name, at, v, want] of cases) {
        await t.test(name, () => {
            const orbit = orbitAround(sun, at, v);
            for (const [key, value] of Object.entries(want)) {
                const got = orbit[/** @type {keyof typeof orbit} */ (key)];
                if (typeof value === 'number' && Number.isFinite(value)) {
                    assert.ok(Math.abs(/** @type {number} */ (got) - value) < 1e-6 * Math.max(1, value), `${key}: ${got} vs ${value}`);
                } else {
                    assert.equal(got, value, key);
                }
            }
        });
    }
    const fast = Math.sqrt((2 * sun.mu) / 500) * 1.3;
    const flyby = orbitAround(sun, {x: 500, y: 0}, {vx: 0, vy: fast});
    assert.ok(Math.abs(flyby.excessSpeed - Math.sqrt(fast ** 2 - (2 * sun.mu) / 500)) < 1e-9, 'speed left at infinity from energy');
});

test('a hull settles at its melting point exactly at a star heat reach', () => {
    const game = testGame();
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    game.bodies = [sun];
    assert.ok(Math.abs(environmentKelvin(game, sun.x + sun.heatRadius, sun.y) - HULL_MELTING_K) < 1);
    const far = 100000;
    const want = sun.temperature * Math.sqrt(sun.radius / (2 * far));
    assert.ok(Math.abs(environmentKelvin(game, sun.x + far, sun.y) - want) < 0.1, 'T sqrt(R / 2d) far from the star');
    game.bodies = [];
    assert.ok(Math.abs(environmentKelvin(game, 0, 0) - 2.725) < 1e-9, 'deep space is the cosmic background');
});

test('a clock held still near a black hole ticks at sqrt(1 - rs / r), and motion slows it further', () => {
    const game = testGame();
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    Object.assign(game, {bodies: [], blackHoles: [hole]});
    for (const radiusInRs of [1.5, 3, 10, 100]) {
        const at = {x: hole.x + radiusInRs * hole.rs, y: hole.y};
        const time = clocks(game, at.x, at.y, 0, 0);
        assert.ok(Math.abs(time.rate - Math.sqrt(1 - 1 / radiusInRs)) < 1e-12);
        assert.ok(Math.abs(time.blueshift - 1 / Math.sqrt(1 - 1 / radiusInRs)) < 1e-12);
        assert.ok(clocks(game, at.x, at.y, 20, 0).rate < time.rate);
    }
});

test('clock', async (t) => {
    const cases = [
        ['start', 0, '00:00.0'],
        ['one second', 60, '00:01.0'],
        ['tenths round down', 65, '00:01.0'],
        ['a minute and a bit', 60 * 61.5, '01:01.5'],
        ['negative is zero', -30, '00:00.0'],
    ];
    for (const [name, frames, want] of cases) {
        await t.test(name, () => {
            assert.equal(clock(frames), want);
        });
    }
});

test('navigation names where the player is', async (t) => {
    const cases = [
        ['home system', () => testGame(), 'SOL PRIME', 'G2V MAIN-SEQUENCE STAR'],
        [
            'near Gargantua',
            () => {
                const game = testGame();
                Object.assign(game.ships[0], {x: SECTOR_SIZE * 1.5 + 300, y: SECTOR_SIZE * 1.5});
                return game;
            },
            'GARGANTUA SINGULARITY',
            '25 SOLAR MASS BLACK HOLE, SPIN 0.90',
        ],
        [
            'at wormhole Alpha',
            () => {
                const game = testGame();
                const alpha = game.wormholes.find((w) => w.id === 'alpha');
                Object.assign(game.ships[0], {x: (alpha?.x ?? 0) + 100, y: alpha?.y ?? 0});
                return game;
            },
            'EINSTEIN-ROSEN ALPHA',
            'ELLIS WORMHOLE MOUTH',
        ],
        [
            'far from everything',
            () => {
                const game = testGame();
                Object.assign(game, {bodies: [], blackHoles: [], wormholes: []});
                return game;
            },
            'INTERSTELLAR SPACE',
            'NO STAR IN RANGE',
        ],
    ];
    for (const [name, make, location, kind] of cases) {
        await t.test(String(name), () => {
            const nav = navigation(/** @type {() => import('../types.js').Game} */ (make)());
            assert.equal(nav.location, location);
            assert.equal(nav.kind, kind);
        });
    }
});

test('the coast path warns of a fall into the horizon, and engines that cannot hold', () => {
    const game = testGame();
    Object.assign(game.ships[0], {x: SECTOR_SIZE * 1.5 + 150 - 19, y: SECTOR_SIZE * 1.5 - 19, vx: 0, vy: 0});
    const nav = navigation(game);
    assert.equal(nav.trajectoryEnd, 'horizon');
    assert.ok(nav.twr < 1);
    const alarms = alarmList(game, nav);
    assert.deepEqual(alarms[0], {id: 'horizon', level: 'warning', text: 'COAST PATH CROSSES THE EVENT HORIZON'});
    assert.ok(alarms.some((a) => a.level === 'caution' && a.text.startsWith('ENGINES CANNOT HOLD POSITION')));
    assert.equal(navigation(testGame()).trajectoryEnd, 'coast');
});

test('the ship clock falls behind the universe near a black hole', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    Object.assign(game.ships[0], {x: SECTOR_SIZE * 1.5 + 200 - 19, y: SECTOR_SIZE * 1.5 - 19, hp: 1e9});
    runFrames(game, 30);
    assert.ok(game.shipTime < game.time * 0.99, `${game.shipTime} vs ${game.time}`);
    const home = testGame();
    runFrames(home, 30);
    assert.ok(home.shipTime > home.time * 0.99, 'the Sun slows clocks by only about 0.1%');
});

test('oberthGain at periapsis of an eccentric orbit, and nothing elsewhere', async (t) => {
    const sun = {mu: muOf(1)};
    const ellipse = {
        bound: true,
        eccentricity: 0.5,
        periapsis: 300,
        apoapsis: 900,
        period: 1,
        excessSpeed: 0,
        periapsisPoint: {x: 0, y: 0},
        apoapsisPoint: null,
    };
    const flyby = {...ellipse, bound: false, eccentricity: 1.5, apoapsis: Infinity, excessSpeed: 2};
    const cases = [
        ['at periapsis of an ellipse', ellipse, 300, 3],
        ['near periapsis', ellipse, 315, 3],
        ['far from periapsis', ellipse, 600, 0],
        ['round orbit', {...ellipse, eccentricity: 0.05}, 300, 0],
        ['escape at periapsis', flyby, 300, Math.sqrt(1 + (2 * muOf(1)) / (300 * 4))],
        ['escape with nothing left over', {...flyby, excessSpeed: 0}, 300, 0],
    ];
    for (const [name, orbit, dist, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(oberthGain(sun, orbit, dist) - want) < 1e-9);
        });
    }
});

/**
 * A game holding only one moving body, with a still ship placed ahead of it on its path, offset to one side, so the
 * body sweeps past: the textbook gravity assist.
 * @param {(game: import('../types.js').Game) => import('../types.js').Body | import('../types.js').BlackHole} pick
 * @param {number} offset in units of the body's radius (or horizon)
 */
function sweptBy(pick, offset) {
    const game = testGame();
    game.ships = [game.ships[0]];
    game.spawnTimerMs = -1e9;
    const mover = pick(game);
    const isHole = 'rs' in mover;
    Object.assign(game, {bodies: isHole ? [] : [mover], blackHoles: isHole ? [mover] : [], asteroids: [], wormholes: []});
    const orbit = mover.orbit;
    assert.ok(orbit);
    const size = isHole ? mover.rs : mover.radius;
    const ahead = Math.atan2(mover.y - orbit.cy, mover.x - orbit.cx) + 0.35 * Math.sign(orbit.rate);
    const r = orbit.radius + offset * size;
    Object.assign(game.ships[0], {x: orbit.cx + Math.cos(ahead) * r - 19, y: orbit.cy + Math.sin(ahead) * r - 19, vx: 0, vy: 0});
    return game;
}

test('a planet sweeping past flings a still ship on, and the coast path predicts the speed it gains', async (t) => {
    for (const side of [3, -3]) {
        await t.test(`passing at ${side} radii`, () => {
            const game = sweptBy((g) => {
                const terra = g.bodies.find((b) => b.name === 'TERRA NOVA');
                assert.ok(terra);
                return terra;
            }, side);
            const nav = navigation(game);
            assert.equal(nav.flyby?.name, 'TERRA NOVA');
            runFrames(game, 900);
            const p = game.ships[0];
            const speed = Math.hypot(p.vx, p.vy);
            assert.ok(speed > 1, `gained ${speed}`);
            assert.ok(Math.abs((nav.flyby?.gain ?? 0) - speed) < 0.2, `predicted ${nav.flyby?.gain}, got ${speed}`);
        });
    }
});

test('Gargantua moves in its binary with Pantagruel, so a fast wide pass behind it is a slingshot', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    game.spawnTimerMs = -1e9;
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    Object.assign(game, {bodies: [], blackHoles: [hole], asteroids: [], wormholes: []});
    const speed = Math.hypot(hole.vx, hole.vy);
    assert.ok(speed > 5, 'the black hole is moving');
    const ux = hole.vx / speed;
    const uy = hole.vy / speed;
    // Coming up from behind the hole, 12 px/frame faster than it, aimed to pass 5000 px to one side.
    const miss = 5000;
    const p = Object.assign(game.ships[0], {
        x: hole.x - ux * 4000 - uy * miss - 19,
        y: hole.y - uy * 4000 + ux * miss - 19,
        vx: hole.vx + ux * 12,
        vy: hole.vy + uy * 12,
        hp: 1e9,
    });
    const before = Math.hypot(p.vx, p.vy);
    const nav = navigation(game);
    assert.equal(nav.flyby?.name, 'GARGANTUA SINGULARITY');
    runFrames(game, 960);
    const gain = Math.hypot(p.vx, p.vy) - before;
    assert.ok(gain > 3, `gained ${gain}`);
    assert.ok(Math.abs((nav.flyby?.gain ?? 0) - gain) < 0.6, `predicted ${nav.flyby?.gain}, got ${gain}`);
});

test('orbit elements count velocity relative to a moving body', () => {
    const planet = {x: 0, y: 0, mu: 1000, vx: 5, vy: 0};
    const moving = orbitAround(planet, {x: 100, y: 0}, {vx: 5, vy: Math.sqrt(10)});
    const still = orbitAround({x: 0, y: 0, mu: 1000}, {x: 100, y: 0}, {vx: 0, vy: Math.sqrt(10)});
    assert.ok(Math.abs(moving.eccentricity - still.eccentricity) < 1e-9);
    assert.ok(moving.bound && Math.abs(moving.apoapsis - 100) < 1e-6);
});
