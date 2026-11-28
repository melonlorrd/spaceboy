// What space does to a ship: tides, event horizons, stellar heat, pulsar beams, lava worlds and wormhole transits.

import {burst, floatText, playSound, tidalDisruption} from './effects.js';
import {tidalGradient} from './gravity.js';
import {updateSectors} from './sectors.js';
import {centerOf, damageShip, isShielded} from './ship.js';
import {throatTide} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 */

/** The tidal acceleration difference, in px per frame^2 end to end, that a hull takes without damage. */
export const TIDAL_TOLERANCE = 0.15;
/** Hull points lost per frame for each px per frame^2 of tidal stress beyond the tolerance. */
export const TIDAL_DAMAGE = 1;
/** Hull points lost per frame at the point where absorbed starlight is twice what the hull can shed. */
export const HEAT_DAMAGE = 0.13;

/** The cosmic microwave background. */
const SPACE_KELVIN = 2.725;
const MAX_STRETCH = 3.8;
const STRESS_PER_STRETCH = 0.5;
const SHIELD_FACTOR = 0.4;
const PULSAR_BEAM_HALF_WIDTH = 0.12;
const PULSAR_BEAM_DAMAGE = 1.6;
const PULSAR_BEAM_FULL_STRENGTH = 400;
const SINGULARITY_BOUNTY = 3000;
const INCINERATION_BOUNTY = 1500;

/**
 * Applies every hazard to a ship after it moved this frame.
 * @param {Game} game
 * @param {Ship} ship
 * @param {{captured: BlackHole | null, transited: boolean}} motion
 * @param {number} dt
 */
export function applyHazards(game, ship, motion, dt) {
    if (motion.transited) {
        announceTransit(game, ship);
    }
    if (motion.captured) {
        crossHorizon(game, ship, motion.captured);
        return;
    }
    applyTides(game, ship, dt);
    for (const body of game.bodies) {
        if (ship.hp > 0) {
            applyBody(game, ship, body, dt);
        }
    }
}

/**
 * Hull damage per frame from tidal stress: the stretch across the ship beyond what the hull tolerates.
 * @param {number} stress px per frame^2 between bow and stern
 */
export function tidalDamage(stress) {
    return Math.max(0, stress - TIDAL_TOLERANCE) * TIDAL_DAMAGE;
}

/**
 * Hull damage per frame from a star's light at distance dist. Absorbed flux falls as 1 / dist^2 and matches what
 * the hull can radiate away at heatRadius, so the damage grows with the excess (heatRadius / dist)^2 - 1.
 * @param {number} heatRadius
 * @param {number} dist
 */
export function heatDamage(heatRadius, dist) {
    if (dist >= heatRadius || dist <= 0) {
        return 0;
    }
    return ((heatRadius / dist) ** 2 - 1) * HEAT_DAMAGE;
}

/**
 * The temperature a fast-spinning hull settles at, where it radiates as much as it absorbs from every glowing star
 * and the 2.7 K cosmic background: T^4 = T_cmb^4 + sum(T_star^4 R^2 / 4 d^2). Heat damage starts at the hull's melting point.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function hullTemperature(game, x, y) {
    let absorbed = SPACE_KELVIN ** 4;
    for (const body of game.bodies) {
        if (body.type === 'star' && body.heatRadius > 0) {
            const dist = Math.max(Math.hypot(body.x - x, body.y - y), body.radius);
            absorbed += (body.temperature ** 4 * body.radius ** 2) / (4 * dist * dist);
        }
    }
    return absorbed ** 0.25;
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
 * Tides from the strongest nearby mass, or from the wormhole throat the ship is passing through.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
function applyTides(game, ship, dt) {
    const c = centerOf(ship);
    let stress;
    let angle;
    if (ship.throat) {
        stress = throatTide(ship.throat, Math.hypot(ship.vx, ship.vy)) * ship.w;
        angle = ship.throat.phi + Math.PI / 2;
    } else {
        const tide = tidalGradient(game, c.x, c.y);
        stress = tide.gradient * ship.w;
        angle = tide.angle;
    }
    ship.stretch = stress > TIDAL_TOLERANCE / 2 ? {ratio: Math.min(MAX_STRETCH, 1 + stress / STRESS_PER_STRETCH), angle} : null;
    const damage = tidalDamage(stress) * dt * (isShielded(ship) ? SHIELD_FACTOR : 1);
    if (damage <= 0 || ship.hp <= 0) {
        return;
    }
    damageShip(game, ship, damage, 0, 0);
    if (game.rng() < 0.45) {
        burst(game, c.x, c.y, '#38bdf8', 2, 4);
    }
    if (ship.isPlayer) {
        game.shake = Math.max(game.shake, Math.min(8, damage * 20));
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 */
function announceTransit(game, ship) {
    const c = centerOf(ship);
    playSound(game, 'wormholeEnter');
    burst(game, c.x, c.y, '#cfe8ff', 25, 6, true);
    playSound(game, 'wormholeExit');
    if (ship.isPlayer) {
        updateSectors(game, c.x, c.y);
        game.shake = Math.max(game.shake, 8);
        floatText(game, c.x, c.y - 35, 'WORMHOLE TRANSIT', '#e6f3ff', 16);
    }
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {BlackHole} bh
 */
function crossHorizon(game, ship, bh) {
    if (ship.hp <= 0) {
        return;
    }
    const c = centerOf(ship);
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

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} body
 * @param {number} dt
 */
function applyBody(game, ship, body, dt) {
    const c = centerOf(ship);
    const dist = Math.hypot(body.x - c.x, body.y - c.y);
    if (body.type === 'star') {
        if (dist <= body.radius + 6) {
            vaporize(game, ship, body);
            return;
        }
        applyHeat(game, ship, body, dist, dt);
        if (body.subtype === 'pulsar' && ship.hp > 0) {
            applyPulsarBeam(game, ship, body, dist, dt);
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
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} star
 * @param {number} dist
 * @param {number} dt
 */
function applyHeat(game, ship, star, dist, dt) {
    const burn = heatDamage(star.heatRadius, dist) * dt * (isShielded(ship) ? SHIELD_FACTOR : 1);
    if (burn <= 0) {
        return;
    }
    damageShip(game, ship, burn, 0, 0);
    const c = centerOf(ship);
    if (game.rng() < 0.45) {
        burst(game, c.x, c.y, star.color, 2, 4);
    }
    if (ship.isPlayer) {
        game.shake = Math.max(game.shake, Math.min(5, burn * 10));
    }
}

/**
 * A pulsar's beam is collimated but still spreads, so its strength falls as 1 / dist^2 beyond a few hundred px.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Body} pulsar
 * @param {number} dist
 * @param {number} dt
 */
function applyPulsarBeam(game, ship, pulsar, dist, dt) {
    const c = centerOf(ship);
    if (!inPulsarBeam(Math.atan2(c.y - pulsar.y, c.x - pulsar.x), pulsar.beamAngle)) {
        return;
    }
    const strength = Math.min(1, (PULSAR_BEAM_FULL_STRENGTH / dist) ** 2);
    damageShip(game, ship, PULSAR_BEAM_DAMAGE * strength * dt * (isShielded(ship) ? 0.5 : 1), 0, 0);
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
