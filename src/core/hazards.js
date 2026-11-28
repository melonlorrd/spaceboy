// What space does to a ship: wormhole transit, black hole tides and horizons, stellar heat, pulsar beams and lava worlds.

import {burst, floatText, playSound, tidalDisruption} from './effects.js';
import {accelerateTowards, BLACK_HOLE_PULL, BLACK_HOLE_SWIRL, BODY_PULL, pullStrength, swirlStrength, WORMHOLE_PULL} from './gravity.js';
import {updateSectors} from './sectors.js';
import {centerOf, damageShip, isShielded} from './ship.js';
import {partnerOf} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Wormhole} Wormhole
 */

const TRANSIT_DAMAGE = 10;
const SHIELDED_TRANSIT_DAMAGE = 4;
const TRANSIT_IMMUNITY = 60;
const MAX_STRETCH = 3.8;
const PULSAR_REACH = 1200;
const PULSAR_BEAM_HALF_WIDTH = 0.12;
const SINGULARITY_BOUNTY = 3000;
const INCINERATION_BOUNTY = 1500;

/**
 * Applies every hazard to a ship for one frame.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
export function applyHazards(game, ship, dt) {
    applyWormholes(game, ship, dt);
    ship.stretch = null;
    applyBlackHoles(game, ship, dt);
    for (const body of game.bodies) {
        applyBody(game, ship, body, dt);
    }
}

/**
 * Whether a ship at shipAngle around a pulsar sits inside either of its two opposite beams.
 * @param {number} shipAngle
 * @param {number} beamAngle
 */
export function inPulsarBeam(shipAngle, beamAngle) {
    const opposite = (beamAngle + Math.PI) % (Math.PI * 2);
    return angleBetween(shipAngle, beamAngle) < PULSAR_BEAM_HALF_WIDTH || angleBetween(shipAngle, opposite) < PULSAR_BEAM_HALF_WIDTH;
}

/**
 * The absolute difference between two angles, in [0, PI].
 * @param {number} a
 * @param {number} b
 */
