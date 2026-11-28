// Enemy mercenary behaviour: finding the player by heat or radar, flying an intercept, matching velocity at their
// preferred range, leading their shots, dodging, cooling off and getting unstuck.

import {HULL_MELTING_K} from './sectors.js';
import {detectionRange} from './sensors.js';
import {centerOf, cruiseSpeed} from './ship.js';
import {interceptTime} from './targeting.js';
import {fireBeam, GUNS, shoot} from './weapons.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').AiClass} AiClass
 * @typedef {import('../types.js').Vec} Vec
 */

const DODGE_RANGE = 250;
const DODGE_COOLDOWN = 45;
const RANGE_SLACK = 50;
const STUCK_FRAMES = 20;
const WANDER_FRAMES = 30;
/** How long an enemy keeps hunting after it last saw the player. */
const ALERT_FRAMES = 300;
/** Closing speed asked for per px the ship is off its preferred range. */
const RANGE_GAIN = 0.03;
/** Holding range, ships circle the player at this fraction of their cruise speed. */
const CIRCLE_SPEED = 0.35;
const MAX_SPEED_FACTOR = 1.5;
/** Deploy radiators once the hull passes this fraction of its melting point. */
const RADIATORS_AT = 0.7;
const TORPEDO_RANGE = 550;
const TORPEDO_CHANCE = 0.002;
const BEAM_FRAMES = 40;

/** Chance to ignore an incoming bullet, by class. */
/** @type {Record<AiClass, number>} */
const DODGE_IGNORE = {grunt: 0.6, assault: 0.2, sniper: 0.3};
/** How much of the computed lead each class actually aims off: snipers lead fully, grunts half. */
/** @type {Record<AiClass, number>} */
const LEAD_SKILL = {grunt: 0.5, assault: 0.7, sniper: 1};
/** Each class's gunnery error, the spread of its aim in radians. */
/** @type {Record<AiClass, number>} */
const AIM_ERROR = {grunt: 0.16, assault: 0.12, sniper: 0.05};

/** Frames between shot opportunities, by weapon. */
const FIRE_INTERVAL = {pistol: 60, smg: 25, laser: 90, torpedo: 120};

/**
 * Decides the velocity an enemy wants this frame, and fires when it sees a chance.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dt
 * @returns {Vec}
 */
export function steerEnemy(game, ship, player, dt) {
    const c = centerOf(ship);
    const p = centerOf(player);
    const dist = Math.hypot(p.x - c.x, p.y - c.y);
    ship.aiTimer += dt;
    ship.radiators = ship.temp > HULL_MELTING_K * RADIATORS_AT;
    const noticed = player.hp > 0 && dist < detectionRange(player) * game.difficulty.enemyAwareness;
    ship.alertTimer = noticed ? ALERT_FRAMES : Math.max(0, ship.alertTimer - dt);
    const cruise = cruiseSpeed(ship, false);
    /** @type {Vec} */
    let velocity = {x: 0, y: 0};

    if (ship.wanderTimer > 0) {
        ship.wanderTimer -= dt;
        velocity = {x: Math.cos(ship.wanderAngle) * 2, y: Math.sin(ship.wanderAngle) * 2};
    } else {
        const dodge = dodgeBullets(game, ship, player, dt);
        if (ship.alertTimer > 0) {
            engage(game, ship, player, dist);
            velocity = dodge ? {x: player.vx + dodge.x * cruise, y: player.vy + dodge.y * cruise} : intercept(ship, player, c, p, cruise);
        } else if (dodge) {
            velocity = {x: dodge.x * cruise, y: dodge.y * cruise};
        } else if (Math.floor(ship.aiTimer) % 120 === 0) {
            ship.wanderTimer = WANDER_FRAMES;
            ship.wanderAngle = game.rng() * Math.PI * 2;
        }
    }
    if (ship.beamTimer > 0) {
        ship.beamTimer -= dt;
        fireBeam(game, ship, dt);
    }

    detectStuck(game, ship, velocity, dt);
    return velocity;
}

