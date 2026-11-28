// Ships: the player and enemy mercenaries, their subsystems, damage, thrust, collisions and movement.

import {spawnCrate} from './crates.js';
import {burst, exhaust, explode, floatText, playSound, rcsPuff, TEXT_GAIN} from './effects.js';
import {gravityAt} from './gravity.js';
import {moveBox} from './motion.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').AiClass} AiClass
 * @typedef {import('../types.js').SystemName} SystemName
 * @typedef {import('../types.js').Vec} Vec
 */

const SHIP_SIZE = 38;

const CRUISE_SPEED = 9;
const BOOST_SPEED = 15;
/** The engines' push in px per frame^2 without the afterburner. */
export const MAX_ACCEL = 0.8;
const BOOST_ACCEL = 1.3;
const RESPONSE_FRAMES = 6;
const VISIBLE_THRUST = 0.03;
/** Power spent per px/frame of velocity change the afterburner delivers: energy is paid for delta-v, not for speed. */
export const BOOST_COST_PER_DV = 1.6;
/** After running the tank dry, the afterburner relights only once power is back to this level. */
export const BOOST_RESTART = 25;
/** Waste heat the afterburner dumps into the hull, in kelvin per px/frame of delta-v. */
export const BOOST_HEAT_PER_DV = 4;
const FUEL_REGEN = 0.8;
const BOUNCE = 0.45;
const MAX_SHAKE_FROM_HITS = 15;
/** Collisions slower than this, in px per frame, only bump; faster ones do damage that grows as the closing speed squared. */
export const SAFE_IMPACT_SPEED = 2.5;
const IMPACT_DAMAGE = 0.5;
/** However hard the crash, one collision takes at most this much hull, so a bump at speed is never instant death. */
export const MAX_IMPACT_DAMAGE = 40;
/** Fraction of a subsystem's health a hit takes, per hull point of damage. */
const SYSTEM_DAMAGE_PER_HP = 1 / 60;
/** Damage control slowly patches every subsystem back up, per frame. */
const SYSTEM_REPAIR = 0.0004;
/** How long a hit's direction stays on the HUD ring. */
export const HIT_ARC_FRAMES = 50;
const SALVAGE_CHANCE = 0.3;
const RCS_OFFSET = 15;
const MAIN_ENGINE_OFFSET = 22;

/** In explore mode the jetpack has this many times the thrust, enough to climb out of any star, at no cost. */
export const EXPLORE_THRUST = 8;
/** Spaceboy's suit is far tougher than a mercenary's. */
export const PLAYER_HP = 200;
/** Torpedoes Spaceboy starts with; crates bring more. */
export const PLAYER_TORPEDOES = 4;

/** @type {Record<AiClass, number>} */
const BOUNTY = {grunt: 1500, assault: 1800, sniper: 2000};

/** Faction stripe colours: muted, like paint on a hull rather than a sticker. */
/** @type {Record<AiClass, {maxHp: number, color: string, speedMod: number, preferDist: number, aggroRange: number}>} */
const ENEMY_CLASSES = {
    grunt: {maxHp: 50, color: '#9a4a4a', speedMod: 1, preferDist: 250, aggroRange: 600},
    assault: {maxHp: 60, color: '#a8533b', speedMod: 1.2, preferDist: 150, aggroRange: 600},
    sniper: {maxHp: 40, color: '#8a5a6e', speedMod: 0.8, preferDist: 450, aggroRange: 800},
};
const PLAYER_STRIPE = '#4f7aa3';

/**
 * @param {number} x
 * @param {number} y
 * @param {boolean} isPlayer
 * @param {AiClass} [aiClass]
 * @returns {Ship}
 */
