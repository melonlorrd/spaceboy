// Fire control: the locked target, where to lead it, and where the current weapon's shot would actually go.

import {hitsObstacle} from './collision.js';
import {advance} from './gravity.js';
import {centerOf} from './ship.js';
import {GUNS, muzzleOf, traceLaser} from './weapons.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Targeting} Targeting
 * @typedef {import('../types.js').Vec} Vec
 */

/** Targets further than this, in px, are not locked. */
export const LOCK_RANGE = 1400;
/** How much being off the aim line counts against a target, in px of range per radian. */
const OFF_AIM_PENALTY = 900;
const SHOT_STEP = 3;
const SHOT_FRAMES = {normal: 60, torpedo: 150};
const STILL = 0.05;

/**
 * Everything fire control works out for the player this frame.
 * @param {Game} game
 * @returns {Targeting}
 */
export function targeting(game) {
    const ship = game.ships[0];
    const target = lockTarget(game, ship);
    const c = centerOf(ship);
    const weapon = ship.weapons[ship.weaponIndex];
    const speed = Math.hypot(ship.vx, ship.vy);
    const shot = shotPath(game, ship);
    const base = {
        shotPath: shot.path,
        shotEnd: shot.end,
        prograde: speed > STILL ? Math.atan2(ship.vy, ship.vx) : null,
        speed,
        thrust: ship.thrusting ? thrustAngle(ship) : null,
    };
    if (!target) {
        return {target: null, range: 0, closing: 0, closestFrames: 0, lead: null, ...base};
    }
    const t = centerOf(target);
    const rel = {x: t.x - c.x, y: t.y - c.y};
    const vel = {x: target.vx - ship.vx, y: target.vy - ship.vy};
    const range = Math.hypot(rel.x, rel.y);
    const muzzle = weapon && weapon !== 'laser' ? GUNS[weapon].speed : Infinity;
    const time = interceptTime(rel, vel, muzzle);
    return {
        target,
        range,
        closing: range > 0 ? -(rel.x * vel.x + rel.y * vel.y) / range : 0,
        closestFrames: closestApproach(rel, vel),
        lead: time === null ? null : {x: t.x + vel.x * time, y: t.y + vel.y * time},
        ...base,
    };
}

/**
 * The enemy fire control locks: the nearest one within range, preferring targets close to the aim line.
 * @param {Game} game
 * @param {Ship} ship
 */
export function lockTarget(game, ship) {
    const c = centerOf(ship);
    let best = null;
    let bestScore = Infinity;
    for (const other of game.ships) {
        if (other === ship || other.hp <= 0 || other.isPlayer === ship.isPlayer) {
            continue;
        }
        const o = centerOf(other);
        const dist = Math.hypot(o.x - c.x, o.y - c.y);
        if (dist > LOCK_RANGE) {
            continue;
        }
        const off = Math.abs(
            Math.atan2(
                Math.sin(Math.atan2(o.y - c.y, o.x - c.x) - ship.aimAngle),
                Math.cos(Math.atan2(o.y - c.y, o.x - c.x) - ship.aimAngle),
            ),
        );
        const score = dist + off * OFF_AIM_PENALTY;
        if (score < bestScore) {
            best = other;
            bestScore = score;
        }
    }
    return best;
}

/**
 * The time in frames for a shot leaving at speed (relative to the shooter) to meet a target at relative position r
 * moving at relative velocity v, solving |r + v t| = speed t; null if it can never catch it. Infinite speed (a laser)
 * gives 0.
 * @param {Vec} r
 * @param {Vec} v
 * @param {number} speed
 */
export function interceptTime(r, v, speed) {
    if (!Number.isFinite(speed)) {
        return 0;
    }
    const a = v.x * v.x + v.y * v.y - speed * speed;
    const b = 2 * (r.x * v.x + r.y * v.y);
    const c = r.x * r.x + r.y * r.y;
    if (Math.abs(a) < 1e-9) {
        return b < 0 ? -c / b : null;
    }
    const disc = b * b - 4 * a * c;
    if (disc < 0) {
        return null;
    }
    const root = Math.sqrt(disc);
    const times = [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((t) => t > 0);
    return times.length > 0 ? Math.min(...times) : null;
}

/**
 * Frames until two things at relative position r and velocity v are closest, or 0 if they are already separating.
 * @param {Vec} r
 * @param {Vec} v
 */
export function closestApproach(r, v) {
    const v2 = v.x * v.x + v.y * v.y;
    if (v2 === 0) {
        return 0;
    }
    return Math.max(0, -(r.x * v.x + r.y * v.y) / v2);
}

/**
 * Where a shot from the current weapon would go, falling under gravity with the ship's velocity added, until it
 * runs out of time, hits something or crosses a horizon. The laser's path is its bent beam.
 * @param {Game} game
 * @param {Ship} ship
 * @returns {{path: Vec[], end: Targeting['shotEnd']}}
 */
export function shotPath(game, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    const muzzle = muzzleOf(ship);
    if (!weapon) {
        return {path: [], end: 'clear'};
    }
    if (weapon === 'laser') {
        let end = /** @type {Targeting['shotEnd']} */ ('clear');
        const paths = traceLaser(
            game,
            muzzle,
            ship.aimAngle,
            () => {},
            () => {
                end = 'impact';
            },
        );
        return {path: paths[0] ?? [], end};
    }
    const gun = GUNS[weapon];
    const m = {
        x: muzzle.x,
        y: muzzle.y,
        vx: ship.vx + Math.cos(ship.aimAngle) * gun.speed,
        vy: ship.vy + Math.sin(ship.aimAngle) * gun.speed,
    };
    const path = [{x: m.x, y: m.y}];
    const frames = SHOT_FRAMES[weapon === 'torpedo' ? 'torpedo' : 'normal'];
    for (let t = 0; t < frames; t += SHOT_STEP) {
        if (advance(game, m, SHOT_STEP)) {
            path.push({x: m.x, y: m.y});
            return {path, end: 'horizon'};
        }
        path.push({x: m.x, y: m.y});
        if (hitsObstacle(game, m.x, m.y, 1, 1)) {
            return {path, end: 'impact'};
        }
    }
    return {path, end: 'clear'};
}

/**
 * The direction the engines push, from the burn the ship reports.
 * @param {Ship} ship
 */
function thrustAngle(ship) {
    const along = ship.burn.main - ship.burn.reverse;
    return ship.aimAngle + Math.atan2(ship.burn.lateral, along);
}
