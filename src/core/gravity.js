// Gravity and light: Newton for stars and planets, Paczyński–Wiita and weak-field frame dragging for black holes, and a Verlet integrator.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Vec} Vec
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {{x: number, y: number, vx: number, vy: number}} Mover
 */

/**
 * How big the universe is drawn around Spaceboy: every celestial length is this many times its original size. Gravity
 * grows as its cube and light speed in proportion, so orbits keep their periods, and temperatures, tides and clocks
 * read the same at the same place in a system.
 */
export const WORLD_SCALE = 4;
/** GM of one solar mass in px^3 per frame^2, chosen so the home planet orbits in about half a minute. */
export const MU_SUN = 2000 * WORLD_SCALE ** 3;
/** The speed of light in px per frame, chosen so a 25 solar mass black hole has an 80 px horizon. */
export const C = 70 * WORLD_SCALE;
/**
 * A mass's sphere of influence: its pull fades out between these distances. Real stars are light years apart and a
 * neighbour's pull falls on a star and its planets alike; here stars sit a sector apart on fixed positions, so without
 * this a neighbour would drag a whole system's orbits apart.
 */
export const INFLUENCE_FADE_START = 1200 * WORLD_SCALE;
export const INFLUENCE_FADE_END = 1700 * WORLD_SCALE;

const ETA = 0.05;
const MAX_SUBSTEPS = 64;
const CLEARANCE_FRACTION = 0.2;
const MIN_GAP = 0.05;
const MIN_CLOCK_RATE = 0.01;
/** A spectator feels a black hole's pull ease off inside this many horizon radii. */
const SOFT_CORE = 1.5;

/** @param {number} mass in solar masses */
export function muOf(mass) {
    return MU_SUN * mass;
}

/**
 * The Schwarzschild radius 2GM/c^2 of a mass in solar masses, in px.
 * @param {number} mass
 */
export function schwarzschildRadius(mass) {
    return (2 * muOf(mass)) / (C * C);
}

/**
 * Gravitational acceleration on a test particle at (x, y) moving at (vx, vy), and the shortest local dynamical time.
 * soft is for a spectator, who falls through a black hole instead of into it.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} vx
 * @param {number} vy
 * @param {boolean} [soft]
 */
export function gravityAt(game, x, y, vx, vy, soft = false) {
    let ax = 0;
    let ay = 0;
    let dynTime = Infinity;
    for (const body of game.bodies) {
        const dx = body.x - x;
        const dy = body.y - y;
        const r = Math.hypot(dx, dy);
        if (r === 0) {
            continue;
        }
        // Inside a uniform sphere the pull falls linearly to zero at the centre.
        const a = (r >= body.radius ? body.mu / (r * r) : (body.mu * r) / body.radius ** 3) * influence(r);
        ax += (dx / r) * a;
        ay += (dy / r) * a;
        const reach = Math.max(r, body.radius);
        dynTime = Math.min(dynTime, Math.sqrt(reach ** 3 / body.mu));
    }
    for (const bh of game.blackHoles) {
        const dx = bh.x - x;
        const dy = bh.y - y;
        const r = Math.hypot(dx, dy);
        if (r === 0) {
            continue;
        }
        const gap = Math.max(r - bh.rs, bh.rs * MIN_GAP);
        // A spectator falls through: inside SOFT_CORE horizons the pull eases linearly to nothing at the centre.
        const core = bh.rs * SOFT_CORE;
        const a = soft && r < core ? (bh.mu / (core - bh.rs) ** 2) * (r / core) : (bh.mu / (gap * gap)) * influence(r);
        const omega = frameDragging(bh, r) * influence(r);
        ax += (dx / r) * a + omega * (vy - bh.vy);
        ay += (dy / r) * a - omega * (vx - bh.vx);
        dynTime = Math.min(dynTime, Math.sqrt((gap * gap * r) / bh.mu));
    }
    return {x: ax, y: ay, dynTime};
}

/**
 * How much of a mass's pull reaches distance r: all of it within its sphere of influence, fading smoothly to none.
 * @param {number} r
 */
export function influence(r) {
    if (r <= INFLUENCE_FADE_START) {
        return 1;
    }
    if (r >= INFLUENCE_FADE_END) {
        return 0;
    }
    const t = (r - INFLUENCE_FADE_START) / (INFLUENCE_FADE_END - INFLUENCE_FADE_START);
    return 1 - t * t * (3 - 2 * t);
}

/**
 * The Lense–Thirring angular velocity 2GJ/(c^2 r^3) = spin c rs^2 / (2 r^3), signed by the spin direction.
 * @param {BlackHole} bh
 * @param {number} r
 */
export function frameDragging(bh, r) {
    return (bh.spin * C * bh.rs * bh.rs) / (2 * r * r * r);
}

/**
 * Speed of a circular orbit at radius r around a black hole under the Paczyński–Wiita potential.
 * @param {BlackHole} bh
 * @param {number} r
 */
export function circularSpeedBlackHole(bh, r) {
    return Math.sqrt(bh.mu * r) / (r - bh.rs);
}

/**
 * Moves a test particle by dt frames under gravity plus an extra acceleration, with velocity Verlet. Substeps shrink to
 * resolve the local dynamical time and to never cover more than a fifth of the gap to a horizon. Returns the black hole
 * whose horizon it crossed, if any.
 * @param {Game} game
 * @param {Mover} m
 * @param {number} dt
 * @param {Vec} [extra]
 * @param {boolean} [soft] a spectator: soft black hole cores and no horizon to cross
 * @returns {BlackHole | null}
 */
