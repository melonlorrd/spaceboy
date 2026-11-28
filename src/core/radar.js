// What the radar shows: everything within scanning range, as offsets from the player.

import {centerOf} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Blip} Blip
 */

export const RADAR_RANGE = 2600;

const SWEEP_SPEED = 0.03;

/**
 * Radar blips in drawing order: black holes, stars and planets, wormholes, asteroids, crates, then enemies.
 * @param {Game} game
 * @returns {Blip[]}
 */
export function radarBlips(game) {
    const c = centerOf(game.ships[0]);
    /** @type {Blip[]} */
    const blips = [];
    const add = (/** @type {Blip['kind']} */ kind, /** @type {number} */ x, /** @type {number} */ y, color = '') => {
        const dx = x - c.x;
        const dy = y - c.y;
        if (Math.hypot(dx, dy) < RADAR_RANGE) {
            blips.push({kind, dx, dy, color});
        }
    };
    for (const bh of game.blackHoles) {
        add('blackHole', bh.x, bh.y);
    }
    for (const body of game.bodies) {
        add(body.type, body.x, body.y, body.color);
    }
    for (const wh of game.wormholes) {
        add('wormhole', wh.x, wh.y);
    }
    for (const ast of game.asteroids) {
        if (!ast.dead) {
            add('asteroid', ast.x, ast.y);
        }
    }
    for (const crate of game.crates) {
        add('crate', crate.x, crate.y);
    }
    for (const ship of game.ships.slice(1)) {
        if (ship.hp > 0) {
            add('enemy', ship.x + ship.w / 2, ship.y + ship.h / 2);
        }
    }
    return blips;
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateRadarSweep(game, dt) {
    game.radarSweep = (game.radarSweep + SWEEP_SPEED * dt) % (Math.PI * 2);
}
