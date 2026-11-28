// Bullets, torpedoes, bombs and laser beams: free fall under gravity and through wormholes, guidance, point defense and impacts.

import {damageAsteroid} from './asteroids.js';
import {hitsObstacle} from './collision.js';
import {burst, explode, floatText, playSound, TEXT_INFO, tracer} from './effects.js';
import {moveFreely} from './motion.js';
import {centerOf, damageShip, hitDamage} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Bullet} Bullet
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Vec} Vec
 */

const BOMB_RADIUS = 120;
/** A round's momentum is small next to a suited astronaut's: a hit nudges, it does not throw you off course. */
const KNOCKBACK = 0.01;
/** Kinetic damage scales with the impact speed squared, between these multiples of a shot's rated damage. */
const MIN_KINETIC = 0.2;
const MAX_KINETIC = 3;
/** Torpedo guidance: the navigation constant, the most it can turn per frame and the delta-v it carries. */
const NAVIGATION_GAIN = 4;
const TORPEDO_ACCEL = 0.45;
export const TORPEDO_DELTA_V = 30;
const SEEKER_RANGE = 900;
const SEEKER_CONE = 0.6;
/** Point defense: how far it reaches, frames between shots, the chance each shot kills, and its waste heat. */
export const PD_RANGE = 220;
const PD_INTERVAL = 6;
const PD_HIT_CHANCE = 0.35;
const PD_HEAT = 3;

/** @type {Record<Bullet['kind'], {size: number, timer: number}>} */
const KINDS = {
    normal: {size: 4, timer: 60},
    torpedo: {size: 6, timer: 300},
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
        muzzle: speed,
        size: KINDS[kind].size,
        timer: KINDS[kind].timer,
        throat: null,
        target: null,
        fuel: kind === 'torpedo' ? TORPEDO_DELTA_V : 0,
    });
}

/**
 * Damage from a kinetic round of rated damage fired at muzzle speed, hitting at impact speed relative to its target:
 * kinetic energy goes as speed squared, so a head-on shot hits far harder than one chasing a target that runs away.
 * @param {number} damage
 * @param {number} muzzle
 * @param {number} impact
 */
export function kineticDamage(damage, muzzle, impact) {
    if (muzzle <= 0) {
        return damage;
    }
    return damage * Math.max(MIN_KINETIC, Math.min(MAX_KINETIC, (impact / muzzle) ** 2));
}

/**
 * Proportional navigation, the homing law real missiles fly: accelerate across the line of sight by N times the
 * closing speed times how fast that line turns. r and v are the target's position and velocity relative to the
 * missile. Returns the commanded acceleration, capped at limit.
 * @param {Vec} r
 * @param {Vec} v
 * @param {number} limit
 * @returns {Vec}
 */