export function advance(game, m, dt, extra = {x: 0, y: 0}, soft = false) {
    let g = gravityAt(game, m.x, m.y, m.vx, m.vy, soft);
    let remaining = dt;
    for (let i = 1; remaining > 0; i++) {
        const speed = Math.hypot(m.vx, m.vy);
        const clearance = soft ? Infinity : horizonClearance(game, m.x, m.y);
        const h =
            i >= MAX_SUBSTEPS
                ? remaining
                : Math.min(remaining, Math.max(dt / MAX_SUBSTEPS, Math.min(ETA * g.dynTime, (CLEARANCE_FRACTION * clearance) / speed)));
        const fromX = m.x;
        const fromY = m.y;
        m.vx += (g.x + extra.x) * (h / 2);
        m.vy += (g.y + extra.y) * (h / 2);
        m.x += m.vx * h;
        m.y += m.vy * h;
        const captured = soft ? null : segmentIntoHorizon(game, fromX, fromY, m.x, m.y);
        if (captured) {
            return captured;
        }
        g = gravityAt(game, m.x, m.y, m.vx, m.vy, soft);
        m.vx += (g.x + extra.x) * (h / 2);
        m.vy += (g.y + extra.y) * (h / 2);
        remaining -= h;
    }
    return null;
}

/**
 * Distance to the nearest event horizon, or Infinity with no black hole loaded.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
function horizonClearance(game, x, y) {
    let clearance = Infinity;
    for (const bh of game.blackHoles) {
        clearance = Math.min(clearance, Math.hypot(bh.x - x, bh.y - y) - bh.rs);
    }
    return clearance;
}

/**
 * The black hole whose horizon the straight step from (x0, y0) to (x1, y1) touches, so a fast step cannot skip over it.
 * @param {Game} game
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 */
function segmentIntoHorizon(game, x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length2 = dx * dx + dy * dy;
    for (const bh of game.blackHoles) {
        const along = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((bh.x - x0) * dx + (bh.y - y0) * dy) / length2));
        if (Math.hypot(x0 + dx * along - bh.x, y0 + dy * along - bh.y) < bh.rs) {
            return bh;
        }
    }
    return null;
}

/**
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function insideHorizon(game, x, y) {
    return game.blackHoles.find((bh) => Math.hypot(bh.x - x, bh.y - y) < bh.rs) ?? null;
}

/**
 * The strongest tidal gradient at (x, y): the stretch per px of length, d(GM/r^2)/dr = 2GM/r^3, and the
 * direction to the mass causing it. Black holes use the Paczyński–Wiita gradient 2GM/(r - rs)^3.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function tidalGradient(game, x, y) {
    let gradient = 0;
    let angle = 0;
    const consider = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {number} */ value) => {
        if (value > gradient) {
            gradient = value;
            angle = Math.atan2(dy, dx);
        }
    };
    for (const body of game.bodies) {
        const dx = body.x - x;
        const dy = body.y - y;
        const r = Math.max(Math.hypot(dx, dy), body.radius);
        consider(dx, dy, ((2 * body.mu) / r ** 3) * influence(r));
    }
    for (const bh of game.blackHoles) {
        const dx = bh.x - x;
        const dy = bh.y - y;
        const gap = Math.max(Math.hypot(dx, dy) - bh.rs, bh.rs * MIN_GAP);
        consider(dx, dy, ((2 * bh.mu) / gap ** 3) * influence(Math.hypot(dx, dy)));
    }
    return {gradient, angle};
}

/**
 * How fast a clock at (x, y) moving at (vx, vy) ticks against a clock far away, sqrt(1 - sum(rs / r) - v^2 / c^2)
 * (weak-field superposition, exact for a single static mass), and the blueshift 1 / sqrt(1 - sum(rs / r)) of light
 * arriving from far away as seen by an observer holding still there.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} vx
 * @param {number} vy
 */
export function clocks(game, x, y, vx, vy) {
    let potential = 0;
    for (const body of game.bodies) {
        potential += (2 * body.mu) / (C * C * Math.max(Math.hypot(body.x - x, body.y - y), body.radius));
    }
    for (const bh of game.blackHoles) {
        potential += bh.rs / Math.max(Math.hypot(bh.x - x, bh.y - y), bh.rs);
    }
    const still = Math.max(MIN_CLOCK_RATE ** 2, 1 - potential);
    return {
        rate: Math.sqrt(Math.max(MIN_CLOCK_RATE ** 2, still - (vx * vx + vy * vy) / (C * C))),
        blueshift: 1 / Math.sqrt(still),
    };
}

/**
 * Turns a light ray's unit direction by one step of length ds. For each mass this is the exact Schwarzschild
 * photon orbit u'' + u = (3/2) rs u^2, written as the acceleration -(3/2) rs b^2 r / r^5 with b the impact parameter.
 * @param {Game} game
 * @param {Vec} at
 * @param {Vec} dir unit vector, updated in place
 * @param {number} ds
 */
export function bendLight(game, at, dir, ds) {
    let ax = 0;
    let ay = 0;
    const add = (/** @type {number} */ mx, /** @type {number} */ my, /** @type {number} */ rs) => {
        const dx = at.x - mx;
        const dy = at.y - my;
        const r2 = dx * dx + dy * dy;
        if (r2 === 0) {
            return;
        }
        const b = dx * dir.y - dy * dir.x;
        const k = (-1.5 * rs * b * b) / (r2 * r2 * Math.sqrt(r2));
        ax += k * dx;
        ay += k * dy;
    };
    for (const body of game.bodies) {
        add(body.x, body.y, (2 * body.mu) / (C * C));
    }
    for (const bh of game.blackHoles) {
        add(bh.x, bh.y, bh.rs);
    }
    dir.x += ax * ds;
    dir.y += ay * ds;
    const length = Math.hypot(dir.x, dir.y) || 1;
    dir.x /= length;
    dir.y /= length;
}
