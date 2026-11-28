// What space does to a ship: tides, event horizons, stars, pulsar beams, lava worlds and wormhole transits. Stellar heat
// works through the hull temperature, in thermal.js.

import {burst, explode, floatText, playSound, TEXT_ALERT, TEXT_GAIN, TEXT_INFO, tidalDisruption} from './effects.js';
import {tidalGradient, WORLD_SCALE} from './gravity.js';
import {updateSectors} from './sectors.js';
import {centerOf, damageShip, isGhost, isShielded} from './ship.js';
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
const MAX_STRETCH = 3.8;
const STRESS_PER_STRETCH = 0.5;
const SHIELD_FACTOR = 0.4;
const PULSAR_BEAM_HALF_WIDTH = 0.12;
const PULSAR_BEAM_DAMAGE = 1.6;
export const PULSAR_BEAM_FULL_STRENGTH = 400 * WORLD_SCALE;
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
    if (isGhost(game, ship)) {
        ship.stretch = null;
        return;
    }
    if (motion.captured) {
        if (tidalDamage(passingTide(motion.captured) * ship.w) >= ship.hp) {
            damageShip(game, ship, ship.hp, 0, 0);
            tidalDisruption(game, ship.x + ship.w / 2, ship.y + ship.h / 2);
            return;
        }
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
 * The tidal gradient a ship that fell through a black hole's horizon must have crossed on the way, at the photon
 * sphere: however coarse the step, nothing reaches the horizon of a stellar black hole without passing through it.
 * @param {BlackHole} bh
 */
export function passingTide(bh) {
    return (2 * bh.mu) / (bh.photonSphere - bh.rs) ** 3;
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
        burst(game, c.x, c.y, '#ffd8a8', 2, 4, true);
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
        game.transits++;
        updateSectors(game, c.x, c.y);
        game.shake = Math.max(game.shake, 8);
        floatText(game, c.x, c.y - 35, 'WORMHOLE TRANSIT', TEXT_INFO);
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
        floatText(game, bh.x, bh.y, 'CRUSHED BY SINGULARITY', TEXT_ALERT, 16);
        game.shake = 25;
    } else {
        game.score += SINGULARITY_BOUNTY;
        game.kills++;
        floatText(game, bh.x, bh.y, `+${SINGULARITY_BOUNTY} W$ (SINGULARITY)`, TEXT_GAIN);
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
        if (body.subtype === 'pulsar') {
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
    explode(game, star.x, star.y, 0, 0, 0.8);
    if (ship.isPlayer) {
        floatText(game, star.x, star.y, 'VAPORIZED IN SOLAR CORE', TEXT_ALERT, 16);
        game.shake = 25;
        playSound(game, 'explosion', 'large');
    } else {
        floatText(game, star.x, star.y, `+${INCINERATION_BOUNTY} W$ (SOLAR INCINERATION)`, TEXT_GAIN);
        game.score += INCINERATION_BOUNTY;
        game.kills++;
    }
    ship.hp = 0;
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
    burst(game, c.x, c.y, '#d6f6ff', 2, 5, true);
    if (ship.isPlayer) {
        game.shake = Math.max(game.shake, 4);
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
        burst(game, c.x, c.y, '#ffb26b', 1, 3, true);
    }
}
