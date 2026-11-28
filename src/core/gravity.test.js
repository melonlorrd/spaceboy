import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {
    advance,
    bendLight,
    C,
    circularSpeedBlackHole,
    frameDragging,
    gravityAt,
    INFLUENCE_FADE_END,
    INFLUENCE_FADE_START,
    influence,
    insideHorizon,
    MU_SUN,
    muOf,
    schwarzschildRadius,
    tidalGradient,
    WORLD_SCALE,
} from './gravity.js';

/** A game holding only the given bodies and black holes. */
function emptyGame({bodies = /** @type {any[]} */ ([]), blackHoles = /** @type {any[]} */ ([])} = {}) {
    const game = testGame();
    Object.assign(game, {bodies, blackHoles, wormholes: [], asteroids: []});
    return game;
}

/** @param {number} mass */
function star(mass, radius = 40) {
    return /** @type {any} */ ({type: 'star', x: 0, y: 0, vx: 0, vy: 0, radius, mass, mu: muOf(mass)});
}

/**
 * @param {number} mass
 * @param {number} spin
 */
function hole(mass, spin = 0) {
    const rs = schwarzschildRadius(mass);
    return /** @type {any} */ ({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        orbit: null,
        mass,
        mu: muOf(mass),
        rs,
        spin,
        shadowRadius: 2.598 * rs,
        isco: 3 * rs,
    });
}

test('schwarzschildRadius is 2GM / c^2', async (t) => {
    const cases = [
        ['no mass', 0, 0],
        ['one sun', 1, (2 * MU_SUN) / (C * C)],
        ['Gargantua', 25, (50 * MU_SUN) / (C * C)],
    ];
    for (const [name, mass, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(schwarzschildRadius(mass) - want) < 1e-12);
        });
    }
    assert.ok(Math.abs(schwarzschildRadius(25) - 20.41 * WORLD_SCALE) < 0.05, 'a 25 solar mass hole has an 80 px horizon');
});

test('gravityAt follows the inverse-square law outside a star and falls linearly inside it', async (t) => {
    const game = emptyGame({bodies: [star(1, 40)]});
    const cases = [
        ['at the surface', 40, MU_SUN / 1600],
        ['twice as far is a quarter', 80, MU_SUN / 6400],
        ['far away', 4000, MU_SUN / 16e6],
        ['half way to the centre', 20, MU_SUN / 1600 / 2],
        ['at the centre', 0, 0],
    ];
    for (const [name, dist, want] of cases) {
        await t.test(name, () => {
            const g = gravityAt(game, -dist, 0, 0, 0);
            assert.ok(Math.abs(g.x - want) < 1e-12 && Math.abs(g.y) < 1e-12, JSON.stringify(g));
        });
    }
});

test('a circular orbit closes after one Kepler period and keeps its energy', async (t) => {
    const cases = [
        ['close to the star', 1, 120],
        ['home planet distance', 1, 583],
        ['a heavy star', 12, 900],
    ];
    for (const [name, mass, r] of cases) {
        await t.test(name, () => {
            const game = emptyGame({bodies: [star(mass)]});
            const mu = muOf(mass);
            const m = {x: r, y: 0, vx: 0, vy: Math.sqrt(mu / r)};
            const energy = () => (m.vx ** 2 + m.vy ** 2) / 2 - mu / Math.hypot(m.x, m.y);
            const start = energy();
            const period = 2 * Math.PI * Math.sqrt(r ** 3 / mu);
            const frames = Math.round(period);
            for (let i = 0; i < frames; i++) {
                advance(game, m, period / frames);
            }
            assert.ok(Math.hypot(m.x - r, m.y) < r * 0.01, `ended at ${m.x}, ${m.y}`);
            assert.ok(Math.abs((energy() - start) / start) < 1e-3, 'energy drift');
        });
    }
});

test('around a black hole, orbits at 4 rs are stable and orbits inside the ISCO plunge', async (t) => {
    const cases = [
        ['stable outside the ISCO', 4, false],
        ['plunges inside the ISCO', 2.9, true],
    ];
    for (const [name, radiusInRs, plunges] of cases) {
        await t.test(name, () => {
            const bh = hole(25);
            const game = emptyGame({blackHoles: [bh]});
            const r = radiusInRs * bh.rs;
            const m = {x: r, y: 0, vx: 0, vy: circularSpeedBlackHole(bh, r) * 0.99};
            let captured = null;
            for (let i = 0; i < 3000 && !captured; i++) {
                captured = advance(game, m, 0.25);
            }
            assert.equal(captured !== null, plunges);
        });
    }
});

