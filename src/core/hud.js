// The text shown in the HUD, worked out from the game state, the player's navigation, fire control and alarms.
// Readouts that do not matter right now are null, so the HUD hides them.

import {alarmList, allAcknowledged} from './alarms.js';
import {C} from './gravity.js';
import {inPulsarBeam, PULSAR_BEAM_FULL_STRENGTH, TIDAL_TOLERANCE} from './hazards.js';
import {navigation} from './navigation.js';
import {HULL_MELTING_K} from './sectors.js';
import {heatRange} from './sensors.js';
import {BOOST_COST_PER_DV, centerOf} from './ship.js';
import {targeting} from './targeting.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').HudView} HudView
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Targeting} Targeting
 * @typedef {import('../types.js').Alarm} Alarm
 * @typedef {import('../types.js').Weapon} Weapon
 * @typedef {import('../types.js').SystemCell} SystemCell
 * @typedef {import('../types.js').GaugeLevel} GaugeLevel
 */

const FRAMES_PER_SECOND = 60;
const MAX_TWR_SHOWN = 99;
/** TWR matters once the engines have less than this margin over local gravity. */
const TWR_SHOWN_BELOW = 3;
/** The hull temperature matters once it passes this fraction of the melting point. */
const HEAT_SHOWN_ABOVE = 0.6;
/** The clocks matter once the ship's runs this much slower than the universe's. */
const CLOCKS_SHOWN_BELOW = 0.99;
/** An orbit this eccentric is a fall the engines are holding off, not an orbit worth reading out. */
const RADIAL = 0.95;
const SYSTEM_CAUTION = 0.6;
const LOW_HULL = 0.3;
const WARM_HULL = 0.8;
const HOT_HULL = 0.9;
const SYSTEM_FAIL = 0.25;
/** Tidal stress starts to rattle the instruments at this fraction of the hull's tolerance. */
const JITTER_FROM = 0.3;
const MAX_JITTER = 3;

/** @type {Record<Weapon, string>} */
export const WEAPON_NAMES = {pistol: 'BLASTER', smg: 'REPEATER', laser: 'LASER', torpedo: 'TORPEDO'};
/** @type {[keyof import('../types.js').Systems, string][]} */
const SYSTEM_LABELS = [
    ['engine', 'ENG'],
    ['sensors', 'SNS'],
    ['radiators', 'RAD'],
    ['reactor', 'RCT'],
    ['weapons', 'WPN'],
];

/**
 * @param {Game} game
 * @param {Nav} [nav]
 * @param {Targeting} [aim]
 * @param {Alarm[]} [alarms]
 * @returns {HudView}
 */
