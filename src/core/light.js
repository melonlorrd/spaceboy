// Starlight: which way it comes from, how bright it is, and where planets cast their shadows.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Light} Light
 * @typedef {import('../types.js').LightSource} LightSource
 */

/** The home star seen from the home planet: 5772 K, 46 px radius, 583 px away. Brightness 1 means this much light. */
const REFERENCE_POWER = (5772 ** 4 * 46 ** 2) / 583 ** 2;
/** With no star in range, light falls from the upper left, so shapes still read. */
const DEFAULT_ANGLE = (-3 * Math.PI) / 4;
/** Fraction of a planet's radius over which its shadow softens, standing in for the penumbra. */
const PENUMBRA = 0.12;
/** The cosmic microwave background. */
export const SPACE_KELVIN = 2.725;
/** Surfaces are lit by this many of the brightest stars. */
const MAX_SOURCES = 2;

/**
 * Starlight at (x, y), summed over every glowing star and dimmed where a planet stands in the way, with the two
 * brightest sources kept apart for surfaces lit from more than one side.
 * ignore is a body to leave out of the shadow test, such as the planet being lit.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {Body | null} [ignore]
 * @returns {Light}
 */
export function starlight(game, x, y, ignore = null) {
    let intensity = 0;
    let flux = 0;
    /** @type {LightSource[]} */
    const sources = [];
    for (const star of game.bodies) {
        if (star.type !== 'star' || star.heatRadius <= 0) {
            continue;
        }
        const dx = star.x - x;
        const dy = star.y - y;
        const dist = Math.max(Math.hypot(dx, dy), star.radius);
        const lit = 1 - shadowOf(game, star, x, y, ignore);
        if (lit <= 0) {
            continue;
        }
        const power = (star.temperature ** 4 * star.radius ** 2 * lit) / (dist * dist);
        intensity += power / REFERENCE_POWER;
        flux += power / 4;
        sources.push({angle: Math.atan2(dy, dx), intensity: power / REFERENCE_POWER, kelvin: star.temperature});
    }
    sources.sort((a, b) => b.intensity - a.intensity);
    return {angle: sources[0]?.angle ?? DEFAULT_ANGLE, intensity, flux, sources: sources.slice(0, MAX_SOURCES)};
}

/**
 * The temperature something with no heat of its own settles at, where it radiates as much as it absorbs from every
 * unshadowed star and the 2.7 K cosmic background: T^4 = T_cmb^4 + sum(T_star^4 R^2 / 4 d^2).
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function environmentKelvin(game, x, y) {
    return (SPACE_KELVIN ** 4 + starlight(game, x, y).flux) ** 0.25;
}

/**
 * How much of a star's light at (x, y) a planet blocks, from 0 (none) to 1 (full shadow), with a soft edge.
 * @param {Game} game
 * @param {Body} star
 * @param {number} x
 * @param {number} y
 * @param {Body | null} ignore
 */
export function shadowOf(game, star, x, y, ignore) {
    const sx = x - star.x;
    const sy = y - star.y;
    const length2 = sx * sx + sy * sy;
    if (length2 === 0) {
        return 0;
    }
    let shadow = 0;
    for (const body of game.bodies) {
        if (body.type !== 'planet' || body === ignore) {
            continue;
        }
        const along = ((body.x - star.x) * sx + (body.y - star.y) * sy) / length2;
        if (along <= 0 || along >= 1 || Math.hypot(body.x - x, body.y - y) <= body.radius) {
            continue;
        }
        const miss = Math.hypot(star.x + sx * along - body.x, star.y + sy * along - body.y);
        const edge = (body.radius * (1 + PENUMBRA) - miss) / (body.radius * PENUMBRA * 2);
        shadow = Math.max(shadow, Math.max(0, Math.min(1, edge)));
    }
    return shadow;
}