test('frame dragging spins up something falling straight in, in the direction of the spin', async (t) => {
    const cases = [
        ['prograde spin', 0.9],
        ['retrograde spin', -0.9],
        ['no spin', 0],
    ];
    for (const [name, spin] of cases) {
        await t.test(name, () => {
            const bh = hole(25, spin);
            const game = emptyGame({blackHoles: [bh]});
            const r0 = 60 * bh.rs;
            const m = {x: r0, y: 0, vx: 0, vy: 0};
            while (Math.hypot(m.x, m.y) > 20 * bh.rs) {
                advance(game, m, 1);
            }
            const r = Math.hypot(m.x, m.y);
            const angularMomentum = m.x * m.vy - m.y * m.vx;
            const want = (spin * C * bh.rs * bh.rs * (1 / r - 1 / r0)) / 2;
            assert.ok(Math.abs(angularMomentum - want) <= Math.abs(want) * 0.05 + 1e-9, `${angularMomentum} vs ${want}`);
        });
    }
    assert.equal(frameDragging(hole(25, 0.5), 100) * 2, frameDragging(hole(25, 1), 100));
});

test('tidalGradient is 2GM / r^3 towards the mass', async (t) => {
    const game = emptyGame({bodies: [star(1, 40)]});
    const cases = [
        ['at 100 px', 100, (2 * MU_SUN) / 1e6],
        ['at 200 px is an eighth', 200, (2 * MU_SUN) / 8e6],
        ['inside the star uses the surface', 10, (2 * MU_SUN) / 64000],
    ];
    for (const [name, dist, want] of cases) {
        await t.test(name, () => {
            const tide = tidalGradient(game, dist, 0);
            assert.ok(Math.abs(tide.gradient - want) < 1e-12);
            assert.ok(Math.abs(Math.abs(tide.angle) - Math.PI) < 1e-12, 'points back at the star');
        });
    }
});

test('light passing a black hole is deflected by 2 rs / b plus the second-order term (15 pi / 16)(rs / b)^2', async (t) => {
    for (const b of [50, 100, 200]) {
        await t.test(`b = ${b} rs`, () => {
            const bh = hole(25);
            const game = emptyGame({blackHoles: [bh]});
            const at = {x: -b * bh.rs * 200, y: b * bh.rs};
            const dir = {x: 1, y: 0};
            const ds = bh.rs;
            while (at.x < b * bh.rs * 200) {
                bendLight(game, at, dir, ds);
                at.x += dir.x * ds;
                at.y += dir.y * ds;
            }
            const deflection = -Math.atan2(dir.y, dir.x);
            const want = 2 / b + (15 * Math.PI) / 16 / (b * b);
            assert.ok(Math.abs(deflection - want) < want * 0.005, `${deflection} vs ${want}`);
        });
    }
});

test('light is captured inside the critical impact parameter 3 sqrt(3) / 2 rs and escapes outside it', async (t) => {
    const cases = [
        ['head on', 0, true],
        ['just inside', 2.55, true],
        ['just outside', 2.65, false],
        ['well outside', 4, false],
    ];
    for (const [name, bInRs, captured] of cases) {
        await t.test(name, () => {
            const bh = hole(25);
            const game = emptyGame({blackHoles: [bh]});
            const at = {x: -40 * bh.rs, y: bInRs * bh.rs};
            const dir = {x: 1, y: 0};
            let fell = false;
            for (let i = 0; i < 40000 && Math.hypot(at.x, at.y) < 50 * bh.rs; i++) {
                const ds = Math.max(0.01, 0.02 * (Math.hypot(at.x, at.y) - bh.rs));
                bendLight(game, at, dir, ds);
                at.x += dir.x * ds;
                at.y += dir.y * ds;
                if (insideHorizon(game, at.x, at.y)) {
                    fell = true;
                    break;
                }
            }
            assert.equal(fell, captured);
        });
    }
});

test('nothing skips over a horizon, however fast it moves', async (t) => {
    for (const speed of [5, 50, 500, 5000]) {
        await t.test(`${speed} px per frame`, () => {
            const bh = hole(25);
            const game = emptyGame({blackHoles: [bh]});
            const m = {x: -3 * bh.rs, y: 0, vx: speed, vy: 0};
            let captured = null;
            for (let i = 0; i < 10 && !captured; i++) {
                captured = advance(game, m, 1);
            }
            assert.equal(captured, bh);
        });
    }
});

test('influence keeps a mass at full pull inside its sphere of influence and fades it to nothing beyond', async (t) => {
    const cases = [
        ['close in', 0, 1],
        ['at the fade start', INFLUENCE_FADE_START, 1],
        ['half way', (INFLUENCE_FADE_START + INFLUENCE_FADE_END) / 2, 0.5],
        ['at the fade end', INFLUENCE_FADE_END, 0],
        ['far away', INFLUENCE_FADE_END * 3, 0],
    ];
    for (const [name, r, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(influence(r) - want) < 1e-9);
        });
    }
});
