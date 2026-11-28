// Weapons: firing each gun, the bent laser beam, weapon swapping and bombs.

import {hitsObstacle} from './collision.js';
import {burst, playSound} from './effects.js';
import {spawnBullet} from './projectiles.js';
import {centerOf, damageShip} from './ship.js';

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
const LASER_STEPS = 150;
const LASER_STEP_LENGTH = 8;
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
 * Traces a laser path that bends around wormholes, black holes and stars, and returns the points it passed.
 * @param {Game} game
 * @param {Vec} from
 * @param {number} angle
 * @param {(point: Vec, dir: Vec) => void} onStep called at each point the beam reaches
 * @returns {Vec[]}
 */
export function traceLaser(game, from, angle, onStep) {
    let x = from.x;
    let y = from.y;
    const dir = {x: Math.cos(angle), y: Math.sin(angle)};
    const path = [{x, y}];
    for (let i = 0; i < LASER_STEPS; i++) {
        for (const wh of game.wormholes) {
            deflect(dir, x, y, wh.x, wh.y, wh.lensRadius, wh.throatRadius * 3.5, 75);
        }
        for (const bh of game.blackHoles) {
            deflect(dir, x, y, bh.x, bh.y, bh.accretionRadius * 1.5, bh.shadowRadius * 5, 60);
        }
        for (const body of game.bodies) {
            if (body.type === 'star') {
                deflect(dir, x, y, body.x, body.y, body.radius * 3.5, body.radius * 2.2, 120);
            }
        }
        x += dir.x * LASER_STEP_LENGTH;
        y += dir.y * LASER_STEP_LENGTH;
        path.push({x, y});
        if (hitsObstacle(game, x, y, 1, 1)) {
            burst(game, x, y, '#e74c3c', 3, 2, true);
            break;
        }
        onStep({x, y}, dir);
    }
    return path;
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
    const path = traceLaser(game, muzzle, ship.aimAngle, (point, dir) => {
        for (const target of game.ships) {
            if (target !== ship && target.hp > 0 && !hit.has(target) && inside(point, target)) {
                damageShip(game, target, LASER_DAMAGE, dir.x * 4, dir.y * 4);
                hit.add(target);
            }
        }
    });
    game.projectiles.push({kind: 'laser', path, timer: LASER_TRAIL_FRAMES});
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
 * Bends a unit direction towards a mass at (mx, my) when within reach.
 * @param {Vec} dir
 * @param {number} x
 * @param {number} y
 * @param {number} mx
 * @param {number} my
 * @param {number} reach
 * @param {number} strength
 * @param {number} soften
 */
function deflect(dir, x, y, mx, my, reach, strength, soften) {
    const dx = mx - x;
    const dy = my - y;
    const dist = Math.hypot(dx, dy);
    if (dist >= reach || dist <= 1) {
        return;
    }
    const bend = strength / (dist * dist + soften);
    dir.x += (dx / dist) * bend * LASER_STEP_LENGTH;
    dir.y += (dy / dist) * bend * LASER_STEP_LENGTH;
    const length = Math.hypot(dir.x, dir.y) || 1;
    dir.x /= length;
    dir.y /= length;
}

/**
 * @param {Vec} point
 * @param {Ship} ship
 */
function inside(point, ship) {
    return point.x > ship.x && point.x < ship.x + ship.w && point.y > ship.y && point.y < ship.y + ship.h;
}
