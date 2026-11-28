// The camera: zoom for the screen size, following the player, and screen shake.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Rng} Rng
 */

const REFERENCE_WIDTH = 1280;
const MIN_SCALE = 0.4;
const LOOK_AHEAD = 14;
const FOLLOW_RATE = 0.1;
const SHAKE_DECAY = 0.5;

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