export function createShip(x, y, isPlayer, aiClass = 'grunt') {
    const stats = isPlayer
        ? {maxHp: PLAYER_HP, color: PLAYER_STRIPE, speedMod: 1, preferDist: 250, aggroRange: 600}
        : ENEMY_CLASSES[aiClass];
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
        torpedoes: isPlayer ? PLAYER_TORPEDOES : 0,
        weapons: ['laser', 'torpedo'],
        weaponIndex: 0,
        speedMod: stats.speedMod,
        preferDist: stats.preferDist,
        aggroRange: stats.aggroRange,
        color: stats.color,
        aimAngle: 0,
        thrusting: false,
        boosting: false,
        burn: {main: 0, reverse: 0, lateral: 0},
        engineHeat: 0,
        temp: 300,
        radiators: false,
        holding: false,
        laserLocked: false,
        activeSensors: isPlayer,
        systems: {engine: 1, sensors: 1, radiators: 1, reactor: 1, weapons: 1},
        beam: false,
        beamTimer: 0,
        pdCooldown: 0,
        hitArcs: [],
        track: [],
        deflector: false,
        deflectorTimer: 0,
        flashTimer: 0,
        fireCooldown: 0,
        swapCooldown: 0,
        aiTimer: 0,
        alertTimer: 0,
        dodgeCooldown: 0,
        wanderTimer: 0,
        wanderAngle: 0,
        stuckTimer: 0,
        lastX: x,
        lastY: y,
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
 * The engines' push limit in px per frame^2, cut by engine damage.
 * @param {Ship} ship
 * @param {boolean} boosting
 */
export function engineLimit(ship, boosting) {
    const mod = ship.isPlayer ? 1 : ship.speedMod;
    return (boosting ? BOOST_ACCEL : MAX_ACCEL) * mod * (0.35 + 0.65 * ship.systems.engine);
}

/**
 * The speed the flight computer cruises at.
 * @param {Ship} ship
 * @param {boolean} boosting
 */
export function cruiseSpeed(ship, boosting) {
    return (boosting ? BOOST_SPEED : CRUISE_SPEED) * (ship.isPlayer ? 1 : ship.speedMod);
}

/**
 * Which subsystem a hit from world angle from takes: the bow holds the sensors and guns, the stern the engine and
 * reactor, and the flanks the radiators when they are deployed.
 * @param {Ship} ship
 * @param {number} from direction the hit came from
 * @param {number} roll a random number in [0, 1)
 * @returns {SystemName}
 */
export function systemHit(ship, from, roll) {
    const rel = Math.abs(Math.atan2(Math.sin(from - ship.aimAngle), Math.cos(from - ship.aimAngle)));
    if (rel < Math.PI / 4) {
        return roll < 0.5 ? 'sensors' : 'weapons';
    }
    if (rel > (3 * Math.PI) / 4) {
        return roll < 0.5 ? 'engine' : 'reactor';
    }
    if (ship.radiators && roll < 0.7) {
        return 'radiators';
    }
    return roll < 0.5 ? 'reactor' : 'engine';
}

/**
 * Hurts a ship and knocks it back. A hit with a direction also damages the subsystem facing it and shows on the
 * player's HUD ring. An enemy that drops to zero explodes, pays out its bounty and may leave salvage.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} amount
 * @param {number} knockX
 * @param {number} knockY
 * @param {number | null} [from] world angle the hit came from
 */
export function damageShip(game, ship, amount, knockX, knockY, from = null) {
    if (isGhost(game, ship)) {
        return;
    }
    const wasAlive = ship.hp > 0;
    ship.hp -= amount;
    ship.flashTimer = 5;
    ship.vx += knockX;
    ship.vy += knockY;
    const c = centerOf(ship);
    if (from !== null) {
        const system = systemHit(ship, from, game.rng());
        ship.systems[system] = Math.max(0, ship.systems[system] - amount * SYSTEM_DAMAGE_PER_HP);
        burst(game, c.x + Math.cos(from) * 12, c.y + Math.sin(from) * 12, '#ffd8a8', 4, 4, true);
        if (ship.isPlayer) {
            ship.hitArcs.push({angle: from, life: HIT_ARC_FRAMES});
        }
    }

    if (ship.isPlayer) {
        playSound(game, 'hit');
        game.shake = Math.min(game.shake + Math.min(6, amount * 0.4), MAX_SHAKE_FROM_HITS);
    }

    if (wasAlive && ship.hp <= 0) {
        explode(game, c.x, c.y, ship.vx, ship.vy, 1);
        playSound(game, 'explosion');
        if (!ship.isPlayer) {
            const bounty = BOUNTY[ship.aiClass];
            game.score += bounty;
            game.kills++;
            floatText(game, c.x, ship.y, `+${bounty} W$`, TEXT_GAIN);
            if (game.rng() < SALVAGE_CHANCE) {
                spawnCrate(game, c.x - 10, c.y - 10, 'durability', ship.vx, ship.vy);
            }
        }
    }
}

/**
 * Whether a ship is the player in spectator mode: untouchable, and falling through black holes rather than into them.
 * @param {Game} game
 * @param {Ship} ship
 */
export function isGhost(game, ship) {
    return ship.isPlayer && game.difficulty.spectator;
}

/**
 * Damage a hit from attacker does to target: enemy hits on the player are scaled by the difficulty.
 * @param {Game} game
 * @param {Ship} attacker
 * @param {Ship} target
 * @param {number} amount
 */
export function hitDamage(game, attacker, target, amount) {
    return target.isPlayer && !attacker.isPlayer ? amount * game.difficulty.enemyDamage : amount;
}

/**
 * Counts down a ship's per-frame timers, fades hit markers and lets damage control patch the subsystems.
 * @param {Ship} ship
 * @param {number} dt
 */
export function tickTimers(ship, dt) {
    for (const key of /** @type {const} */ (['flashTimer', 'fireCooldown', 'swapCooldown', 'pdCooldown'])) {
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
    for (const arc of ship.hitArcs) {
        arc.life -= dt;
    }
    ship.hitArcs = ship.hitArcs.filter((a) => a.life > 0);
    for (const key of /** @type {SystemName[]} */ (['engine', 'sensors', 'radiators', 'reactor', 'weapons'])) {
        ship.systems[key] = Math.min(1, ship.systems[key] + SYSTEM_REPAIR * dt);
    }
    ship.beam = false;
}

/**
 * Engines off: the ship coasts in free fall, the engine bell cools, and the reactor recharges.
 * @param {Ship} ship
 * @param {number} dt
 * @returns {Vec}
 */
export function coast(ship, dt) {
    ship.thrusting = false;
    ship.boosting = false;
    ship.burn = {main: 0, reverse: 0, lateral: 0};
    ship.engineHeat = Math.max(0, ship.engineHeat - 0.008 * dt);
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + FUEL_REGEN * (0.25 + 0.75 * ship.systems.reactor) * dt);
    return {x: 0, y: 0};
}

/**
 * The flight computer, steering by direction: cruise in direction (dx, dy), or stop when there is no input.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dx
 * @param {number} dy
 * @param {boolean} boostHeld
 * @param {number} dt
 * @returns {Vec}
 */
export function thrust(game, ship, dx, dy, boostHeld, dt) {
    const boosting = boostReady(ship, boostHeld);
    const speed = cruiseSpeed(ship, boosting);
    const length = Math.hypot(dx, dy) || 1;
    return thrustToward(game, ship, (dx / length) * speed, (dy / length) * speed, boostHeld, dt);
}

/**
 * The flight computer, steering by velocity: fires the engines to bring the ship to (targetVx, targetVy) while
 * cancelling local gravity. It can only push as hard as the engines allow, so a strong enough pull still wins.
 * Returns the engine acceleration. The push is split between the main engine at the stern and the reaction control
 * thrusters, by how it lines up with the bow. The afterburner spends power for every bit of velocity change it
 * delivers and heats the hull; once the tank runs dry it stays off until power recovers, and power only recovers
 * while the afterburner is released.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} targetVx
 * @param {number} targetVy
 * @param {boolean} boostHeld
 * @param {number} dt
 * @returns {Vec}
 */
export function thrustToward(game, ship, targetVx, targetVy, boostHeld, dt) {
    const c = centerOf(ship);
    const g = ship.throat ? {x: 0, y: 0} : gravityAt(game, c.x, c.y, ship.vx, ship.vy, isGhost(game, ship));
    return fire(game, ship, (targetVx - ship.vx) / RESPONSE_FRAMES - g.x, (targetVy - ship.vy) / RESPONSE_FRAMES - g.y, boostHeld, dt);
}

/**
 * Steering while coasting: push towards the stick direction until the ship moves that way at cruise speed, and trim
 * drift sideways, but leave gravity alone. Nothing brakes a fall the pilot is steering into, so a dive into a well
 * keeps the speed the well gives it.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dx
 * @param {number} dy
 * @param {boolean} boostHeld
 * @param {number} dt
 * @returns {Vec}
 */
export function steer(game, ship, dx, dy, boostHeld, dt) {
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const along = ship.vx * ux + ship.vy * uy;
    const sideX = ship.vx - along * ux;
    const sideY = ship.vy - along * uy;
    const speedUp = Math.max(0, cruiseSpeed(ship, boostReady(ship, boostHeld)) - along) / RESPONSE_FRAMES;
    return fire(game, ship, ux * speedUp - sideX / RESPONSE_FRAMES, uy * speedUp - sideY / RESPONSE_FRAMES, boostHeld, dt);
}

/**
 * Fires the engines for an asked-for acceleration, capped at what they can deliver; splits it between the main
 * nozzles and the thrusters, heats the nozzles, and pays the afterburner's power and waste heat. Returns what was
 * delivered.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} wantX
 * @param {number} wantY
 * @param {boolean} boostHeld
 * @param {number} dt
 * @returns {Vec}
 */
function fire(game, ship, wantX, wantY, boostHeld, dt) {
    const boosting = boostReady(ship, boostHeld);
    const c = centerOf(ship);
    let ax = wantX;
    let ay = wantY;
    const ghost = isGhost(game, ship);
    const limit = engineLimit(ship, boosting) * (ghost ? EXPLORE_THRUST : 1);
    const accel = Math.hypot(ax, ay);
    if (accel > limit) {
        ax *= limit / accel;
        ay *= limit / accel;
    }
    const delivered = Math.min(accel, limit);

    ship.thrusting = delivered > VISIBLE_THRUST;
    ship.burn = splitBurn(ship.aimAngle, ax, ay, engineLimit(ship, false));
    ship.engineHeat = Math.max(0, Math.min(1, ship.engineHeat + (ship.burn.main * (boosting ? 0.06 : 0.03) - 0.008) * dt));
    if (ship.thrusting) {
        emitExhaust(game, ship, c, boosting);
    }
    if (boosting && !ghost) {
        ship.fuel = Math.max(0, ship.fuel - BOOST_COST_PER_DV * delivered * dt);
        ship.temp += BOOST_HEAT_PER_DV * delivered * dt;
    } else if (!(ship.isPlayer && boostHeld)) {
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + FUEL_REGEN * (0.25 + 0.75 * ship.systems.reactor) * dt);
    }
    ship.boosting = boosting && ship.fuel > 0;
    return {x: ax, y: ay};
}