/**
 * The velocity that closes on the player's preferred range and then matches the player's velocity there: the
 * player's own velocity, plus a closing speed proportional to the range error, plus a slow circle for all but assaults.
 * @param {Ship} ship
 * @param {Ship} player
 * @param {Vec} c
 * @param {Vec} p
 * @param {number} cruise
 * @returns {Vec}
 */
export function intercept(ship, player, c, p, cruise) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const error = dist - ship.preferDist;
    const gain = ship.aiClass === 'assault' ? RANGE_GAIN * 2 : RANGE_GAIN;
    const closing = Math.max(-cruise, Math.min(cruise, error * gain));
    const circle = ship.aiClass !== 'assault' && Math.abs(error) < RANGE_SLACK * 2 ? CIRCLE_SPEED * cruise : 0;
    let vx = player.vx + ux * closing - uy * circle;
    let vy = player.vy + uy * closing + ux * circle;
    const speed = Math.hypot(vx, vy);
    const max = cruise * MAX_SPEED_FACTOR;
    if (speed > max) {
        vx *= max / speed;
        vy *= max / speed;
    }
    return {x: vx, y: vy};
}

/**
 * Sidesteps the first player bullet heading this way, unless the ship's class shrugs it off. Returns a unit direction.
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
        const incoming = (ship.x - b.x) * (b.vx - ship.vx) + (ship.y - b.y) * (b.vy - ship.vy) > 0;
        if (incoming && game.rng() > DODGE_IGNORE[ship.aiClass]) {
            ship.dodgeCooldown = DODGE_COOLDOWN;
            const angle = Math.atan2(b.vy, b.vx) + (game.rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
            return {x: Math.cos(angle), y: Math.sin(angle)};
        }
    }
    return null;
}

/**
 * Aims at where the player will be when the shot arrives, and fires now and then. Assaults carrying a torpedo
 * launch it at close range.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Ship} player
 * @param {number} dist
 */
function engage(game, ship, player, dist) {
    const c = centerOf(ship);
    const p = centerOf(player);
    const weapon = ship.weapons[ship.weaponIndex];
    const speed = weapon && weapon !== 'laser' ? GUNS[weapon].speed : Infinity;
    const rel = {x: p.x - c.x, y: p.y - c.y};
    const vel = {x: player.vx - ship.vx, y: player.vy - ship.vy};
    const time = (interceptTime(rel, vel, speed) ?? 0) * LEAD_SKILL[ship.aiClass];
    ship.aimAngle =
        Math.atan2(rel.y + vel.y * time, rel.x + vel.x * time) +
        (game.rng() - 0.5) * AIM_ERROR[ship.aiClass] * game.difficulty.enemyAimError;

    if (ship.weapons[1] === 'torpedo' && dist < TORPEDO_RANGE && game.rng() < TORPEDO_CHANCE) {
        ship.weaponIndex = 1;
        shoot(game, ship);
        ship.weaponIndex = 0;
        return;
    }
    const interval = weapon ? FIRE_INTERVAL[weapon] : FIRE_INTERVAL.pistol;
    const restraint = ship.aiClass === 'sniper' ? 0.5 : 0.7;
    const trigger = (1 - restraint) * game.difficulty.enemyFireRate;
    if (dist < ship.aggroRange * 0.8 && Math.floor(ship.aiTimer) % interval === 0 && game.rng() < trigger) {
        if (weapon === 'laser') {
            ship.beamTimer = BEAM_FRAMES;
        } else {
            shoot(game, ship);
        }
    }
}

/**
 * Sends a ship wandering off in a random direction when it has been pushing without moving.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Vec} velocity
 * @param {number} dt
 */
function detectStuck(game, ship, velocity, dt) {
    const moved = Math.hypot(ship.x - ship.lastX, ship.y - ship.lastY);
    if (moved < 0.5 && (velocity.x !== 0 || velocity.y !== 0)) {
        ship.stuckTimer += dt;
    } else {
        ship.stuckTimer = 0;
    }
    if (ship.stuckTimer > STUCK_FRAMES) {
        ship.wanderTimer = WANDER_FRAMES;
        ship.stuckTimer = 0;
        ship.wanderAngle = game.rng() * Math.PI * 2;
    }
    ship.lastX = ship.x;
    ship.lastY = ship.y;
}
