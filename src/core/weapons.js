// Weapons: the bent laser beam, guided torpedoes and switching between them. Every shot warms the hull.

import {damageAsteroid} from './asteroids.js';
import {hitsObstacle} from './collision.js';
import {burst, playSound} from './effects.js';
import {bendLight, insideHorizon} from './gravity.js';
import {spawnBullet} from './projectiles.js';
import {HULL_MELTING_K} from './sectors.js';
import {centerOf, damageShip, hitDamage, isShielded} from './ship.js';
import {LASER_HEAT_LIMIT, LASER_HEAT_RESET} from './thermal.js';
import {enterThroat, mouthAt, partnerOf, stepThroat} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Controls} Controls
 * @typedef {import('../types.js').Vec} Vec
 */

const MUZZLE_DIST = 28;
const SWAP_COOLDOWN = 15;
const LASER_RANGE = 1200;
const LASER_STEP_LENGTH = 8;
const LASER_MAX_STEPS = 2000;
/** Hull points one laser pulse burns into a target within its focal range; beyond it the spot spreads by diffraction. */
export const LASER_PULSE_DAMAGE = 18;
export const LASER_FOCUS = 350;
/** A deflector shield scatters this much of a pulse away. */
const DEFLECTOR_BEAM_FACTOR = 0.5;
/** Kelvin of waste heat each pulse leaves in the hull, and frames between pulses while fire is held. */
export const LASER_PULSE_HEAT = 110;
export const LASER_INTERVAL = 18;
/** How long a pulse's line stays on screen, fading: light crosses the screen at once, the glow lingers a moment. */
export const LASER_TRAIL_FRAMES = 12;

/** The torpedo: launch speed, warhead damage, frames between launches, recoil and waste heat in kelvin. */
export const TORPEDO = {speed: 6, damage: 50, cooldown: 50, recoil: 4.8, heat: 20};

/**
 * Applies the player's fire, swap and weapon select controls. Holding fire repeats laser pulses or torpedo launches.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 */
export function useWeapons(game, ship, controls) {
    const firing = controls.fire || controls.aimStick !== null;
    if (firing && ship.fireCooldown <= 0) {
        shoot(game, ship);
    }
    if (controls.swap && ship.swapCooldown <= 0) {
        cycleWeapon(ship);
    }
    if (controls.weapon1 && ship.weapons[0] && ship.swapCooldown <= 0) {
        selectWeapon(ship, 0);
    }
    if (controls.weapon2 && ship.weapons[1] && ship.swapCooldown <= 0) {
        selectWeapon(ship, 1);
    }
}

/**
 * Switches to the other weapon slot, or stays put if it is empty.
 * @param {Ship} ship
 */
export function cycleWeapon(ship) {
    const next = (ship.weaponIndex + 1) % 2;
    ship.weaponIndex = ship.weapons[next] ? next : ship.weaponIndex;
    ship.swapCooldown = SWAP_COOLDOWN;
}

/**
 * Fires the current weapon along aimAngle. The laser fires one pulse; a torpedo leaves the tube with the
 * ship's velocity added, pushes the ship back and warms the hull, if any are left. A damaged weapons system reloads
 * slower.
 * @param {Game} game
 * @param {Ship} ship
 */
export function shoot(game, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    if (weapon === 'laser') {
        firePulse(game, ship);
        return;
    }
    if (weapon !== 'torpedo' || ship.torpedoes <= 0) {
        return;
    }
    const muzzle = muzzleOf(ship);
    playSound(game, 'shoot', weapon);
    spawnBullet(game, muzzle.x, muzzle.y, ship.aimAngle, ship, TORPEDO.speed, TORPEDO.damage, 'torpedo');
    ship.torpedoes--;
    ship.fireCooldown = TORPEDO.cooldown * (1 + 1.5 * (1 - ship.systems.weapons));
    ship.temp += TORPEDO.heat;
    recoil(ship, TORPEDO.recoil);
    if (ship.isPlayer) {
        game.shake = 3;
    }
    burst(game, muzzle.x, muzzle.y, '#fff2cc', 3, 4, true);
}

/**
 * Fires one laser pulse. Light crosses the whole bent path at once, so the pulse is a single line that flashes and
 * fades: every ship on it loses hull, less the further away it is, since the spot spreads by diffraction beyond the
 * focal range, and an asteroid it stops on is burned. Each pulse heats the hull; near melting the laser shuts off until
 * the hull has cooled well back. Light carries almost no momentum, so there is no recoil.
 * @param {Game} game
 * @param {Ship} ship
 */
export function firePulse(game, ship) {
    if (ship.temp >= HULL_MELTING_K * LASER_HEAT_LIMIT) {
        ship.laserLocked = true;
    } else if (ship.temp <= HULL_MELTING_K * LASER_HEAT_RESET) {
        ship.laserLocked = false;
    }
    if (ship.laserLocked) {
        return;
    }
    playSound(game, 'shoot', 'laser');
    ship.fireCooldown = LASER_INTERVAL * (1 + 1.5 * (1 - ship.systems.weapons));
    ship.beam = true;
    ship.temp += LASER_PULSE_HEAT;
    const muzzle = muzzleOf(ship);
    /** @type {Set<Ship>} */
    const hit = new Set();
    /** @type {Vec[]} */
    const hits = [];
    let travelled = 0;
    let last = muzzle;
    const paths = traceLaser(
        game,
        muzzle,
        ship.aimAngle,
        (point) => {
            travelled += Math.hypot(point.x - last.x, point.y - last.y);
            last = point;
            for (const target of game.ships) {
                if (target !== ship && target.hp > 0 && !hit.has(target) && inside(point, target)) {
                    hit.add(target);
                    hits.push(point);
                    const shield = isShielded(target) ? DEFLECTOR_BEAM_FACTOR : 1;
                    const damage = pulseDamage(travelled) * (0.4 + 0.6 * ship.systems.weapons) * shield;
                    damageShip(game, target, hitDamage(game, ship, target, damage), 0, 0, ship.aimAngle + Math.PI);
                }
            }
        },
        (point) => {
            hits.push(point);
            burnRock(game, point, pulseDamage(travelled));
        },
    );
    for (const point of hits) {
        burst(game, point.x, point.y, '#ffe6c2', 4, 3, true);
    }
    game.projectiles.push({kind: 'laser', paths, hits, own: ship.isPlayer, timer: LASER_TRAIL_FRAMES});
}