/**
 * Splits an engine acceleration into the main engine (along the bow), the nose thrusters (braking against it) and
 * the side thrusters, each as a fraction of limit.
 * @param {number} bow ship heading in radians
 * @param {number} ax
 * @param {number} ay
 * @param {number} limit
 */
export function splitBurn(bow, ax, ay, limit) {
    const fx = Math.cos(bow);
    const fy = Math.sin(bow);
    const along = (ax * fx + ay * fy) / limit;
    const lateral = (-ax * fy + ay * fx) / limit;
    return {main: Math.max(0, along), reverse: Math.max(0, -along), lateral};
}

/**
 * Moves a ship under gravity and its engines, then pushes it out of any planet or asteroid it ran into, bouncing off
 * with the relative velocity along the contact reversed and reduced. Hitting something fast hurts.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 * @param {Vec} engine
 */
export function move(game, ship, dt, engine) {
    const ghost = isGhost(game, ship);
    const result = moveBox(game, ship, dt, engine, ghost);
    if (!ship.throat && !ghost) {
        const radius = ship.w / 2;
        for (const body of game.bodies) {
            if (body.type === 'planet') {
                ram(game, ship, bounceOff(ship, body, body.radius + radius), body);
            }
        }
        for (const ast of game.asteroids) {
            if (!ast.dead) {
                ram(game, ship, bounceOff(ship, ast, ast.radius + radius - 2), ast);
            }
        }
    }
    return result;
}

