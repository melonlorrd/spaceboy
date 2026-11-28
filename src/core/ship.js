// Ships: the player and enemy mercenaries, their damage, thrust and movement.

import {hitsObstacle} from './collision.js';
import {burst, exhaust, floatText, playSound} from './effects.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').AiClass} AiClass
 */

const SHIP_SIZE = 38;
const FRICTION = 0.85;

const THRUST = 1.2;
const BOOST_FACTOR = 1.6;
const BOOST_FUEL_COST = 0.75;
const FUEL_REGEN = 0.8;
const BOUNCE = 0.45;
const MAX_SHAKE_FROM_HITS = 15;

/** @type {Record<AiClass, number>} */
const BOUNTY = {grunt: 1500, assault: 1800, sniper: 2000};

/** @type {Record<AiClass, {maxHp: number, color: string, speedMod: number, preferDist: number, aggroRange: number}>} */
const ENEMY_CLASSES = {
    grunt: {maxHp: 50, color: '#8e44ad', speedMod: 1, preferDist: 250, aggroRange: 600},
    assault: {maxHp: 60, color: '#c0392b', speedMod: 1.2, preferDist: 150, aggroRange: 600},
    sniper: {maxHp: 40, color: '#27ae60', speedMod: 0.8, preferDist: 450, aggroRange: 800},
};

/**
 * @param {number} x
 * @param {number} y
 * @param {boolean} isPlayer
 * @param {AiClass} [aiClass]
 * @returns {Ship}
 */
export function createShip(x, y, isPlayer, aiClass = 'grunt') {
    const stats = isPlayer ? {maxHp: 100, color: '#2c3e50', speedMod: 1, preferDist: 250, aggroRange: 600} : ENEMY_CLASSES[aiClass];
    return {
        isPlayer,
        aiClass,
        x,
        y,
        w: SHIP_SIZE,
        h: SHIP_SIZE,
        vx: 0,
        vy: 0,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        fuel: 100,
        maxFuel: 100,
        bombs: 5,
        weapons: ['pistol', null],
        weaponIndex: 0,
        speedMod: stats.speedMod,
        preferDist: stats.preferDist,
        aggroRange: stats.aggroRange,
        color: stats.color,
        shirtColor: isPlayer ? '#f1c40f' : '#c0392b',
        aimAngle: 0,
        thrustAngle: 0,
        thrusting: false,
        boosting: false,
        deflector: false,
        deflectorTimer: 0,
        flashTimer: 0,
        showHealthTimer: 0,
        fireCooldown: 0,
        swapCooldown: 0,
        bombCooldown: 0,
        teleportCooldown: 0,
        aiTimer: 0,
        dodgeCooldown: 0,
        wanderTimer: 0,
        wanderAngle: 0,
        stuckTimer: 0,
        lastX: x,
        lastY: y,
        path: [],
        stretch: null,
    };
}

/** @param {Ship} ship */
export function centerOf(ship) {
    return {x: ship.x + ship.w / 2, y: ship.y + ship.h / 2};
}

/** @param {Ship} ship */
export function isShielded(ship) {
    return ship.deflector && ship.deflectorTimer > 0;
}

/**
 * Hurts a ship and knocks it back. An enemy that drops to zero pays out its bounty.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} amount
 * @param {number} knockX
 * @param {number} knockY
 */
export function damageShip(game, ship, amount, knockX, knockY) {
    ship.hp -= amount;
    ship.flashTimer = 5;
    ship.showHealthTimer = 90;
    ship.vx += knockX;
    ship.vy += knockY;
    const c = centerOf(ship);
    burst(game, c.x, c.y, '#e74c3c', 5, 4, true);

    if (ship.isPlayer) {
        playSound(game, 'hit');
        game.shake = Math.min(game.shake + 6, MAX_SHAKE_FROM_HITS);
    }

    if (ship.hp <= 0 && !ship.isPlayer) {
        const bounty = BOUNTY[ship.aiClass];
        game.score += bounty;
        game.kills++;
        floatText(game, c.x, ship.y, `+${bounty} W$`, '#f1c40f', 16);
        burst(game, c.x, c.y, '#e74c3c', 25, 7, true);
        playSound(game, 'explosion');
    }
}

/**
 * Counts down a ship's per-frame timers.
 * @param {Ship} ship
 * @param {number} dt
 */
export function tickTimers(ship, dt) {
    for (const key of /** @type {const} */ ([
        'flashTimer',
        'fireCooldown',
        'showHealthTimer',
        'swapCooldown',
        'bombCooldown',
        'teleportCooldown',
    ])) {
        if (ship[key] > 0) {
            ship[key] -= dt;
        }
    }
    if (ship.deflectorTimer > 0) {
        ship.deflectorTimer -= dt;
        if (ship.deflectorTimer <= 0) {
            ship.deflector = false;
        }
    }
}

/**
 * Fires the thruster in direction (dx, dy), or lets fuel recover when not boosting.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dx
 * @param {number} dy
 * @param {boolean} boostHeld
 * @param {number} dt
 */
export function thrust(game, ship, dx, dy, boostHeld, dt) {
    const boosting = ship.isPlayer && boostHeld && ship.fuel > 0;
    const power = THRUST * (ship.isPlayer ? 1 : ship.speedMod) * (boosting ? BOOST_FACTOR : 1);
    ship.thrusting = dx !== 0 || dy !== 0;

    if (ship.thrusting) {
        const angle = Math.atan2(dy, dx);
        ship.thrustAngle = angle + Math.PI;
        ship.vx += Math.cos(angle) * power * dt;
        ship.vy += Math.sin(angle) * power * dt;
        if (boosting) {
            ship.fuel = Math.max(0, ship.fuel - BOOST_FUEL_COST * dt);
        }
        const c = centerOf(ship);
        const ringDist = ship.w / 2 + 5;
        exhaust(
            game,
            c.x + Math.cos(ship.thrustAngle) * ringDist,
            c.y + Math.sin(ship.thrustAngle) * ringDist,
            ship.thrustAngle,
            boosting,
            boosting ? 4 : 2,
        );
    }
    if (!boosting) {
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + FUEL_REGEN * dt);
    }
    ship.boosting = boosting && ship.fuel > 0;
}

/**
 * Applies friction and moves one axis at a time, bouncing off anything solid.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
export function move(game, ship, dt) {
    const friction = FRICTION ** dt;
    ship.vx *= friction;
    ship.vy *= friction;

    const prevX = ship.x;
    ship.x += ship.vx * dt;
    if (hitsObstacle(game, ship.x, ship.y, ship.w, ship.h)) {
        ship.x = prevX;
        ship.vx = -ship.vx * BOUNCE;
    }

    const prevY = ship.y;
    ship.y += ship.vy * dt;
    if (hitsObstacle(game, ship.x, ship.y, ship.w, ship.h)) {
        ship.y = prevY;
        ship.vy = -ship.vy * BOUNCE;
    }
}
