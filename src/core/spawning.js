// Enemies and supply crates that keep arriving around the player.

import {randomCrateKind, spawnCrate} from './crates.js';
import {centerOf, createShip} from './ship.js';
import {environmentKelvin} from './thermal.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').AiClass} AiClass
 * @typedef {import('../types.js').Rng} Rng
 */

const SPAWN_MIN_DIST = 650;
const SPAWN_EXTRA_DIST = 450;
const DESPAWN_DIST = 2200;
const KILLS_PER_EXTRA_ENEMY = 12;
const MAX_ENEMIES = 16;
const CRATE_INTERVAL_MS = 5000;
const MAX_CRATES = 5;
/** Share of assaults that carry a torpedo in their second slot. */
const ASSAULT_TORPEDO_CHANCE = 0.4;

/** @type {AiClass[]} */
const OPENING_CLASSES = ['grunt', 'grunt', 'assault', 'sniper'];

/**
 * Which enemy classes can arrive, by kills so far: snipers and more assaults join as the bounty grows.
 * @param {number} kills
 * @returns {AiClass[]}
 */
export function enemyClassesFor(kills) {
    /** @type {AiClass[]} */
    const classes = ['grunt', 'grunt', 'assault'];
    if (kills >= 6) {
        classes.push('assault', 'sniper');
    }
    if (kills >= 14) {
        classes.push('sniper', 'assault');
    }
    return classes;
}

/**
 * The most enemies allowed at once: one more per 12 kills, capped at 16.
 * @param {number} baseMax
 * @param {number} kills
 */
export function enemyCap(baseMax, kills) {
    return Math.min(baseMax + Math.floor(kills / KILLS_PER_EXTRA_ENEMY), MAX_ENEMIES);
}

/**
 * Places the opening wave of enemies around the player.
 * @param {Game} game
 */
export function spawnOpeningWave(game) {
    const player = game.ships[0];
    const count = Math.min(game.difficulty.initialEnemies, game.difficulty.maxEnemies);
    for (let i = 0; i < count; i++) {
        const at = ringPoint(game.rng, player.x, player.y);
        game.ships.push(enemy(game, at.x, at.y, choose(game.rng, OPENING_CLASSES)));
    }
}

/**
 * Drops enemies that drifted far away, then adds enemies and crates on their timers.
 * @param {Game} game
 * @param {number} deltaMs
 */
export function updateSpawning(game, deltaMs) {
    const player = game.ships[0];
    const c = centerOf(player);
    game.ships = game.ships.filter((s, i) => i === 0 || Math.hypot(s.x + s.w / 2 - c.x, s.y + s.h / 2 - c.y) <= DESPAWN_DIST);

    game.spawnTimerMs += deltaMs;
    const active = game.ships.filter((s) => !s.isPlayer && s.hp > 0).length;
    if (game.spawnTimerMs >= game.difficulty.spawnIntervalMs && active < enemyCap(game.difficulty.maxEnemies, game.kills)) {
        game.spawnTimerMs = 0;
        const at = ringPoint(game.rng, c.x, c.y);
        game.ships.push(enemy(game, at.x, at.y, choose(game.rng, enemyClassesFor(game.kills))));
    }

    game.crateTimerMs += deltaMs;
    if (game.crateTimerMs >= CRATE_INTERVAL_MS) {
        game.crateTimerMs = 0;
        if (game.crates.length < MAX_CRATES) {
            const at = ringPoint(game.rng, c.x, c.y);
            spawnCrate(game, at.x, at.y, randomCrateKind(game.rng));
        }
    }
}

/**
 * An enemy arriving at (x, y), already at the temperature of its surroundings.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {AiClass} aiClass
 */
function enemy(game, x, y, aiClass) {
    const ship = createShip(x, y, false, aiClass);
    ship.temp = environmentKelvin(game, x + ship.w / 2, y + ship.h / 2);
    if (aiClass === 'assault' && game.rng() < ASSAULT_TORPEDO_CHANCE) {
        ship.weapons = ['pistol', 'torpedo'];
    }
    return ship;
}

/**
 * A random point 650 to 1100 units from (x, y): off screen, but close enough to arrive soon.
 * @param {Rng} rng
 * @param {number} x
 * @param {number} y
 */
function ringPoint(rng, x, y) {
    const angle = rng() * Math.PI * 2;
    const dist = SPAWN_MIN_DIST + rng() * SPAWN_EXTRA_DIST;
    return {x: x + Math.cos(angle) * dist, y: y + Math.sin(angle) * dist};
}

/**
 * @template T
 * @param {Rng} rng
 * @param {T[]} list
 */
function choose(rng, list) {
    return list[Math.floor(rng() * list.length)];
}