/**
 * Hull damage from a collision at a closing speed in px per frame: nothing below a gentle bump, then growing as the
 * kinetic energy, the closing speed squared, up to a ceiling the hull's armour absorbs.
 * @param {number} closing
 */
export function impactDamage(closing) {
    return Math.min(MAX_IMPACT_DAMAGE, Math.max(0, closing - SAFE_IMPACT_SPEED) ** 2 * IMPACT_DAMAGE);
}

/**
 * Ships that touch bounce apart, and both take damage from the closing speed.
 * @param {Game} game
 */
export function collideShips(game) {
    const ships = game.ships.filter((s) => s.hp > 0 && !s.throat);
    for (let i = 0; i < ships.length; i++) {
        for (let j = i + 1; j < ships.length; j++) {
            const a = ships[i];
            const b = ships[j];
            const ca = centerOf(a);
            const cb = centerOf(b);
            const dx = cb.x - ca.x;
            const dy = cb.y - ca.y;
            const dist = Math.hypot(dx, dy);
            const contact = (a.w + b.w) / 2 - 4;
            if (dist >= contact || dist === 0) {
                continue;
            }
            const nx = dx / dist;
            const ny = dy / dist;
            const push = (contact - dist) / 2;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
            const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            if (closing <= 0) {
                continue;
            }
            const impulse = ((1 + BOUNCE) * closing) / 2;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            const damage = impactDamage(closing);
            if (damage > 0) {
                damageShip(game, a, damage, 0, 0, Math.atan2(ny, nx));
                damageShip(game, b, damage, 0, 0, Math.atan2(-ny, -nx));
            }
        }
    }
}

