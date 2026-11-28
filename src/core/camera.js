// The camera: zoom for the screen size, following the player, screen shake, exposure, and how the sky shifts with
// the player's speed.

import {C} from './gravity.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Rng} Rng
 */

const REFERENCE_WIDTH = 1280;
const MIN_SCALE = 0.4;
const LOOK_AHEAD = 14;
const FOLLOW_RATE = 0.1;
const SHAKE_DECAY = 0.5;
/** Screen pixels per radian of sky, so the shift reads on screen: a 0.1 c drift tilts the sky about 150 px. */
const SKY_PX_PER_RADIAN = 1500;
/** The sky is painted this far beyond the screen on each side, so the furthest it can shift never shows an edge. */
export const MAX_SKY_SHIFT = 300;
/** How strongly a bright star in the scene stops the exposure down, and the faintest the background may get. */
const GLARE = 40;
const MIN_EXPOSURE = 0.05;

/**
 * Zooms out on narrow screens so phones see more of the world, for example 0.5 at 640 pixels wide.
 * @param {number} width
 */
export function viewScale(width) {
    return Math.max(MIN_SCALE, Math.min(1, width / REFERENCE_WIDTH));
}

/**
 * Eases the camera towards a point ahead of the player in the direction of travel.
 * @param {Game} game
 * @param {number} dt
 */
export function followPlayer(game, dt) {
    const p = game.ships[0];
    const {width, height, scale} = game.view;
    const targetX = p.x + p.w / 2 + p.vx * LOOK_AHEAD - width / scale / 2;
    const targetY = p.y + p.h / 2 + p.vy * LOOK_AHEAD - height / scale / 2;
    const rate = Math.min(1, FOLLOW_RATE * dt);
    game.camera.x += (targetX - game.camera.x) * rate;
    game.camera.y += (targetY - game.camera.y) * rate;
}

/**
 * Picks this frame's random shake offset and lets the shake die down.
 * @param {Game} game
 * @param {number} dt
 */
export function updateShake(game, dt) {
    game.shakeOffset = {x: (game.rng() - 0.5) * game.shake, y: (game.rng() - 0.5) * game.shake};
    if (game.shake > 0) {
        game.shake = Math.max(0, game.shake - SHAKE_DECAY * dt);
    }
}

/**
 * The world point at the middle of the screen.
 * @param {Game} game
 */
export function viewCenter(game) {
    return {x: game.camera.x + game.view.width / game.view.scale / 2, y: game.camera.y + game.view.height / game.view.scale / 2};
}

/**
 * Converts a screen pixel to world coordinates.
 * @param {Game} game
 * @param {number} sx
 * @param {number} sy
 */
export function screenToWorld(game, sx, sy) {
    return {x: sx / game.view.scale + game.camera.x, y: sy / game.view.scale + game.camera.y};
}

/**
 * How exposed the camera is for faint things such as background stars: 1 in the dark, falling as bright stars come
 * close to the middle of the view, the way stars vanish from photographs taken in daylight. Each star counts by its
 * apparent brightness, (T / 5772 K)^4 (R / d)^2.
 * @param {Game} game
 */
export function skyExposure(game) {
    const c = viewCenter(game);
    let glare = 0;
    for (const body of game.bodies) {
        if (body.type === 'star' && body.heatRadius > 0) {
            const d = Math.max(Math.hypot(body.x - c.x, body.y - c.y), body.radius);
            glare += (body.temperature / 5772) ** 4 * (body.radius / d) ** 2;
        }
    }
    return Math.max(MIN_EXPOSURE, 1 / (1 + GLARE * glare));
}

/**
 * The aberration of light: moving at speed beta (as a fraction of c), every distant star appears tipped towards the
 * direction of travel. Looking down on the plane of motion, the sky straight below is tipped by asin(beta). Returns
 * that shift on screen, capped so the painted sky never runs out, with beta and the direction of travel for the
 * Doppler tint: bluer and brighter ahead, redder and dimmer behind.
 * @param {Game} game
 */
export function aberration(game) {
    const p = game.ships[0];
    const speed = Math.hypot(p.vx, p.vy);
    const beta = Math.min(0.99, speed / C);
    if (speed === 0) {
        return {x: 0, y: 0, beta: 0, angle: 0};
    }
    const shift = Math.min(MAX_SKY_SHIFT, Math.asin(beta) * SKY_PX_PER_RADIAN);
    return {x: (p.vx / speed) * shift, y: (p.vy / speed) * shift, beta, angle: Math.atan2(p.vy, p.vx)};
}
