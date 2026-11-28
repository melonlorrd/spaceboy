// The text shown in the HUD, worked out from the game state and the player's navigation.

import {C} from './gravity.js';
import {TIDAL_TOLERANCE} from './hazards.js';
import {navigation} from './navigation.js';
import {HULL_MELTING_K} from './sectors.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').HudView} HudView
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Weapon} Weapon
 */

const FRAMES_PER_SECOND = 60;
const HOT_HULL = 0.9;
/** Warn about a coast path that hits something only when the impact is this many frames away or less. */
const IMPACT_WARNING_FRAMES = 120;
const SLOW_CLOCK = 0.97;
const MAX_TWR_SHOWN = 99;

/** @type {Record<Weapon, string>} */
const WEAPON_NAMES = {pistol: 'PISTOL', smg: 'SMG', laser: 'LASER', torpedo: 'TORPEDO'};

/**
 * @param {Game} game
 * @param {Nav} [nav]
 * @returns {HudView}
 */
export function hudView(game, nav = navigation(game)) {
    const p = game.ships[0];
    const inUnits = (/** @type {number} */ px) => `${(px / nav.unitSize).toFixed(2)} ${nav.unit}`;
    return {
        health: percent(p.hp, p.maxHp),
        fuel: percent(p.fuel, p.maxFuel),
        healthFraction: Math.max(0, Math.min(1, p.hp / p.maxHp)),
        fuelFraction: Math.max(0, Math.min(1, p.fuel / p.maxFuel)),
        speed: `${(Math.hypot(p.vx, p.vy) / C).toFixed(3)} c`,
        weapons: p.weapons.map((w, i) => `${p.weaponIndex === i ? '> ' : ''}${w ? WEAPON_NAMES[w] : 'EMPTY'}`).join(' | '),
        bombs: String(p.bombs),
        status: p.deflector && p.deflectorTimer > 0 ? `DEFLECTOR: ${Math.ceil(p.deflectorTimer / FRAMES_PER_SECOND)}S` : null,
        score: String(game.score),
        highScore: String(game.highScore),
        location: nav.location,
        kind: nav.kind,
        sector: `SECTOR ${nav.sector.x} : ${nav.sector.y}`,
        range: `RANGE ${inUnits(nav.distance)}`,
        twr: nav.twr > MAX_TWR_SHOWN ? `TWR >${MAX_TWR_SHOWN}` : `TWR ${nav.twr.toFixed(2)}`,
        orbit: orbitText(nav, inUnits),
        hull: `HULL ${Math.round(nav.hullKelvin)} K`,
        shipClock: `SHIP ${clock(nav.shipTime)}`,
        universeClock: `UNIV ${clock(nav.universeTime)}`,
        clockRate: `RATE x${nav.clockRate.toFixed(3)}`,
        warnings: warnings(nav),
    };
}

/**
 * Elapsed frames as minutes, seconds and tenths, such as "02:05.3".
 * @param {number} frames
 */
export function clock(frames) {
    const tenths = Math.max(0, Math.floor((frames / FRAMES_PER_SECOND) * 10));
    const minutes = Math.floor(tenths / 600);
    const seconds = (tenths % 600) / 10;
    return `${String(minutes).padStart(2, '0')}:${seconds.toFixed(1).padStart(4, '0')}`;
}

/**
 * @param {Nav} nav
 * @param {(px: number) => string} inUnits
 */
function orbitText(nav, inUnits) {
    const orbit = nav.orbit;
    if (!orbit) {
        return 'ORBIT NONE';
    }
    // Near a black hole the Kepler estimate is too shallow; the integrated coast path is the truth.
    if (nav.trajectoryEnd === 'horizon') {
        return `PLUNGING, HORIZON IN ${(nav.trajectoryFrames / FRAMES_PER_SECOND).toFixed(1)} s`;
    }
    if (!orbit.bound) {
        return `ESCAPE Pe ${inUnits(orbit.periapsis)} vinf ${(orbit.excessSpeed / C).toFixed(3)} c`;
    }
    const seconds = orbit.period / FRAMES_PER_SECOND;
    const period = seconds < 120 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`;
    return `Pe ${inUnits(orbit.periapsis)} Ap ${inUnits(orbit.apoapsis)} T ${period}`;
}

/**
 * What the pilot should worry about, with the numbers behind it.
 * @param {Nav} nav
 */
function warnings(nav) {
    const list = [];
    if (nav.trajectoryEnd === 'horizon') {
        list.push('COAST PATH CROSSES THE EVENT HORIZON');
    } else if (nav.trajectoryEnd === 'impact' && nav.trajectoryFrames <= IMPACT_WARNING_FRAMES) {
        list.push(`IMPACT IN ${(nav.trajectoryFrames / FRAMES_PER_SECOND).toFixed(1)} s WITH ENGINES OFF`);
    }
    if (nav.twr < 1) {
        list.push(`ENGINES CANNOT HOLD POSITION, TWR ${nav.twr.toFixed(2)}`);
    }
    if (nav.hullKelvin > HULL_MELTING_K * HOT_HULL) {
        list.push(`HULL ${Math.round(nav.hullKelvin)} K OF ${HULL_MELTING_K} K LIMIT`);
    }
    if (nav.tidalStress > TIDAL_TOLERANCE / 2) {
        list.push(`TIDAL STRESS ${Math.round((nav.tidalStress / TIDAL_TOLERANCE) * 100)}% OF HULL LIMIT`);
    }
    if (nav.clockRate < SLOW_CLOCK) {
        list.push(`TIME DILATION, CLOCK AT ${Math.round(nav.clockRate * 100)}%`);
    }
    return list;
}

/**
 * A whole-number percentage that never goes below zero, such as "57%".
 * @param {number} value
 * @param {number} max
 */
export function percent(value, max) {
    return `${Math.max(0, Math.round((value / max) * 100))}%`;
}

/**
 * Reads a stored high score; anything missing or malformed counts as 0.
 * @param {string | null} text
 */
export function parseHighScore(text) {
    if (text === null || !/^\d+$/.test(text)) {
        return 0;
    }
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : 0;
}

/** @param {number} score */
export function formatHighScore(score) {
    return String(score);
}
