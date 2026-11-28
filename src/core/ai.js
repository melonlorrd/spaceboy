// Enemy mercenary behaviour: dodging, keeping a preferred range, shooting and getting unstuck.

import {centerOf} from './ship.js';
import {shoot} from './weapons.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').AiClass} AiClass
 * @typedef {import('../types.js').Vec} Vec
 */

const DODGE_RANGE = 250;
const DODGE_COOLDOWN = 45;
const WAYPOINT_GRID = 40;
const WAYPOINT_REACHED = 30;
const REPLAN_EVERY = 45;
const RANGE_SLACK = 50;
const STUCK_FRAMES = 20;
const WANDER_FRAMES = 30;

/** Chance to ignore an incoming bullet, by class. */
/** @type {Record<AiClass, number>} */
const DODGE_IGNORE = {grunt: 0.6, assault: 0.2, sniper: 0.3};

/** Frames between shot opportunities, by weapon. */
const FIRE_INTERVAL = {pistol: 60, smg: 25, laser: 90, torpedo: 120};

/**
 * Decides where an enemy wants to thrust this frame, and fires when it sees a chance.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dt
 * @returns {Vec}
 */
export function steerEnemy(game, ship, player, dt) {
    const dist = Math.hypot(player.x - ship.x, player.y - ship.y);
    ship.aiTimer += dt;
    let move = {x: 0, y: 0};

    if (ship.wanderTimer > 0) {
        ship.wanderTimer -= dt;
        move = {x: Math.cos(ship.wanderAngle) * 2, y: Math.sin(ship.wanderAngle) * 2};
        ship.aimAngle = Math.atan2(player.y - ship.y, player.x - ship.x);
    } else {
        const dodge = dodgeBullets(game, ship, player, dt);
        move = dodge ?? {x: 0, y: 0};
        if (dist < ship.aggroRange) {
            engage(game, ship, player, dist);
            if (!dodge) {
                move = approach(ship, player, dist);
            }
        } else if (Math.floor(ship.aiTimer) % 120 === 0) {
            ship.wanderTimer = WANDER_FRAMES;
            ship.wanderAngle = game.rng() * Math.PI * 2;
        }
    }

    detectStuck(game, ship, move, dt);
    return move;
}

/**
 * Sidesteps the first player bullet heading this way, unless the ship's class shrugs it off.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dt
 * @returns {Vec | null}
 */
function dodgeBullets(game, ship, player, dt) {
    if (ship.dodgeCooldown > 0) {
        ship.dodgeCooldown -= dt;
    }
    if (ship.dodgeCooldown > 0) {
        return null;
    }
    for (const b of game.projectiles) {
        if (b.kind === 'laser' || b.owner !== player || b.timer <= 0 || Math.hypot(b.x - ship.x, b.y - ship.y) >= DODGE_RANGE) {
            continue;
        }
        const incoming = (ship.x - b.x) * b.vx + (ship.y - b.y) * b.vy > 0;
        if (incoming && game.rng() > DODGE_IGNORE[ship.aiClass]) {
            ship.dodgeCooldown = DODGE_COOLDOWN;
            const angle = Math.atan2(b.vy, b.vx) + (game.rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
            return {x: Math.cos(angle) * 3, y: Math.sin(angle) * 3};
        }
    }
    return null;
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dist
 */
function engage(game, ship, player, dist) {
    ship.aimAngle = Math.atan2(player.y - ship.y, player.x - ship.x);
    const weapon = ship.weapons[ship.weaponIndex];
    const interval = weapon ? FIRE_INTERVAL[weapon] : FIRE_INTERVAL.pistol;
    const restraint = ship.aiClass === 'sniper' ? 0.5 : 0.7;
    if (dist < ship.aggroRange * 0.8 && Math.floor(ship.aiTimer) % interval === 0 && game.rng() > restraint) {
        shoot(game, ship);
    }
}

/**
 * Assaults charge the player's position; others hold their preferred range and circle.
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dist
 * @returns {Vec}
 */
function approach(ship, player, dist) {
    const aimX = Math.cos(ship.aimAngle);
    const aimY = Math.sin(ship.aimAngle);
    if (ship.aiClass !== 'assault') {
        if (dist < ship.preferDist - RANGE_SLACK) {
            return {x: -aimX, y: -aimY};
        }
        if (dist > ship.preferDist + RANGE_SLACK) {
            return {x: aimX, y: aimY};
        }
        return {x: Math.cos(ship.aimAngle + Math.PI / 2) * 0.5, y: Math.sin(ship.aimAngle + Math.PI / 2) * 0.5};
    }

    if (Math.floor(ship.aiTimer) % REPLAN_EVERY === 0 || ship.path.length === 0) {
        ship.path = [snapToGrid(centerOf(player))];
    }
    const c = centerOf(ship);
    const target = ship.path[0];
    const move = {x: 0, y: 0};
    if (Math.hypot(target.x - c.x, target.y - c.y) < WAYPOINT_REACHED) {
        ship.path.shift();
    } else {
        const angle = Math.atan2(target.y - c.y, target.x - c.x);
        move.x += Math.cos(angle);
        move.y += Math.sin(angle);
    }
    if (dist < ship.preferDist) {
        move.x -= aimX;
        move.y -= aimY;
    }
    return move;
}

/**
 * Sends a ship wandering off in a random direction when it has been pushing without moving.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Vec} move
 * @param {number} dt
 */
function detectStuck(game, ship, move, dt) {
    const moved = Math.hypot(ship.x - ship.lastX, ship.y - ship.lastY);
    if (moved < 0.5 && (move.x !== 0 || move.y !== 0)) {
        ship.stuckTimer += dt;
    } else {
        ship.stuckTimer = 0;
    }
    if (ship.stuckTimer > STUCK_FRAMES) {
        ship.wanderTimer = WANDER_FRAMES;
        ship.stuckTimer = 0;
        ship.path = [];
        ship.wanderAngle = game.rng() * Math.PI * 2;
    }
    ship.lastX = ship.x;
    ship.lastY = ship.y;
}

/** @param {Vec} point */
function snapToGrid(point) {
    return {
        x: Math.floor(point.x / WAYPOINT_GRID) * WAYPOINT_GRID + WAYPOINT_GRID / 2,
        y: Math.floor(point.y / WAYPOINT_GRID) * WAYPOINT_GRID + WAYPOINT_GRID / 2,
    };
}
