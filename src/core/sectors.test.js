import assert from 'node:assert/strict';
import {test} from 'node:test';

import {seededRng, testGame} from '../testing.js';
import {MU_SUN} from './gravity.js';
import {HULL_MELTING_K, heatReach, SECTOR_SIZE, sectorHash, sectorOf, updateSectors} from './sectors.js';

test('sectorHash', async (t) => {
    const cases = [
        ['origin', 0, 0, 0],
        ['negative sector', -7, -3, 2],
        ['large sector', 1e6, -1e6, 999],
        ['large salt', 3, 4, 2 ** 31],
    ];
    for (const [name, sx, sy, salt] of cases) {
        await t.test(name, () => {
            const value = sectorHash(sx, sy, salt);
            assert.ok(value >= 0 && value < 1, String(value));
            assert.equal(sectorHash(sx, sy, salt), value);
        });
    }
});

test('sectorHash spreads values evenly', () => {
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 10000; i++) {
        buckets[Math.floor(sectorHash(i % 100, Math.floor(i / 100), 7) * 10)]++;
    }
    for (const count of buckets) {
        assert.ok(count > 800 && count < 1200, `bucket count ${count}`);
    }
});

test('sectorOf', async (t) => {
    const cases = [
        ['zero', 0, 0],
        ['inside the first sector', SECTOR_SIZE - 0.001, 0],
        ['on the boundary', SECTOR_SIZE, 1],
        ['just below zero', -0.001, -1],
        ['exactly minus one sector', -SECTOR_SIZE, -1],
        ['far away', SECTOR_SIZE * 1000 + 5, 1000],
    ];
    for (const [name, coordinate, want] of cases) {
        await t.test(name, () => {
            assert.equal(sectorOf(coordinate), want);
        });
    }
});

test('the home sector has the starting system', () => {
    const game = testGame();
    const home = game.sectors.get('0,0');
    assert.ok(home);
    assert.deepEqual(
        home.bodies.map((b) => b.name),
        ['SOL PRIME', 'TERRA NOVA', 'KRONOS IX'],
    );
    assert.equal(home.wormholes[0].id, 'alpha');
    assert.equal(home.asteroids.length, 40);
    assert.equal(game.sectors.get('1,1')?.blackHoles[0].name, 'GARGANTUA SINGULARITY');
    assert.equal(game.sectors.get('1,-1')?.wormholes[0].id, 'omega');
});

test('loading keeps a 3x3 block and drops sectors more than two away', () => {
    const game = testGame();
    assert.equal(game.sectors.size, 9);
    updateSectors(game, SECTOR_SIZE * 2.5, SECTOR_SIZE * 0.5);
    const keys = [...game.sectors.keys()].sort();
    assert.ok(keys.includes('1,0') && keys.includes('3,1'));
    assert.ok(keys.includes('0,0'), 'two sectors away is kept');
    assert.ok(!keys.includes('-1,0'), 'three sectors away is dropped');

    updateSectors(game, SECTOR_SIZE * 50.5, SECTOR_SIZE * 50.5);
    assert.equal(game.sectors.size, 9);
    const expected = new Set([...game.sectors.values()].flatMap((s) => s.asteroids));
    assert.equal(game.asteroids.length, expected.size, 'unloaded asteroids are removed');
    assert.ok(game.asteroids.every((a) => expected.has(a)));
});

test('a sector looks the same when it is generated again', () => {
    const first = testGame({seed: 1});
    const second = testGame({seed: 99});
    for (const game of [first, second]) {
        updateSectors(game, SECTOR_SIZE * 7.5, SECTOR_SIZE * -4.5);
    }
    const sector = (/** @type {any} */ g) => g.sectors.get('7,-4');
    assert.deepEqual(sector(first).stars, sector(second).stars);
    assert.deepEqual(
        sector(first).bodies.map((b) => [b.name, b.x, b.y]),
        sector(second).bodies.map((b) => [b.name, b.x, b.y]),
    );
    assert.deepEqual(
        sector(first).asteroids.map((a) => [a.id, a.x, a.y, a.radius]),
        sector(second).asteroids.map((a) => [a.id, a.x, a.y, a.radius]),
    );
});

test('destroyed asteroids stay destroyed when their sector reloads', () => {
    const game = testGame();
    const target = game.sectors.get('-1,-1')?.asteroids[0];
    assert.ok(target);
    game.destroyedAsteroids.add(target.id);
    updateSectors(game, SECTOR_SIZE * 40, SECTOR_SIZE * 40);
    updateSectors(game, 0, 0);
    assert.ok(!game.asteroids.some((a) => a.id === target.id));
});