/**
 * @param {Ship} ship
 * @param {boolean} boostHeld
 */
function boostReady(ship, boostHeld) {
    const ready = ship.boosting ? ship.fuel > 0 : ship.fuel >= BOOST_RESTART;
    return ship.isPlayer && boostHeld && ready;
}

/**
 * Plasma from the main engine at the stern, and cold gas puffs from the thrusters doing the rest.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Vec} c
 * @param {boolean} boosting
 */
function emitExhaust(game, ship, c, boosting) {
    const fx = Math.cos(ship.aimAngle);
    const fy = Math.sin(ship.aimAngle);
    const {main, reverse, lateral} = ship.burn;
    if (main > 0.05) {
        const back = ship.aimAngle + Math.PI;
        exhaust(game, c.x - fx * MAIN_ENGINE_OFFSET, c.y - fy * MAIN_ENGINE_OFFSET, back, boosting, boosting ? 3 : main > 0.5 ? 2 : 1);
    }
    const rng = game.rng;
    if (reverse > 0.05 && rng() < reverse) {
        rcsPuff(game, c.x + fx * RCS_OFFSET, c.y + fy * RCS_OFFSET, ship.aimAngle, ship.vx, ship.vy);
    }
    if (Math.abs(lateral) > 0.05 && rng() < Math.abs(lateral)) {
        const side = lateral > 0 ? -1 : 1;
        const out = ship.aimAngle + (side * Math.PI) / 2;
        rcsPuff(game, c.x + Math.cos(out) * RCS_OFFSET * 0.7, c.y + Math.sin(out) * RCS_OFFSET * 0.7, out, ship.vx, ship.vy);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} closing
 * @param {{x: number, y: number}} obstacle
 */
function ram(game, ship, closing, obstacle) {
    const damage = impactDamage(closing);
    if (damage > 0) {
        const c = centerOf(ship);
        damageShip(game, ship, damage, 0, 0, Math.atan2(obstacle.y - c.y, obstacle.x - c.x));
    }
}

/**
 * Returns the closing speed if the ship hit the obstacle, else 0.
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
        return 0;
    }
    const nx = dx / dist;
    const ny = dy / dist;
    ship.x += nx * (contact - dist);
    ship.y += ny * (contact - dist);
    const closing = (ship.vx - obstacle.vx) * nx + (ship.vy - obstacle.vy) * ny;
    if (closing < 0) {
        ship.vx -= (1 + BOUNCE) * closing * nx;
        ship.vy -= (1 + BOUNCE) * closing * ny;
        return -closing;
    }
    return 0;
}
