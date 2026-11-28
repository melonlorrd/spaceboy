// What the radar shows: everything in range as offsets from the player; enemies where their light or echo left them.

import {detectionRange, heatRange, lightDelay, RADAR_RANGE, seenAt, sensorRange} from './sensors.js';
import {centerOf} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Blip} Blip
 * @typedef {import('../types.js').SensorView} SensorView
 */

export {RADAR_RANGE};

const SWEEP_SPEED = 0.03;
/** Sensors below this health start to show noise: jittered blips and dropouts. */
const NOISY_SENSORS = 0.7;
const MAX_JITTER = 90;

/**
 * Radar blips in drawing order: black holes, stars and planets, wormholes, asteroids, crates, then enemies.
 * @param {Game} game
 * @returns {Blip[]}
 */
export function radarBlips(game) {
    const player = game.ships[0];
    const c = centerOf(player);
    const range = sensorRange(player);
    const noise = sensorNoise(player.systems.sensors);
    /** @type {Blip[]} */
    const blips = [];
    const add = (/** @type {Blip['kind']} */ kind, /** @type {number} */ x, /** @type {number} */ y, color = '', vx = 0, vy = 0) => {
        const dx = x - c.x;
        const dy = y - c.y;
        if (Math.hypot(dx, dy) < range) {
            blips.push({kind, dx, dy, vx, vy, color});
        }
    };
    for (const bh of game.blackHoles) {
        add('blackHole', bh.x, bh.y, '', bh.vx, bh.vy);
    }
    for (const body of game.bodies) {
        add(body.type, body.x, body.y, body.color, body.vx, body.vy);
    }
    for (const wh of game.wormholes) {
        add('wormhole', wh.x, wh.y);
    }
    if (player.activeSensors) {
        for (const ast of game.asteroids) {
            if (!ast.dead) {
                add('asteroid', ast.x, ast.y, '', ast.vx, ast.vy);
            }
        }
        for (const crate of game.crates) {
            add('crate', crate.x, crate.y, '', crate.vx, crate.vy);
        }
    }
    game.ships.slice(1).forEach((ship, i) => {
        const now = centerOf(ship);
        const dist = Math.hypot(now.x - c.x, now.y - c.y);
        if (ship.hp <= 0 || !(player.activeSensors || dist < heatRange(ship))) {
            return;
        }
        const seen = seenAt(ship.track, game.time - lightDelay(dist, player.activeSensors)) ?? {...now, vx: ship.vx, vy: ship.vy};
        const hash = jitterHash(i, Math.floor(game.time / 20));
        if (noise > 0 && hash.drop < noise * 0.5) {
            return;
        }
        add('enemy', seen.x + hash.x * noise * MAX_JITTER, seen.y + hash.y * noise * MAX_JITTER, '', seen.vx, seen.vy);
    });
    return blips;
}

/**
 * What the radar shows besides the blips.
 * @param {Game} game
 * @returns {SensorView}
 */
export function sensorView(game) {
    const player = game.ships[0];
    return {
        range: sensorRange(player),
        active: player.activeSensors,
        signature: detectionRange(player),
        noise: sensorNoise(player.systems.sensors),
    };
}

/**
 * How noisy a sensor set of a given health is, from 0 (clean) to 1.
 * @param {number} health
 */
export function sensorNoise(health) {
    return Math.max(0, (NOISY_SENSORS - health) / NOISY_SENSORS);
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateRadarSweep(game, dt) {
    game.radarSweep = (game.radarSweep + SWEEP_SPEED * dt) % (Math.PI * 2);
}

/**
 * A repeatable pseudo-random offset and dropout roll for blip i at a moment, so noise does not need the game's rng.
 * @param {number} i
 * @param {number} moment
 */
function jitterHash(i, moment) {
    let h = Math.imul(i + 1, 2654435761) ^ Math.imul(moment + 7, 40503);
    const next = () => {
        h = Math.imul(h ^ (h >>> 15), 2246822519);
        h = Math.imul(h ^ (h >>> 13), 3266489917);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
    return {x: next() * 2 - 1, y: next() * 2 - 1, drop: next()};
}