export function proportionalNavigation(r, v, limit) {
    const dist2 = r.x * r.x + r.y * r.y;
    if (dist2 === 0) {
        return {x: 0, y: 0};
    }
    const dist = Math.sqrt(dist2);
    const closing = -(r.x * v.x + r.y * v.y) / dist;
    const losRate = (r.x * v.y - r.y * v.x) / dist2;
    const across = NAVIGATION_GAIN * Math.max(closing, 1) * losRate;
    // When it is not yet closing, also push straight at the target.
    const along = closing < 2 ? limit : 0;
    let ax = (-r.y / dist) * across + (r.x / dist) * along;
    let ay = (r.x / dist) * across + (r.y / dist) * along;
    const a = Math.hypot(ax, ay);
    if (a > limit) {
        ax *= limit / a;
        ay *= limit / a;
    }
    return {x: ax, y: ay};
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
 * The ship's point defense gun shoots at the nearest hostile torpedo in reach, a few times a second, warming the hull.
 * @param {Game} game
 * @param {Ship} ship
 */
export function pointDefense(game, ship) {
    if (ship.pdCooldown > 0 || ship.systems.weapons <= 0) {
        return;
    }
    const c = centerOf(ship);
    let best = null;
    let bestDist = PD_RANGE;
    for (const p of game.projectiles) {
        if (p.kind === 'torpedo' && p.owner !== ship && p.timer > 0) {
            const dist = Math.hypot(p.x - c.x, p.y - c.y);
            if (dist < bestDist) {
                best = p;
                bestDist = dist;
            }
        }
    }
    if (!best) {
        return;
    }
    ship.pdCooldown = PD_INTERVAL;
    ship.temp += PD_HEAT;
    tracer(game, c.x, c.y, best.x, best.y);
    if (game.rng() < PD_HIT_CHANCE * ship.systems.weapons) {
        best.timer = -1;
        explode(game, best.x, best.y, best.vx, best.vy, 0.5);
        if (ship.isPlayer) {
            floatText(game, best.x, best.y - 12, 'TORPEDO DOWN', TEXT_INFO);
        }
    }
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
    const thrust = b.kind === 'torpedo' ? guide(game, b, dt) : undefined;
    const {captured, transited} = moveFreely(game, b, dt, thrust);
    if (captured) {
        b.timer = -1;
        burst(game, b.x, b.y, '#ffd8a8', 4, 2);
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
        if (b.kind === 'torpedo') {
            detonate(game, b);
        } else {
            burst(game, b.x, b.y, '#ffd8a8', 5, 3, true);
        }
    }
    hitShips(game, b);
}

/**
 * Finds a target with the torpedo's seeker, then steers at it by proportional navigation while delta-v lasts.
 * @param {Game} game
 * @param {Bullet} b
 * @param {number} dt
 * @returns {Vec | undefined}
 */
function guide(game, b, dt) {
    if (!b.target || b.target.hp <= 0) {
        b.target = seek(game, b);
    }
    if (!b.target || b.fuel <= 0) {
        return undefined;
    }
    const c = centerOf(b.target);
    const a = proportionalNavigation({x: c.x - b.x, y: c.y - b.y}, {x: b.target.vx - b.vx, y: b.target.vy - b.vy}, TORPEDO_ACCEL);
    const used = Math.hypot(a.x, a.y) * dt;
    if (used > b.fuel) {
        const scale = b.fuel / used;
        b.fuel = 0;
        return {x: a.x * scale, y: a.y * scale};
    }
    b.fuel -= used;
    return a;
}

/**
 * The nearest ship other than the shooter inside the seeker's cone ahead of the torpedo.
 * @param {Game} game
 * @param {Bullet} b
 */
function seek(game, b) {
    const heading = Math.atan2(b.vy - b.owner.vy, b.vx - b.owner.vx);
    let best = null;
    let bestDist = SEEKER_RANGE;
    for (const ship of game.ships) {
        if (ship === b.owner || ship.hp <= 0 || ship.isPlayer === b.owner.isPlayer) {
            continue;
        }
        const c = centerOf(ship);
        const dist = Math.hypot(c.x - b.x, c.y - b.y);
        const off = Math.atan2(c.y - b.y, c.x - b.x) - heading;
        if (dist < bestDist && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < SEEKER_CONE) {
            best = ship;
            bestDist = dist;
        }
    }
    return best;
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
    const impact = Math.hypot(b.vx - ast.vx, b.vy - ast.vy);
    damageAsteroid(game, ast, b.kind === 'normal' ? kineticDamage(b.damage, b.muzzle, impact) : b.damage, b.x, b.y);
    b.timer = -1;
    if (b.kind === 'torpedo') {
        detonate(game, b);
    }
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
        const from = Math.atan2(-(b.vy - ship.vy), -(b.vx - ship.vx));
        if (ship.deflector && b.kind !== 'torpedo') {
            const angle = Math.atan2(b.y - (ship.y + ship.h / 2), b.x - (ship.x + ship.w / 2));
            const speed = Math.hypot(b.vx, b.vy) * 1.1;
            b.vx = Math.cos(angle) * speed;
            b.vy = Math.sin(angle) * speed;
            b.owner = ship;
            burst(game, b.x, b.y, '#bfe6ff', 8, 4, true);
            playSound(game, 'deflect');
            floatText(game, ship.x + ship.w / 2, ship.y, 'DEFLECTED', TEXT_INFO);
            continue;
        }
        const impact = Math.hypot(b.vx - ship.vx, b.vy - ship.vy);
        const damage = b.kind === 'normal' ? kineticDamage(b.damage, b.muzzle, impact) : b.damage;
        damageShip(game, ship, hitDamage(game, b.owner, ship, damage), (b.vx - ship.vx) * KNOCKBACK, (b.vy - ship.vy) * KNOCKBACK, from);
        b.timer = -1;
        if (b.kind === 'torpedo') {
            detonate(game, b);
        }
    }
}

/**
 * @param {Game} game
 * @param {Bullet} b
 */
function detonateBomb(game, b) {
    detonate(game, b, 1.6);
    for (const ship of game.ships) {
        const dx = ship.x + ship.w / 2 - b.x;
        const dy = ship.y + ship.h / 2 - b.y;
        if (ship.hp > 0 && Math.hypot(dx, dy) < BOMB_RADIUS) {
            damageShip(game, ship, hitDamage(game, b.owner, ship, b.damage), dx * 0.15, dy * 0.15, Math.atan2(-dy, -dx));
        }
    }
}

/**
 * @param {Game} game
 * @param {Bullet} b
 * @param {number} [scale]
 */
function detonate(game, b, scale = 1.2) {
    explode(game, b.x, b.y, b.vx, b.vy, scale);
    game.shake = 10;
    playSound(game, 'explosion', 'large');
}