test('every generated object has finite numbers', () => {
    const game = testGame({seed: 5});
    const rng = seededRng(3);
    for (let i = 0; i < 40; i++) {
        updateSectors(game, (rng() - 0.5) * SECTOR_SIZE * 200, (rng() - 0.5) * SECTOR_SIZE * 200);
    }
    for (const obj of [...game.bodies, ...game.blackHoles, ...game.wormholes, ...game.asteroids, ...game.stars]) {
        for (const [key, value] of Object.entries(obj)) {
            if (typeof value === 'number') {
                assert.ok(Number.isFinite(value), `${key} is ${value}`);
            }
        }
    }
});

test('heatReach is where a hull settles at its melting point, (R / 2)(T / T_melt)^2', async (t) => {
    const cases = [
        ['a star at the melting point heats nothing beyond half its radius', 40, HULL_MELTING_K, 20],
        ['twice as hot reaches four times as far', 40, HULL_MELTING_K * 2, 80],
        ['the home sun', 46, 5772, 23 * (5772 / HULL_MELTING_K) ** 2],
    ];
    for (const [name, radius, kelvin, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(heatReach(radius, kelvin) - want) < 1e-9);
        });
    }
});

test('planets in generated systems orbit at the Kepler rate for their star', () => {
    const game = testGame({seed: 5});
    const rng = seededRng(4);
    for (let i = 0; i < 30; i++) {
        updateSectors(game, (rng() - 0.5) * SECTOR_SIZE * 100, (rng() - 0.5) * SECTOR_SIZE * 100);
    }
    const planets = game.bodies.filter((b) => b.type === 'planet');
    assert.ok(planets.length > 3);
    for (const planet of planets) {
        const host = game.bodies.find((b) => b.type === 'star' && b.x === planet.orbit?.cx && b.y === planet.orbit?.cy);
        assert.ok(host && planet.orbit);
        const want = Math.sqrt((host.mu + planet.mu) / planet.orbit.radius ** 3);
        assert.ok(Math.abs(Math.abs(planet.orbit.rate) - want) < 1e-12);
    }
});

/** Every binary in sectors across a stretch of the universe: pairs of masses on orbits round the same centre. */
function binaries() {
    const game = testGame();
    /** @type {{masses: (import('../types.js').Body | import('../types.js').BlackHole)[], sector: import('../types.js').Sector}[]} */
    const found = [];
    for (let sx = -12; sx <= 12; sx += 3) {
        for (let sy = -12; sy <= 12; sy += 3) {
            updateSectors(game, (sx + 0.5) * SECTOR_SIZE, (sy + 0.5) * SECTOR_SIZE);
            for (const sector of game.sectors.values()) {
                const masses = [...sector.bodies.filter((b) => b.type === 'star' && b.orbit), ...sector.blackHoles.filter((b) => b.orbit)];
                if (masses.length === 2 && !found.some((f) => f.sector.key === sector.key)) {
                    found.push({masses, sector});
                }
            }
        }
    }
    return found;
}

test('some sectors hold binaries, of two stars or a black hole and a star, circling their centre of mass', () => {
    const found = binaries();
    assert.ok(found.length > 10, `${found.length} binaries`);
    assert.ok(
        found.some((f) => f.masses.every((m) => !('rs' in m))),
        'two stars',
    );
    assert.ok(
        found.some((f) => f.masses.some((m) => 'rs' in m)),
        'a black hole and a star',
    );
    for (const {masses} of found) {
        const [a, b] = masses;
        assert.ok(a.orbit && b.orbit);
        assert.equal(a.orbit.cx, b.orbit.cx);
        assert.equal(a.orbit.rate, b.orbit.rate);
        assert.ok(Math.abs(Math.abs(a.orbit.phase - b.orbit.phase) - Math.PI) < 1e-9, 'opposite sides');
        assert.ok(Math.abs(a.mass * a.orbit.radius - b.mass * b.orbit.radius) < 1e-6, 'balanced about the centre of mass');
        const separation = a.orbit.radius + b.orbit.radius;
        assert.ok(Math.abs(Math.abs(a.orbit.rate) - Math.sqrt((MU_SUN * (a.mass + b.mass)) / separation ** 3)) < 1e-12, 'Kepler rate');
    }
});

test('asteroids in a binary sector orbit the pair as a whole, well clear of both', () => {
    // Gargantua's ring is the exception: it orbits the black hole, inside the pair.
    for (const {masses, sector} of binaries().filter((f) => f.sector.key !== '1,1')) {
        const separation = (masses[0].orbit?.radius ?? 0) + (masses[1].orbit?.radius ?? 0);
        const cx = masses[0].orbit?.cx ?? 0;
        const cy = masses[0].orbit?.cy ?? 0;
        for (const ast of sector.asteroids) {
            assert.ok(Math.hypot(ast.x - cx, ast.y - cy) >= separation * 2 - 1e-6, `${ast.id} too close`);
        }
    }
});
