// Pull and swirl strengths for every kind of attractor, tuned per kind of object being pulled.

/** @typedef {import('../types.js').Vec} Vec */

/**
 * How strongly an attractor pulls, as a function of normalised distance n = dist / radius:
 * ((1 - n) * linear + inverse / (n * n + soften)) * scale, with n clamped to at least minNorm.
 * @typedef {{minNorm: number, linear: number, inverse: number, soften: number, scale: number}} PullProfile
 *
 * Tangential frame-dragging speed: swirl / (n + offset) * scale.
 * @typedef {{swirl: number, offset: number, scale: number}} SwirlProfile
 */

/** @type {Record<'ship' | 'asteroid' | 'crate' | 'bullet' | 'debris', PullProfile>} */
export const BLACK_HOLE_PULL = {
    ship: {minNorm: 0.06, linear: 0.75, inverse: 0.12, soften: 0.18, scale: 0.95},
    asteroid: {minNorm: 0.06, linear: 0.75, inverse: 0.12, soften: 0.18, scale: 0.95},
    crate: {minNorm: 0.06, linear: 0.75, inverse: 0.12, soften: 0.18, scale: 0.95},
    bullet: {minNorm: 0.06, linear: 1.8, inverse: 0.6, soften: 0.1, scale: 2.8},
    debris: {minNorm: 0.05, linear: 0.95, inverse: 0.2, soften: 0.15, scale: 1},
};

/** @type {Record<'ship' | 'asteroid' | 'bullet' | 'debris', SwirlProfile>} */
export const BLACK_HOLE_SWIRL = {
    ship: {swirl: 0.55, offset: 0.35, scale: 0.85},
    asteroid: {swirl: 0.55, offset: 0.35, scale: 0.85},
    bullet: {swirl: 1.6, offset: 0.18, scale: 2},
    debris: {swirl: 0.6, offset: 0.25, scale: 1},
};

/** @type {Record<'ship' | 'asteroid' | 'crate' | 'bullet' | 'debris', PullProfile>} */
export const WORMHOLE_PULL = {
    ship: {minNorm: 0.15, linear: 0.45, inverse: 0, soften: 1, scale: 1},
    asteroid: {minNorm: 0.08, linear: 1.1, inverse: 0.3, soften: 0.15, scale: 1},
    crate: {minNorm: 0.1, linear: 0.9, inverse: 0.35, soften: 0.18, scale: 1.2},
    bullet: {minNorm: 0.12, linear: 1.5, inverse: 0, soften: 1, scale: 1},
    debris: {minNorm: 0, linear: 0.8, inverse: 0, soften: 1, scale: 1},
};

/** @type {Record<'ship' | 'asteroid', {star: PullProfile, planet: PullProfile}>} */
export const BODY_PULL = {
    ship: {
        star: {minNorm: 0.08, linear: 0.55, inverse: 0.07, soften: 0.12, scale: 1},
        planet: {minNorm: 0.08, linear: 0.38, inverse: 0, soften: 1, scale: 1},
    },
    asteroid: {
        star: {minNorm: 0.1, linear: 0.45, inverse: 0.05, soften: 0.1, scale: 1},
        planet: {minNorm: 0.1, linear: 0.3, inverse: 0, soften: 1, scale: 1},
    },
};

/**
 * Per-frame pull towards an attractor at distance dist with reach radius, or 0 outside its reach.
 * @param {PullProfile} profile
 * @param {number} dist
 * @param {number} radius
 */
export function pullStrength(profile, dist, radius) {
    if (dist >= radius || dist <= 1) {
        return 0;
    }
    const n = Math.max(profile.minNorm, dist / radius);
    const inverse = profile.inverse === 0 ? 0 : profile.inverse / (n * n + profile.soften);
    return ((1 - n) * profile.linear + inverse) * profile.scale;
}

/**
 * Per-frame tangential speed from frame dragging, using the same clamped normalised distance as the pull.
 * @param {SwirlProfile} swirl
 * @param {PullProfile} pull
 * @param {number} dist
 * @param {number} radius
 */
export function swirlStrength(swirl, pull, dist, radius) {
    if (dist >= radius || dist <= 1) {
        return 0;
    }
    const n = Math.max(pull.minNorm, dist / radius);
    return (swirl.swirl / (n + swirl.offset)) * swirl.scale;
}

/**
 * Adds a pull of the given strength towards (tx, ty) and an optional swirl around it to a velocity.
 * @param {{vx: number, vy: number}} mover
 * @param {Vec} from
 * @param {Vec} to
 * @param {number} pull
 * @param {number} swirl signed by the black hole's spin
 */
export function accelerateTowards(mover, from, to, pull, swirl = 0) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) {
        return;
    }
    const nx = dx / dist;
    const ny = dy / dist;
    mover.vx += nx * pull - ny * swirl;
    mover.vy += ny * pull + nx * swirl;
}
