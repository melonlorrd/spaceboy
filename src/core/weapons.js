// Weapons: firing each gun, the bent laser beam, weapon swapping and bombs.

import {hitsObstacle} from './collision.js';
import {burst, playSound} from './effects.js';
import {bendLight, insideHorizon} from './gravity.js';
import {spawnBullet} from './projectiles.js';
import {centerOf, damageShip} from './ship.js';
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
const LASER_DAMAGE = 999;
const LASER_TRAIL_FRAMES = 15;

/** Bullet guns: muzzle speed, damage, frames between shots, recoil and random spread. */
const GUNS = {
    pistol: {speed: 18, damage: 15, cooldown: 15, recoil: 2.2, spread: 0},
    smg: {speed: 20, damage: 10, cooldown: 5, recoil: 1.2, spread: 0.2},
    torpedo: {speed: 6, damage: 50, cooldown: 50, recoil: 4.8, spread: 0},
};

/**
 * Applies the player's fire, swap, weapon select and bomb controls.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 */
export function useWeapons(game, ship, controls) {
    if ((controls.fire || controls.aimStick) && ship.fireCooldown <= 0) {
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
 * Fires the current weapon along aimAngle and pushes the ship back.
 * @param {Game} game
 * @param {Ship} ship
 */
export function shoot(game, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    const c = centerOf(ship);
    const muzzle = {x: c.x + Math.cos(ship.aimAngle) * MUZZLE_DIST, y: c.y + Math.sin(ship.aimAngle) * MUZZLE_DIST};
    playSound(game, 'shoot', weapon ?? '');

    if (weapon === 'laser') {
        // An uncharged player laser still makes its sound but does not fire.
        if (ship.isPlayer && ship.fuel < ship.maxFuel) {
            return;
        }
        fireLaser(game, ship, muzzle);
    } else if (weapon) {
        const gun = GUNS[weapon];
        const angle = ship.aimAngle + (gun.spread ? (game.rng() - 0.5) * gun.spread : 0);
        spawnBullet(game, muzzle.x, muzzle.y, angle, ship, gun.speed, gun.damage, weapon === 'torpedo' ? 'torpedo' : 'normal');
        ship.fireCooldown = gun.cooldown;
        recoil(ship, gun.recoil);
        if (weapon === 'torpedo') {
            ship.weapons[ship.weaponIndex] = 'pistol';
            if (ship.isPlayer) {
                game.shake = 3;
            }
        }
    }
    burst(game, muzzle.x, muzzle.y, '#f1c40f', 4, 5, true);
}

/**
 * Traces a laser beam as light: it bends around every mass along the Schwarzschild photon orbit, is swallowed inside a
 * black hole's horizon and follows the Ellis geodesic through a wormhole. Returns the paths it drew, one per side.
 * @param {Game} game
 * @param {Vec} from
 * @param {number} angle
 * @param {(point: Vec, dir: Vec) => void} onStep called at each point the beam reaches
 * @returns {Vec[][]}
 */
export function traceLaser(game, from, angle, onStep) {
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
            burst(game, ray.x, ray.y, '#e74c3c', 3, 2, true);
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
 * @param {Game} game
 * @param {Ship} ship
 * @param {Vec} muzzle
 */
function fireLaser(game, ship, muzzle) {
    ship.fuel = 0;
    /** @type {Set<Ship>} */
    const hit = new Set();
    const paths = traceLaser(game, muzzle, ship.aimAngle, (point, dir) => {
        for (const target of game.ships) {
            if (target !== ship && target.hp > 0 && !hit.has(target) && inside(point, target)) {
                damageShip(game, target, LASER_DAMAGE, dir.x * 4, dir.y * 4);
                hit.add(target);
            }
        }
    });
    game.projectiles.push({kind: 'laser', paths, timer: LASER_TRAIL_FRAMES});
    ship.fireCooldown = 40;
    recoil(ship, 3.2);
    if (ship.isPlayer) {
        game.shake = 4;
    }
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
