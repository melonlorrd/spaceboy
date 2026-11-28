// Supply crates: drifting, falling through wormholes and black holes, and being picked up.

import {burst, floatText, playSound, tidalDisruption} from './effects.js';
import {BLACK_HOLE_PULL, pullStrength, WORMHOLE_PULL} from './gravity.js';
import {partnerOf} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Crate} Crate
 * @typedef {import('../types.js').CrateKind} CrateKind
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Rng} Rng
 */

/** @type {CrateKind[]} */
export const CRATE_KINDS = ['durability', 'deflector', 'smg', 'laser', 'torpedo', 'bomb'];

const CRATE_SIZE = 20;
const MAX_BOMBS = 5;
const DEFLECTOR_FRAMES = 3600;
const PICKUP_SCORE = 100;

/** @param {Rng} rng */
export function randomCrateKind(rng) {
    return CRATE_KINDS[Math.floor(rng() * CRATE_KINDS.length)];
}

/**
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {CrateKind} kind
 */
export function spawnCrate(game, x, y, kind) {
    game.crates.push({x, y, w: CRATE_SIZE, h: CRATE_SIZE, kind, bob: game.rng() * Math.PI * 2, dead: false});
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateCrates(game, dt) {
    for (const crate of game.crates) {
        updateCrate(game, crate, dt);
    }
    game.crates = game.crates.filter((c) => !c.dead);
}

/**
 * Gives a crate's contents to a ship and returns the label to show.
 * @param {Ship} ship
 * @param {CrateKind} kind
 */
export function applyPickup(ship, kind) {
    if (kind === 'durability') {
        ship.maxHp += 50;
        ship.hp = ship.maxHp;
        return '+MAX HP';
    }
    if (kind === 'deflector') {
        ship.deflector = true;
        ship.deflectorTimer = DEFLECTOR_FRAMES;
        return 'DEFLECTOR ACTIVE';
    }
    if (kind === 'bomb') {
        ship.bombs = Math.min(MAX_BOMBS, ship.bombs + 2);
        return '+2 BOMBS';
    }
    equipWeapon(ship, kind);
    return kind.toUpperCase();
}

/**
 * @param {Game} game
 * @param {Crate} crate
 * @param {number} dt
 */
function updateCrate(game, crate, dt) {
    crate.bob += 0.05 * dt;
    applyWormholes(game, crate, dt);
    applyBlackHoles(game, crate, dt);
    if (!crate.dead) {
        checkPickup(game, crate);
    }
}

/**
 * @param {Game} game
 * @param {Crate} crate
 * @param {number} dt
 */
function applyWormholes(game, crate, dt) {
    for (const wh of game.wormholes) {
        const dist = distanceTo(crate, wh);
        nudge(crate, wh, dist, pullStrength(WORMHOLE_PULL.crate, dist, wh.pullRadius) * dt);
        const exit = partnerOf(game, wh);
        if (dist < wh.shadowRadius && exit.mouth) {
            crate.x = exit.x - crate.w / 2 + (game.rng() - 0.5) * 35;
            crate.y = exit.y - crate.h / 2 + (game.rng() - 0.5) * 35;
            burst(game, exit.x, exit.y, '#cfe8ff', 12, 3);
            playSound(game, 'wormholeExit');
            return;
        }
    }
}

/**
 * @param {Game} game
 * @param {Crate} crate
 * @param {number} dt
 */
function applyBlackHoles(game, crate, dt) {
    for (const bh of game.blackHoles) {
        const dist = distanceTo(crate, bh);
        nudge(crate, bh, dist, pullStrength(BLACK_HOLE_PULL.crate, dist, bh.gravityRadius) * dt);
        if (dist <= bh.shadowRadius) {
            crate.dead = true;
            tidalDisruption(game, crate.x + crate.w / 2, crate.y + crate.h / 2);
            return;
        }
    }
}

/**
 * @param {Game} game
 * @param {Crate} crate
 */
function checkPickup(game, crate) {
    const ship = game.ships.find(
        (s) => s.hp > 0 && s.x < crate.x + crate.w && s.x + s.w > crate.x && s.y < crate.y + crate.h && s.y + s.h > crate.y,
    );
    if (!ship) {
        return;
    }
    playSound(game, 'pickup');
    const label = applyPickup(ship, crate.kind);
    crate.dead = true;
    if (ship.isPlayer) {
        game.score += PICKUP_SCORE;
        floatText(game, crate.x + crate.w / 2, crate.y, label, '#3498db', 14);
    }
    burst(game, crate.x + 10, crate.y + 10, '#3498db', 10, 5);
}

/**
 * Picking up a weapon you already carry does nothing, except torpedoes, which reload into the current slot.
 * @param {Ship} ship
 * @param {import('../types.js').Weapon} weapon
 */
function equipWeapon(ship, weapon) {
    if (ship.weapons.includes(weapon)) {
        if (weapon === 'torpedo') {
            ship.weapons[ship.weaponIndex] = weapon;
        }
        return;
    }
    const empty = ship.weapons.indexOf(null);
    if (empty !== -1) {
        ship.weapons[empty] = weapon;
        ship.weaponIndex = empty;
        return;
    }
    ship.weapons[ship.weaponIndex] = weapon;
}

/**
 * @param {Crate} crate
 * @param {{x: number, y: number}} point
 */
function distanceTo(crate, point) {
    return Math.hypot(point.x - (crate.x + crate.w / 2), point.y - (crate.y + crate.h / 2));
}

/**
 * Crates have no velocity, so gravity moves them directly.
 * @param {Crate} crate
 * @param {{x: number, y: number}} point
 * @param {number} dist
 * @param {number} pull
 */
function nudge(crate, point, dist, pull) {
    if (pull === 0) {
        return;
    }
    crate.x += ((point.x - (crate.x + crate.w / 2)) / dist) * pull;
    crate.y += ((point.y - (crate.y + crate.h / 2)) / dist) * pull;
}
