// Ships: the player and enemy mercenaries, their damage, thrust and movement.

import {burst, exhaust, floatText, playSound} from './effects.js';
import {gravityAt} from './gravity.js';
import {moveBox} from './motion.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').AiClass} AiClass
 * @typedef {import('../types.js').Vec} Vec
 */

const SHIP_SIZE = 38;

const CRUISE_SPEED = 6.8;
const BOOST_SPEED = 10.9;
/** The engines' push in px per frame^2 without the afterburner. */
export const MAX_ACCEL = 0.6;
const BOOST_ACCEL = 1;
const RESPONSE_FRAMES = 6;
const VISIBLE_THRUST = 0.03;
/** Power spent per px/frame of velocity change the afterburner delivers: energy is paid for delta-v, not for speed. */
export const BOOST_COST_PER_DV = 2.5;
/** After running the tank dry, the afterburner relights only once power is back to this level. */
export const BOOST_RESTART = 25;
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
        aiTimer: 0,
        dodgeCooldown: 0,
        wanderTimer: 0,
        wanderAngle: 0,
        stuckTimer: 0,
        lastX: x,
        lastY: y,
        path: [],
        stretch: null,
        throat: null,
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
    for (const key of /** @type {const} */ (['flashTimer', 'fireCooldown', 'showHealthTimer', 'swapCooldown', 'bombCooldown'])) {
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
 * The flight computer: fires the engines to bring the ship to cruise speed in direction (dx, dy), or to a stop when
 * there is no input, while cancelling local gravity. It can only push as hard as the engines allow, so a strong enough
 * pull still wins. Returns the engine acceleration. The afterburner raises speed and thrust and spends power for every
 * bit of velocity change it delivers; once the tank runs dry it stays off until power recovers, and power only
 * recovers while the afterburner is released.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dx
 * @param {number} dy
 * @param {boolean} boostHeld
 * @param {number} dt
 * @returns {Vec}
 */
export function thrust(game, ship, dx, dy, boostHeld, dt) {
    const boostReady = ship.boosting ? ship.fuel > 0 : ship.fuel >= BOOST_RESTART;
    const boosting = ship.isPlayer && boostHeld && boostReady;
    const mod = ship.isPlayer ? 1 : ship.speedMod;
    const speed = (boosting ? BOOST_SPEED : CRUISE_SPEED) * mod;
    const length = Math.hypot(dx, dy) || 1;
    const c = centerOf(ship);
    const g = ship.throat ? {x: 0, y: 0} : gravityAt(game, c.x, c.y, ship.vx, ship.vy);
    let ax = ((dx / length) * speed - ship.vx) / RESPONSE_FRAMES - g.x;
    let ay = ((dy / length) * speed - ship.vy) / RESPONSE_FRAMES - g.y;
    const limit = (boosting ? BOOST_ACCEL : MAX_ACCEL) * mod;
    const accel = Math.hypot(ax, ay);
    if (accel > limit) {
        ax *= limit / accel;
        ay *= limit / accel;
    }

    ship.thrusting = Math.min(accel, limit) > VISIBLE_THRUST;
    if (ship.thrusting) {
        ship.thrustAngle = Math.atan2(-ay, -ax);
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
    if (boosting) {
        ship.fuel = Math.max(0, ship.fuel - BOOST_COST_PER_DV * Math.min(accel, limit) * dt);
    } else if (!(ship.isPlayer && boostHeld)) {
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + FUEL_REGEN * dt);
    }
    ship.boosting = boosting && ship.fuel > 0;
    return {x: ax, y: ay};
}

/**
 * Moves a ship under gravity and its engines, then pushes it out of any planet or asteroid it ran into,
 * bouncing off with the relative velocity along the contact reversed and reduced.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 * @param {Vec} engine
 */
export function move(game, ship, dt, engine) {
    const result = moveBox(game, ship, dt, engine);
    if (!ship.throat) {
        const radius = ship.w / 2;
        for (const body of game.bodies) {
            if (body.type === 'planet') {
                bounceOff(ship, body, body.radius + radius);
            }
        }
        for (const ast of game.asteroids) {
            if (!ast.dead) {
                bounceOff(ship, ast, ast.radius + radius - 2);
            }
        }
    }
    return result;
}

/**
 * @param {Ship} ship
 * @param {{x: number, y: number, vx: number, vy: number}} obstacle
 * @param {number} contact
 */
function bounceOff(ship, obstacle, contact) {
    const c = centerOf(ship);
    const dx = c.x - obstacle.x;
    const dy = c.y - obstacle.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= contact || dist === 0) {
        return;
    }
    const nx = dx / dist;
    const ny = dy / dist;
    ship.x += nx * (contact - dist);
    ship.y += ny * (contact - dist);
    const closing = (ship.vx - obstacle.vx) * nx + (ship.vy - obstacle.vy) * ny;
    if (closing < 0) {
        ship.vx -= (1 + BOUNCE) * closing * nx;
        ship.vy -= (1 + BOUNCE) * closing * ny;
    }
}
