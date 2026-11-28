// Weapons: firing each gun, the bent laser beam, weapon swapping and bombs. Every shot warms the hull.

import {hitsObstacle} from './collision.js';
import {burst, playSound} from './effects.js';
import {bendLight, insideHorizon} from './gravity.js';
import {boltColor, spawnBullet} from './projectiles.js';
import {HULL_MELTING_K} from './sectors.js';
import {centerOf, damageShip, hitDamage} from './ship.js';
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
const BOMB_COOLDOWN = 30;
const BOMB_DAMAGE = 150;
const LASER_RANGE = 1200;
const LASER_STEP_LENGTH = 8;
const LASER_MAX_STEPS = 2000;
/** Hull points per frame a beam burns into a target within its focal range; beyond it the spot spreads by diffraction. */
export const LASER_DPS = 2.4;
export const LASER_FOCUS = 350;
/** Kelvin per frame of waste heat while the beam is on. */
export const LASER_HEAT = 10;
/** Each frame's beam is drawn for this long, so exactly one shows at 60 Hz. */
const LASER_FRAME = 1.5;
const LASER_SOUND_EVERY = 20;

/** Guns: the blaster (pistol) and repeater (smg) fire plasma bolts; the torpedo is a guided missile. Bolt speed, damage, frames between shots, recoil, random spread and waste heat in kelvin. */
export const GUNS = {
    pistol: {speed: 18, damage: 15, cooldown: 15, recoil: 2.2, spread: 0, heat: 12},
    smg: {speed: 20, damage: 10, cooldown: 5, recoil: 1.2, spread: 0.2, heat: 5},
    torpedo: {speed: 6, damage: 50, cooldown: 50, recoil: 4.8, spread: 0, heat: 20},
};

/**
 * Applies the player's fire, swap, weapon select and bomb controls. The laser burns for as long as fire is held.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 * @param {number} dt
 */
export function useWeapons(game, ship, controls, dt) {
    const firing = controls.fire || controls.aimStick !== null;
    if (firing && ship.weapons[ship.weaponIndex] === 'laser') {
        fireBeam(game, ship, dt);
    } else if (firing && ship.fireCooldown <= 0) {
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
    if (controls.bomb && ship.bombs > 0 && ship.bombCooldown <= 0) {
        dropBomb(game, ship);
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
 * Fires the current weapon along aimAngle, pushes the ship back and warms the hull. A damaged weapons system fires
 * slower and less accurately. The laser fires one frame of its beam.
 * @param {Game} game
 * @param {Ship} ship
 */
export function shoot(game, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    if (weapon === 'laser') {
        fireBeam(game, ship, 1);
        return;
    }
    if (!weapon) {
        return;
    }
    const muzzle = muzzleOf(ship);
    playSound(game, 'shoot', weapon);
    const gun = GUNS[weapon];
    const worn = 1 - ship.systems.weapons;
    const spread = gun.spread + worn * 0.15;
    const angle = ship.aimAngle + (spread ? (game.rng() - 0.5) * spread : 0);
    spawnBullet(game, muzzle.x, muzzle.y, angle, ship, gun.speed, gun.damage, weapon === 'torpedo' ? 'torpedo' : 'normal');
    ship.fireCooldown = gun.cooldown * (1 + 1.5 * worn);
    ship.temp += gun.heat;
    recoil(ship, gun.recoil);
    if (weapon === 'torpedo') {
        ship.weapons[ship.weaponIndex] = 'pistol';
        if (ship.isPlayer) {
            game.shake = 3;
        }
    }
    burst(game, muzzle.x, muzzle.y, weapon === 'torpedo' ? '#fff2cc' : boltColor(ship), 3, 4, true);
}

/**
 * Burns the laser for dt frames: every ship on the bent beam loses hull, less the further away it is, since the spot
 * spreads by diffraction beyond the focal range. Once the hull nears melting it shuts off until the hull has cooled
 * well back. Light carries almost no momentum, so there is no recoil.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
export function fireBeam(game, ship, dt) {
    if (ship.temp >= HULL_MELTING_K * LASER_HEAT_LIMIT) {
        ship.laserLocked = true;
    } else if (ship.temp <= HULL_MELTING_K * LASER_HEAT_RESET) {
        ship.laserLocked = false;
    }
    if (ship.laserLocked) {
        return;
    }
    if (ship.fireCooldown <= 0) {
        playSound(game, 'shoot', 'laser');
        ship.fireCooldown = LASER_SOUND_EVERY;
    }
    ship.beam = true;
    ship.temp += LASER_HEAT * dt;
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
                    const damage = beamDamage(travelled) * dt * (0.4 + 0.6 * ship.systems.weapons);
                    damageShip(game, target, hitDamage(game, ship, target, damage), 0, 0, ship.aimAngle + Math.PI);
                }
            }
        },
        (point) => hits.push(point),
    );
    for (const point of hits) {
        if (game.rng() < 0.5 * dt) {
            burst(game, point.x, point.y, '#ffe6c2', 1, 3, true);
        }
    }
    game.projectiles.push({kind: 'laser', paths, hits, own: ship.isPlayer, timer: LASER_FRAME});
}

/**
 * Hull points per frame the beam burns at distance dist: full within the focal range, then falling as (focus / dist)^2.
 * @param {number} dist
 */
export function beamDamage(dist) {
    return LASER_DPS * Math.min(1, (LASER_FOCUS / Math.max(dist, 1)) ** 2);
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
 * Where shots leave the ship: ahead of its centre along the aim.
 * @param {Ship} ship
 */
export function muzzleOf(ship) {
    const c = centerOf(ship);
    return {x: c.x + Math.cos(ship.aimAngle) * MUZZLE_DIST, y: c.y + Math.sin(ship.aimAngle) * MUZZLE_DIST};
}

/**
 * @param {Game} game
 * @param {Ship} ship
 */
function dropBomb(game, ship) {
    ship.bombs--;
    ship.bombCooldown = BOMB_COOLDOWN;
    const c = centerOf(ship);
    spawnBullet(game, c.x, c.y, 0, ship, 0, BOMB_DAMAGE, 'bomb');
    playSound(game, 'shoot', 'torpedo');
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
