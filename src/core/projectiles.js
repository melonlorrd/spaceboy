// Bullets, torpedoes, bombs and laser trails: free fall under gravity and through wormholes, and impacts.

import {damageAsteroid} from './asteroids.js';
import {hitsObstacle} from './collision.js';
import {burst, floatText, playSound} from './effects.js';
import {moveFreely} from './motion.js';
import {damageShip} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Bullet} Bullet
 * @typedef {import('../types.js').Ship} Ship
 */

const BOMB_RADIUS = 120;

/** @type {Record<Bullet['kind'], {size: number, timer: number}>} */
const KINDS = {
    normal: {size: 4, timer: 60},
    torpedo: {size: 6, timer: 150},
    bomb: {size: 8, timer: 180},
};

/**
 * Fires a projectile at speed along angle, relative to its owner, so it also carries the owner's velocity.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} angle
 * @param {Ship} owner
 * @param {number} speed
 * @param {number} damage
 * @param {Bullet['kind']} kind
 */
export function spawnBullet(game, x, y, angle, owner, speed, damage, kind) {
    game.projectiles.push({
        kind,
        x,
        y,
        px: x,
        py: y,
        vx: owner.vx + Math.cos(angle) * speed,
        vy: owner.vy + Math.sin(angle) * speed,
        owner,
        damage,
        size: KINDS[kind].size,
        timer: KINDS[kind].timer,
        throat: null,
    });
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateProjectiles(game, dt) {
    for (const p of [...game.projectiles]) {
        if (p.kind === 'laser') {
            p.timer -= dt;
        } else {
            updateBullet(game, p, dt);
        }
    }
    game.projectiles = game.projectiles.filter((p) => p.timer > 0);
}

/**
 * @param {Game} game
 * @param {Bullet} b
 * @param {number} dt
 */
function updateBullet(game, b, dt) {
    b.px = b.x;
    b.py = b.y;
    b.timer -= dt;
    const {captured, transited} = moveFreely(game, b, dt);
    if (captured) {
        b.timer = -1;
        burst(game, b.x, b.y, '#9333ea', 4, 2);
        return;
    }
    if (transited) {
        b.px = b.x;
        b.py = b.y;
        burst(game, b.x, b.y, '#ffffff', 14, 4, true);
        playSound(game, 'wormholeExit');
    }
    hitAsteroids(game, b);

    if (b.kind === 'bomb') {
        if (b.timer <= 0) {
            detonateBomb(game, b);
        }
        return;
    }

    if (hitsObstacle(game, b.x, b.y, b.size, b.size)) {
        b.timer = -1;
        burst(game, b.x, b.y, b.kind === 'torpedo' ? '#e74c3c' : '#f1c40f', 5, 3, true);
        if (b.kind === 'torpedo') {
            explode(game);
        }
    }
    hitShips(game, b);
}

/**
 * @param {Game} game
 * @param {Bullet} b
 */
function hitAsteroids(game, b) {
    const ast = game.asteroids.find((a) => !a.dead && Math.hypot(b.x - a.x, b.y - a.y) < a.radius + b.size);
    if (!ast) {
        return;
    }
    damageAsteroid(game, ast, b.damage, b.x, b.y);
    b.timer = -1;
    burst(game, b.x, b.y, b.kind === 'torpedo' ? '#e74c3c' : '#bdc3c7', 6, 3, true);
}

/**
 * Hits every ship the bullet overlaps. A deflector shield bounces anything but torpedoes back at the shooter.
 * @param {Game} game
 * @param {Bullet} b
 */
function hitShips(game, b) {
    for (const ship of [...game.ships]) {
        if (ship === b.owner || ship.hp <= 0 || !(b.x > ship.x && b.x < ship.x + ship.w && b.y > ship.y && b.y < ship.y + ship.h)) {
            continue;
        }
        if (ship.deflector && b.kind !== 'torpedo') {
            const angle = Math.atan2(b.y - (ship.y + ship.h / 2), b.x - (ship.x + ship.w / 2));
            const speed = Math.hypot(b.vx, b.vy) * 1.1;
            b.vx = Math.cos(angle) * speed;
            b.vy = Math.sin(angle) * speed;
            b.owner = ship;
            burst(game, b.x, b.y, '#00ffff', 8, 4, true);
            playSound(game, 'deflect');
            floatText(game, ship.x + ship.w / 2, ship.y, 'DEFLECTED!', '#9b59b6', 14);
            continue;
        }
        damageShip(game, ship, b.damage, b.vx * 0.2, -2);
        b.timer = -1;
        if (b.kind === 'torpedo') {
            burst(game, b.x, b.y, '#e74c3c', 20, 6, true);
            explode(game);
        }
    }
}

/**
 * @param {Game} game
 * @param {Bullet} b
 */
function detonateBomb(game, b) {
    burst(game, b.x, b.y, '#e74c3c', 30, 8, true);
    explode(game);
    for (const ship of game.ships) {
        const dx = ship.x + ship.w / 2 - b.x;
        const dy = ship.y + ship.h / 2 - b.y;
        if (ship.hp > 0 && Math.hypot(dx, dy) < BOMB_RADIUS) {
            damageShip(game, ship, b.damage, dx * 0.15, dy * 0.15);
        }
    }
}

/** @param {Game} game */
function explode(game) {
    game.shake = 10;
    playSound(game, 'explosion', 'large');
}
