// Solid obstacles: asteroids and the surfaces of stars and planets.

/** @typedef {import('../types.js').Game} Game */

/**
 * Whether a w by h box at (x, y) overlaps an asteroid or a star or planet, treating the box as a circle.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
export function hitsObstacle(game, x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.max(w, h) / 2;
    for (const ast of game.asteroids) {
        if (!ast.dead && Math.hypot(cx - ast.x, cy - ast.y) < r + ast.radius - 2) {
            return true;
        }
    }
    for (const body of game.bodies) {
        if (Math.hypot(cx - body.x, cy - body.y) < r + body.radius * 0.85) {
            return true;
        }
    }
    return false;
}
