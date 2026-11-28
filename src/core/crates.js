// Supply crates: cargo containers falling freely under gravity and through wormholes, tumbling, and being picked up.

import {burst, floatText, playSound, TEXT_INFO, tidalDisruption} from './effects.js';
import {moveBox} from './motion.js';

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
/** @type {Record<import('../types.js').Weapon, string>} */
const WEAPON_LABELS = {pistol: 'BLASTER', smg: 'REPEATER', laser: 'LASER', torpedo: 'TORPEDO'};
const TUMBLE_RATE = 0.02;

/** @param {Rng} rng */
export function randomCrateKind(rng) {
    return CRATE_KINDS[Math.floor(rng() * CRATE_KINDS.length)];
}

/**
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {CrateKind} kind
 * @param {number} [vx]
 * @param {number} [vy]
 */
export function spawnCrate(game, x, y, kind, vx = 0, vy = 0) {
    game.crates.push({x, y, vx, vy, w: CRATE_SIZE, h: CRATE_SIZE, kind, spin: game.rng() * Math.PI * 2, dead: false, throat: null});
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
 * Gives a crate's contents to a ship and returns the label to show. A repair crate also patches every subsystem.
 * @param {Ship} ship
 * @param {CrateKind} kind
 */
export function applyPickup(ship, kind) {
    if (kind === 'durability') {
        ship.maxHp += 50;
        ship.hp = ship.maxHp;
        ship.systems = {engine: 1, sensors: 1, radiators: 1, reactor: 1, weapons: 1};
        return '+MAX HP, SYSTEMS REPAIRED';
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
    return WEAPON_LABELS[kind];
}

/**
 * @param {Game} game
 * @param {Crate} crate
 * @param {number} dt
 */
function updateCrate(game, crate, dt) {
    crate.spin += TUMBLE_RATE * dt;
    const {captured, transited} = moveBox(game, crate, dt);
    if (captured) {
        crate.dead = true;
        tidalDisruption(game, crate.x + crate.w / 2, crate.y + crate.h / 2);
        return;
    }
    if (transited) {
        burst(game, crate.x + crate.w / 2, crate.y + crate.h / 2, '#cfe8ff', 12, 3);
        playSound(game, 'wormholeExit');
    }
    const cx = crate.x + crate.w / 2;
    const cy = crate.y + crate.h / 2;
    if (game.bodies.some((b) => Math.hypot(b.x - cx, b.y - cy) <= b.radius)) {
        crate.dead = true;
        burst(game, cx, cy, '#8d8a84', 8, 3);
        return;
    }
    checkPickup(game, crate);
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
        floatText(game, crate.x + crate.w / 2, crate.y, label, TEXT_INFO);
    }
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