export function hudView(game, nav = navigation(game), aim = targeting(game), alarms = alarmList(game, nav)) {
    const p = game.ships[0];
    const inUnits = (/** @type {number} */ px) => `${(px / nav.unitSize).toFixed(2)} ${nav.unit}`;
    const deltaV = p.fuel / BOOST_COST_PER_DV;
    const heat = nav.hullKelvin / HULL_MELTING_K;
    const loud = alarms.filter((a) => !game.acknowledged.includes(a.id));
    const top = loud[0] ?? alarms[0] ?? null;
    const showTwr = nav.twr < TWR_SHOWN_BELOW;
    const showHeat = heat > HEAT_SHOWN_ABOVE;
    const showClocks = nav.clockRate < CLOCKS_SHOWN_BELOW;
    return {
        hull: percent(p.hp, p.maxHp),
        hullFraction: clamp01(p.hp / p.maxHp),
        hullLevel: hullLevel(p.hp / p.maxHp),
        heat: `${Math.round(nav.hullKelvin)} K`,
        heatFraction: clamp01(heat),
        heatTarget: clamp01(nav.equilibriumKelvin / HULL_MELTING_K),
        heatLevel: heat > HOT_HULL ? 'warning' : heat > WARM_HULL ? 'caution' : '',
        deltaV: `${(deltaV / C).toFixed(2)} c`,
        deltaVFraction: clamp01(p.fuel / p.maxFuel),
        speed: `${(Math.hypot(p.vx, p.vy) / C).toFixed(3)} c`,
        weapons: p.weapons
            .map(
                (w, i) =>
                    `${p.weaponIndex === i ? '> ' : ''}${w ? WEAPON_NAMES[w] : 'EMPTY'}${w === 'laser' && p.laserLocked ? ' HOT' : ''}`,
            )
            .join(' | '),
        bombs: String(p.bombs),
        radiators: p.radiators ? 'RAD DEPLOYED' : 'RAD STOWED',
        sensors: p.activeSensors ? 'RADAR ACTIVE' : 'PASSIVE IR',
        flight: p.holding ? 'HOLD' : 'COAST',
        systems: SYSTEM_LABELS.map(([key, name]) => ({name, state: systemState(p.systems[key])})),
        status: p.deflector && p.deflectorTimer > 0 ? `DEFLECTOR ${Math.ceil(p.deflectorTimer / FRAMES_PER_SECOND)} s` : null,
        score: String(game.score),
        highScore: String(game.highScore),
        location: nav.location,
        kind: nav.kind,
        sector: `SECTOR ${nav.sector.x} : ${nav.sector.y}`,
        range: `RANGE ${inUnits(nav.distance)}`,
        twr: showTwr ? `TWR ${nav.twr.toFixed(2)}` : null,
        orbit: orbitText(nav, inUnits),
        oberth: nav.oberth > 1.05 ? `AT PERIAPSIS, A BURN HERE GAINS x${nav.oberth.toFixed(1)} THE ENERGY` : null,
        flyby: flybyText(nav),
        shipClock: showClocks ? `SHIP ${clock(nav.shipTime)}` : null,
        universeClock: showClocks ? `UNIV ${clock(nav.universeTime)}` : null,
        clockRate: showClocks ? `RATE x${nav.clockRate.toFixed(3)}` : null,
        navSummary: summary(nav, showTwr, showHeat, showClocks),
        contract: contractText(game, inUnits),
        contractStatus: contractStatus(game, nav, inUnits),
        alarm: top,
        alarmCount: alarms.length > 1 ? `+${alarms.length - 1}` : null,
        acknowledged: top !== null && allAcknowledged(game, alarms),
        target: targetText(aim, inUnits),
        glitch: radiation(game),
        jitter: jitter(game, nav),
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
 * A whole-number percentage that never goes below zero, such as "57%".
 * @param {number} value
 * @param {number} max
 */
export function percent(value, max) {
    return `${Math.max(0, Math.round((value / max) * 100))}%`;
}

/**
 * How a subsystem shows on the HUD for its health.
 * @param {number} health
 * @returns {SystemCell['state']}
 */
export function systemState(health) {
    if (health < SYSTEM_FAIL) {
        return 'fail';
    }
    return health < SYSTEM_CAUTION ? 'caution' : 'ok';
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

/**
 * The orbit readout, shown only while there is an orbit worth reading: bound, escaping close by, or plunging.
 * @param {Nav} nav
 * @param {(px: number) => string} inUnits
 */
function orbitText(nav, inUnits) {
    const orbit = nav.orbit;
    // Near a black hole the Kepler estimate is too shallow; the integrated coast path is the truth.
    if (nav.trajectoryEnd === 'horizon') {
        return `PLUNGING, HORIZON IN ${(nav.trajectoryFrames / FRAMES_PER_SECOND).toFixed(1)} s`;
    }
    if (!orbit?.bound || orbit.eccentricity > RADIAL) {
        return null;
    }
    const seconds = orbit.period / FRAMES_PER_SECOND;
    const period = seconds < 120 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`;
    return `Pe ${inUnits(orbit.periapsis)} Ap ${inUnits(orbit.apoapsis)} T ${period}`;
}

/**
 * The gravity assist the coast path is set up for: who, how close in their own radii, and the speed it gains or loses.
 * @param {Nav} nav
 */
function flybyText(nav) {
    const f = nav.flyby;
    if (!f) {
        return null;
    }
    const gain = f.gain / C;
    return `FLYBY ${f.name} AT ${(f.distance / f.radius).toFixed(1)} R: ${gain >= 0 ? '+' : ''}${gain.toFixed(3)} c`;
}

/**
 * The one dim line that stands in for every readout currently hidden.
 * @param {Nav} nav
 * @param {boolean} showTwr
 * @param {boolean} showHeat
 * @param {boolean} showClocks
 */
function summary(nav, showTwr, showHeat, showClocks) {
    const parts = [];
    if (!showTwr) {
        parts.push(nav.twr > MAX_TWR_SHOWN ? `TWR >${MAX_TWR_SHOWN}` : `TWR ${nav.twr.toFixed(1)}`);
    }
    if (!showHeat) {
        parts.push(`HULL ${Math.round(nav.hullKelvin)} K`);
    }
    if (!showClocks) {
        parts.push(`CLOCK x${nav.clockRate.toFixed(3)}`);
    }
    if (!nav.orbit) {
        parts.push('NO ORBIT');
    } else if (!nav.orbit.bound) {
        parts.push(`ESCAPE vinf ${(nav.orbit.excessSpeed / C).toFixed(3)} c`);
    } else if (nav.orbit.eccentricity > RADIAL) {
        parts.push('NO STABLE ORBIT');
    }
    return parts.join(' · ');
}

/**
 * @param {Game} game
 * @param {(px: number) => string} inUnits
 */
function contractText(game, inUnits) {
    const job = game.contracts.current;
    if (!job) {
        return game.contracts.result;
    }
    if (job.kind === 'hunt') {
        return `HUNT: DESTROY ${job.count} HOSTILES NEAR ${job.target}`;
    }
    if (job.kind === 'orbit') {
        return `ORBIT: HOLD A BOUND ORBIT AROUND ${job.target}, Ap UNDER ${inUnits(job.limit)}`;
    }
    return `TRANSIT: FLY THROUGH ${job.target}`;
}

/**
 * Progress, distance and the time left on the universe's clock.
 * @param {Game} game
 * @param {Nav} nav
 * @param {(px: number) => string} inUnits
 */
function contractStatus(game, nav, inUnits) {
    const job = game.contracts.current;
    if (!job) {
        return null;
    }
    const c = centerOf(game.ships[0]);
    const progress = job.kind === 'orbit' ? `${Math.floor(job.progress)}/${job.count} s` : `${job.progress}/${job.count}`;
    const left = clock(Math.max(0, job.deadline - nav.universeTime));
    return `${progress} · ${inUnits(Math.hypot(job.x - c.x, job.y - c.y))} · ${left} UNIV LEFT · ${job.reward} W$`;
}

/**
 * @param {Targeting} aim
 * @param {(px: number) => string} inUnits
 */
function targetText(aim, inUnits) {
    const t = aim.target;
    if (!t) {
        return null;
    }
    const seconds = aim.closestFrames / FRAMES_PER_SECOND;
    return {
        name: t.aiClass.toUpperCase(),
        range: `RNG ${inUnits(aim.range)}`,
        closing: `Vc ${aim.closing >= 0 ? '+' : ''}${(aim.closing / C).toFixed(3)} c`,
        closest: aim.closestFrames > 0 ? `TCA ${seconds.toFixed(1)} s` : 'TCA OPENING',
        hull: clamp01(t.hp / t.maxHp),
        hullLevel: hullLevel(t.hp / t.maxHp),
        signature: `SIG ${inUnits(heatRange(t))}`,
    };
}

/**
 * How hard a pulsar beam scrambles the instruments, from 0 to 1.
 * @param {Game} game
 */
function radiation(game) {
    const c = centerOf(game.ships[0]);
    let level = 0;
    for (const body of game.bodies) {
        if (body.subtype !== 'pulsar') {
            continue;
        }
        const dist = Math.hypot(c.x - body.x, c.y - body.y);
        if (inPulsarBeam(Math.atan2(c.y - body.y, c.x - body.x), body.beamAngle)) {
            level = Math.max(level, Math.min(1, (PULSAR_BEAM_FULL_STRENGTH / Math.max(dist, 1)) ** 2));
        }
    }
    return level;
}

/**
 * A small shake of the instrument panel under tidal stress, repeatable from the universe time.
 * @param {Game} game
 * @param {Nav} nav
 */
function jitter(game, nav) {
    const strength = Math.max(0, nav.tidalStress / TIDAL_TOLERANCE - JITTER_FROM);
    const amount = Math.min(MAX_JITTER, strength * MAX_JITTER);
    return {x: Math.round(Math.sin(game.time * 1.7) * amount * 10) / 10, y: Math.round(Math.cos(game.time * 2.3) * amount * 10) / 10};
}

/**
 * @param {number} fraction
 * @returns {GaugeLevel}
 */
function hullLevel(fraction) {
    return fraction < LOW_HULL ? 'warning' : '';
}

/** @param {number} value */
function clamp01(value) {
    return Math.max(0, Math.min(1, value));
}