/**
 * Hull points a pulse burns at distance dist: full within the focal range, then falling as (focus / dist)^2.
 * @param {number} dist
 */
export function pulseDamage(dist) {
    return LASER_PULSE_DAMAGE * Math.min(1, (LASER_FOCUS / Math.max(dist, 1)) ** 2);
}

/**
 * Traces a laser beam as light: it bends around every mass along the Schwarzschild photon orbit, is swallowed inside a
 * black hole's horizon and follows the Ellis geodesic through a wormhole. Returns the paths it drew, one per side.
 * @param {Game} game
 * @param {Vec} from
 * @param {number} angle
 * @param {(point: Vec, dir: Vec) => void} onStep called at each point the beam reaches
 * @param {(point: Vec) => void} [onBlocked] called where the beam hits an asteroid, star or planet
 * @returns {Vec[][]}
 */
export function traceLaser(game, from, angle, onStep, onBlocked = () => {}) {
    const ray = {
        x: from.x,
        y: from.y,
        vx: Math.cos(angle),
        vy: Math.sin(angle),
        throat: /** @type {import('../types.js').Throat | null} */ (null),
    };
    /** @type {Vec[][]} */
    const paths = [[{x: ray.x, y: ray.y}]];
    let travelled = 0;
    for (let i = 0; i < LASER_MAX_STEPS && travelled < LASER_RANGE; i++) {
        const step = stepLength(game, ray);
        if (!ray.throat) {
            const wh = mouthAt(game, ray.x, ray.y);
            if (wh) {
                ray.throat = enterThroat(ray, wh, partnerOf(game, wh));
            }
        }
        if (ray.throat) {
            const crossed = ray.throat.crossed;
            const inThroat = /** @type {typeof ray & {throat: import('../types.js').Throat}} */ (ray);
            const left = stepThroat(inThroat, step);
            if (inThroat.throat.crossed !== crossed) {
                paths.push([]);
            }
            if (left) {
                ray.throat = null;
            }
        } else {
            const dir = {x: ray.vx, y: ray.vy};
            bendLight(game, ray, dir, step);
            ray.vx = dir.x;
            ray.vy = dir.y;
            ray.x += dir.x * step;
            ray.y += dir.y * step;
        }
        travelled += step;
        const point = {x: ray.x, y: ray.y};
        paths[paths.length - 1].push(point);
        if (insideHorizon(game, ray.x, ray.y)) {
            break;
        }
        if (hitsObstacle(game, ray.x, ray.y, 1, 1)) {
            onBlocked(point);
            break;
        }
        const speed = Math.hypot(ray.vx, ray.vy) || 1;
        onStep(point, {x: ray.vx / speed, y: ray.vy / speed});
    }
    return paths.filter((p) => p.length > 1);
}

/**
 * Shorter steps near a black hole, where light bends sharply.
 * @param {Game} game
 * @param {Vec} at
 */
function stepLength(game, at) {
    let step = LASER_STEP_LENGTH;
    for (const bh of game.blackHoles) {
        step = Math.min(step, Math.max(0.5, 0.1 * (Math.hypot(bh.x - at.x, bh.y - at.y) - bh.rs)));
    }
    return step;
}

/**
 * The laser burns into an asteroid where it stops on one.
 * @param {Game} game
 * @param {Vec} point
 * @param {number} damage
 */
function burnRock(game, point, damage) {
    const ast = game.asteroids.find((a) => !a.dead && Math.hypot(point.x - a.x, point.y - a.y) < a.radius + 2);
    if (ast) {
        damageAsteroid(game, ast, damage, point.x, point.y);
    }
}

/**
 * Where shots leave the ship: ahead of its centre along the aim.
 * @param {Ship} ship
 */
export function muzzleOf(ship) {
    const c = centerOf(ship);
    return {x: c.x + Math.cos(ship.aimAngle) * MUZZLE_DIST, y: c.y + Math.sin(ship.aimAngle) * MUZZLE_DIST};
}

/**
 * @param {Ship} ship
 * @param {0 | 1} index
 */
function selectWeapon(ship, index) {
    ship.weaponIndex = index;
    ship.swapCooldown = SWAP_COOLDOWN;
}

/**
 * @param {Ship} ship
 * @param {number} force
 */
function recoil(ship, force) {
    ship.vx -= Math.cos(ship.aimAngle) * force;
    ship.vy -= Math.sin(ship.aimAngle) * force;
}

/**
 * @param {Vec} point
 * @param {Ship} ship
 */
function inside(point, ship) {
    return point.x > ship.x && point.x < ship.x + ship.w && point.y > ship.y && point.y < ship.y + ship.h;
}