export function angleBetween(a, b) {
    return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
function applyWormholes(game, ship, dt) {
    for (const wh of game.wormholes) {
        if (ship.teleportCooldown > 0) {
            return;
        }
        const c = centerOf(ship);
        const dist = Math.hypot(wh.x - c.x, wh.y - c.y);
        accelerateTowards(ship, c, wh, pullStrength(WORMHOLE_PULL.ship, dist, wh.pullRadius) * dt);
        if (dist < wh.shadowRadius + 6) {
            transit(game, ship, wh);
            return;
        }
    }
}

/**
 * Sends a ship through a wormhole and throws it out beyond the exit mouth so it cannot fall straight back in.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Wormhole} wh
 */
function transit(game, ship, wh) {
    const exit = partnerOf(game, wh);
    const c = centerOf(ship);
    playSound(game, 'wormholeEnter');
    burst(game, c.x, c.y, '#cfe8ff', 20, 5, true);

    if (!ship.isPlayer) {
        damageShip(game, ship, TRANSIT_DAMAGE, 0, 0);
    } else if (isShielded(ship)) {
        ship.hp = Math.max(0, ship.hp - SHIELDED_TRANSIT_DAMAGE);
        floatText(game, exit.x, exit.y - 55, `TIDAL SHEAR: -${SHIELDED_TRANSIT_DAMAGE} HP (SHIELDED)`, '#9b59b6', 15);
    } else {
        ship.hp = Math.max(0, ship.hp - TRANSIT_DAMAGE);
        floatText(game, exit.x, exit.y - 55, `WORMHOLE TRANSIT: -${TRANSIT_DAMAGE} HP`, '#e74c3c', 16);
        game.shake = Math.max(game.shake, 10);
        playSound(game, 'hit');
    }

    const speed = Math.hypot(ship.vx, ship.vy);
    const angle = speed > 0.5 ? Math.atan2(ship.vy, ship.vx) : ship.aimAngle;
    const ejectSpeed = Math.max(speed * 1.25, 5.5);
    const exitDist = exit.radius + 38;
    ship.x = exit.x + Math.cos(angle) * exitDist - ship.w / 2;
    ship.y = exit.y + Math.sin(angle) * exitDist - ship.h / 2;
    ship.vx = Math.cos(angle) * ejectSpeed;
    ship.vy = Math.sin(angle) * ejectSpeed;
    ship.teleportCooldown = TRANSIT_IMMUNITY;
    updateSectors(game, ship.x, ship.y);

    burst(game, exit.x, exit.y, '#ffffff', 25, 6, true);
    playSound(game, 'wormholeExit');
    if (ship.isPlayer && ship.hp > 0) {
        game.shake = Math.max(game.shake, 8);
        floatText(game, exit.x, exit.y - 35, 'WARP EXPULSION +25%!', '#e6f3ff', 16);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
function applyBlackHoles(game, ship, dt) {
    for (const bh of game.blackHoles) {
        const c = centerOf(ship);
        const dist = Math.hypot(bh.x - c.x, bh.y - c.y);
        const pull = pullStrength(BLACK_HOLE_PULL.ship, dist, bh.gravityRadius) * dt;
        const swirl = swirlStrength(BLACK_HOLE_SWIRL.ship, BLACK_HOLE_PULL.ship, dist, bh.gravityRadius) * bh.spin * dt;
        accelerateTowards(ship, c, bh, pull, swirl);

        if (dist < bh.tidalRadius && dist > 1 && ship.hp > 0) {
            const intensity = 1 - dist / bh.tidalRadius;
            ship.stretch = {ratio: Math.min(MAX_STRETCH, 1 + intensity * 2.6), angle: Math.atan2(bh.y - c.y, bh.x - c.x)};
            const shear = (0.22 + intensity ** 2 * 1.8) * dt * (isShielded(ship) ? 0.4 : 1);
            damageShip(game, ship, shear, 0, 0);
            if (game.rng() < 0.45) {
                burst(game, c.x, c.y, '#38bdf8', 2, 4);
            }
            if (ship.isPlayer && game.rng() < 0.05) {
                floatText(game, c.x, ship.y - 25, 'GRAVITATIONAL TIDAL SHEAR!', '#e74c3c', 16);
                game.shake = Math.max(game.shake, 8);
            }
        }

        if (dist <= bh.shadowRadius + 5 && ship.hp > 0) {
            burst(game, bh.x, bh.y, '#ffffff', 35, 7, true);
            tidalDisruption(game, c.x, c.y);
            if (ship.isPlayer) {
                floatText(game, bh.x, bh.y, 'CRUSHED BY SINGULARITY', '#ff0055', 22);
                game.shake = 25;
            } else {
                game.score += SINGULARITY_BOUNTY;
                game.kills++;
                floatText(game, bh.x, bh.y, `+${SINGULARITY_BOUNTY} W$ (SINGULARITY)`, '#f1c40f', 16);
            }
            ship.hp = 0;
        }
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} body
 * @param {number} dt
 */
function applyBody(game, ship, body, dt) {
    const c = centerOf(ship);
    const dist = Math.hypot(body.x - c.x, body.y - c.y);
    const profile = body.type === 'star' ? BODY_PULL.ship.star : BODY_PULL.ship.planet;
    accelerateTowards(ship, c, body, pullStrength(profile, dist, body.gravityRadius) * body.gravityStrength * dt);

    if (ship.hp <= 0) {
        return;
    }
    if (body.type === 'star') {
        if (dist <= body.radius + 6) {
            vaporize(game, ship, body);
            return;
        }
        applyHeat(game, ship, body, dist, dt);
        if (body.subtype === 'pulsar' && dist < PULSAR_REACH && ship.hp > 0) {
            applyPulsarBeam(game, ship, body, dt);
        }
    } else if (body.subtype === 'lava') {
        applyLava(game, ship, body, dist, dt);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} star
 */
function vaporize(game, ship, star) {
    burst(game, star.x, star.y, '#ffffff', 40, 8, true);
    if (ship.isPlayer) {
        floatText(game, star.x, star.y, 'VAPORIZED IN SOLAR CORE', '#ff4444', 22);
        game.shake = 25;
        playSound(game, 'explosion', 'large');
    } else {
        floatText(game, star.x, star.y, `+${INCINERATION_BOUNTY} W$ (SOLAR INCINERATION)`, '#f1c40f', 16);
        game.score += INCINERATION_BOUNTY;
        game.kills++;
    }
    ship.hp = 0;
}

/**
 * Burns a ship inside a star's corona, harder the closer it gets.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} star
 * @param {number} dist
 * @param {number} dt
 */
function applyHeat(game, ship, star, dist, dt) {
    if (dist >= star.heatRadius || dist <= star.radius) {
        return;
    }
    const ratio = 1 - (dist - star.radius) / (star.heatRadius - star.radius);
    const burn = (0.22 + ratio ** 2.2 * 2.2) * star.heatDmgMult * dt * (isShielded(ship) ? 0.4 : 1);
    damageShip(game, ship, burn, 0, 0);
    const c = centerOf(ship);
    if (game.rng() < 0.45) {
        burst(game, c.x, c.y, star.color, 2, 4);
    }
    if (ship.isPlayer && game.rng() < 0.04) {
        floatText(game, c.x, ship.y - 25, 'SOLAR THERMAL WARNING!', '#f39c12', 15);
        game.shake = Math.max(game.shake, 5);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} pulsar
 * @param {number} dt
 */
function applyPulsarBeam(game, ship, pulsar, dt) {
    const c = centerOf(ship);
    if (!inPulsarBeam(Math.atan2(c.y - pulsar.y, c.x - pulsar.x), pulsar.beamAngle)) {
        return;
    }
    damageShip(game, ship, 1.6 * dt * (isShielded(ship) ? 0.5 : 1), 0, 0);
    burst(game, c.x, c.y, '#00f0ff', 3, 5, true);
    if (ship.isPlayer && game.rng() < 0.1) {
        floatText(game, c.x, ship.y - 30, 'PULSAR RADIATION JET!', '#00f0ff', 16);
        game.shake = Math.max(game.shake, 8);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} planet
 * @param {number} dist
 * @param {number} dt
 */
function applyLava(game, ship, planet, dist, dt) {
    if (dist >= planet.heatRadius || dist <= planet.radius) {
        return;
    }
    const ratio = 1 - (dist - planet.radius) / (planet.heatRadius - planet.radius);
    damageShip(game, ship, (0.15 + ratio * 0.8) * dt * (isShielded(ship) ? 0.5 : 1), 0, 0);
    if (game.rng() < 0.3) {
        const c = centerOf(ship);
        burst(game, c.x, c.y, '#ea580c', 1, 3);
    }
}
