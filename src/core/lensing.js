// Gravitational lensing of background stars: the thin-lens images of a point source behind a mass or a wormhole mouth.

import {C, WORLD_SCALE} from './gravity.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').LensImage} LensImage
 * @typedef {{x: number, y: number, hide: number, deflection: (b: number) => number}} Lens
 */

/** The effective lens distance D_l D_ls / D_s in px: a viewing choice that sets how large lensing looks on screen. */
export const LENS_DISTANCE = 1500 * WORLD_SCALE;

const BISECTION_STEPS = 50;
const MAX_ARC = Math.PI / 2;
const MIN_SHIFT = 0.1;
const MIN_MAGNIFICATION = 0.05;

/**
 * Every lens in the loaded universe. Masses deflect light by 2 rs / b; an Ellis throat by pi b0^2 / (4 b^2).
 * hide is the radius inside which an image is not seen: a black hole's shadow, a star's disc or a throat.
 * @param {Game} game
 * @returns {Lens[]}
 */
export function lensesOf(game) {
    /** @type {Lens[]} */
    const lenses = [];
    for (const bh of game.blackHoles) {
        lenses.push({x: bh.x, y: bh.y, hide: bh.shadowRadius, deflection: (b) => (2 * bh.rs) / b});
    }
    for (const body of game.bodies) {
        const rs = (2 * body.mu) / (C * C);
        lenses.push({x: body.x, y: body.y, hide: body.radius, deflection: (b) => (2 * rs) / b});
    }
    for (const wh of game.wormholes) {
        const b0 = wh.throatRadius;
        lenses.push({x: wh.x, y: wh.y, hide: b0, deflection: (b) => (Math.PI * b0 * b0) / (4 * b * b)});
    }
    return lenses;
}

/**
 * The images of a background point of light at (x, y) with apparent size, lensed by the strongest lens nearby.
 * A source behind a lens shows two images on opposite sides; each is stretched tangentially by theta / beta and
 * squeezed radially by d(theta) / d(beta), and keeps its surface brightness.
 * @param {Lens[]} lenses
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @returns {LensImage[]}
 */
export function lensImages(lenses, x, y, size) {
    const lens = strongestLens(lenses, x, y);
    if (!lens) {
        return [{x, y, tangential: 1, radial: 1, angle: 0}];
    }
    const dx = x - lens.x;
    const dy = y - lens.y;
    const beta = Math.max(Math.hypot(dx, dy), 1e-6);
    const ux = dx / beta;
    const uy = dy / beta;
    const pull = (/** @type {number} */ theta) => LENS_DISTANCE * lens.deflection(theta);

    /** @type {LensImage[]} */
    const images = [];
    const outer = bisect((theta) => theta - pull(theta) - beta, beta, beta + pull(beta));
    const inner = bisect((theta) => pull(theta) - theta - beta, 1e-6, innerBound(pull, beta));
    for (const [theta, side] of /** @type {const} */ ([
        [outer, 1],
        [inner, -1],
    ])) {
        const tangential = Math.min(theta / beta, (MAX_ARC * theta) / size);
        const slope = 1 - (LENS_DISTANCE * (lens.deflection(theta * 1.001) - lens.deflection(theta))) / (theta * 0.001);
        if (theta <= lens.hide || tangential / slope < MIN_MAGNIFICATION) {
            continue;
        }
        images.push({
            x: lens.x + ux * theta * side,
            y: lens.y + uy * theta * side,
            tangential,
            radial: 1 / slope,
            angle: Math.atan2(uy, ux) + Math.PI / 2,
        });
    }
    return images;
}

/**
 * The lens that moves this point the most, judged by its deflection at the point's distance.
 * @param {Lens[]} lenses
 * @param {number} x
 * @param {number} y
 */
function strongestLens(lenses, x, y) {
    let best = null;
    let bestShift = MIN_SHIFT;
    for (const lens of lenses) {
        const b = Math.max(Math.hypot(x - lens.x, y - lens.y), lens.hide);
        const shift = LENS_DISTANCE * lens.deflection(b);
        if (shift > bestShift) {
            bestShift = shift;
            best = lens;
        }
    }
    return best;
}

/**
 * An upper bound for the counter-image, where the lens can no longer bend light back across.
 * @param {(theta: number) => number} pull
 * @param {number} beta
 */
function innerBound(pull, beta) {
    let hi = 1;
    while (pull(hi) - hi - beta > 0) {
        hi *= 2;
    }
    return hi;
}

/**
 * The root of an increasing or decreasing function between lo and hi.
 * @param {(t: number) => number} f
 * @param {number} lo
 * @param {number} hi
 */
function bisect(f, lo, hi) {
    const rising = f(hi) > f(lo);
    for (let i = 0; i < BISECTION_STEPS; i++) {
        const mid = (lo + hi) / 2;
        if (f(mid) > 0 === rising) {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    return (lo + hi) / 2;
}
