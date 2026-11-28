// Sensors: how brightly a ship shows up in infrared, how far away it can be seen, and the light delay of what is seen.

import {C, WORLD_SCALE} from './gravity.js';
import {radiatingArea} from './thermal.js';

/**
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').TrackPoint} TrackPoint
 * @typedef {import('../types.js').Vec} Vec
 */

/** How far a powered radar set sees, in px, with healthy sensors. */
export const RADAR_RANGE = 1300 * WORLD_SCALE;
/** A transmitting radar gives the ship away to anyone this close, far beyond its own heat signature. */
export const EMISSION_RANGE = 650;
/** Distance at which a signature of 1 is seen; range grows as its square root, since flux falls as 1 / d^2. */
const SIGNATURE_RANGE = 300;
const MIN_DETECTION = 200;
const MAX_DETECTION = 2200;
/** Kelvin at which a stowed hull has signature 1. */
const SIGNATURE_KELVIN = 1000;
const MAIN_BURN_GLOW = 0.6;
const BOOST_GLOW = 2.5;
const TRACK_LENGTH = 90;

/**
 * How bright a ship is in infrared: its radiating area times (T / 1000 K)^4, plus the glow of a burning engine.
 * @param {Ship} ship
 */
export function signature(ship) {
    const glow = ship.boosting ? BOOST_GLOW : ship.burn.main * MAIN_BURN_GLOW;
    return radiatingArea(ship) * (ship.temp / SIGNATURE_KELVIN) ** 4 + glow;
}

/**
 * How far away passive infrared sensors pick this ship up by its heat, in px.
 * @param {Ship} ship
 */
export function heatRange(ship) {
    return Math.max(MIN_DETECTION, Math.min(MAX_DETECTION, SIGNATURE_RANGE * Math.sqrt(signature(ship))));
}

/**
 * How far away other ships can see this one, in px: by its heat, or out to the emission range while its radar transmits.
 * @param {Ship} ship
 */
export function detectionRange(ship) {
    return ship.activeSensors ? Math.max(heatRange(ship), EMISSION_RANGE) : heatRange(ship);
}

/**
 * How far this ship's own radar reaches, cut by sensor damage.
 * @param {Ship} ship
 */
export function sensorRange(ship) {
    return RADAR_RANGE * (0.3 + 0.7 * ship.systems.sensors);
}

/**
 * Light takes time: a contact at dist is seen where it was dist / c ago, and a radar echo where it was 2 dist / c ago.
 * Returns the delay in frames.
 * @param {number} dist
 * @param {boolean} active
 */
export function lightDelay(dist, active) {
    return ((active ? 2 : 1) * dist) / C;
}

/**
 * Records where a ship is at universe time t, keeping enough history to look back across the radar's range.
 * @param {Ship} ship
 * @param {number} t
 */
export function recordTrack(ship, t) {
    ship.track.push({t, x: ship.x + ship.w / 2, y: ship.y + ship.h / 2, vx: ship.vx, vy: ship.vy});
    if (ship.track.length > TRACK_LENGTH) {
        ship.track.shift();
    }
}

/**
 * Where a ship was at time t, from its track: the latest point no later than t, or the oldest one recorded.
 * @param {TrackPoint[]} track
 * @param {number} t
 * @returns {TrackPoint | null}
 */
export function seenAt(track, t) {
    for (let i = track.length - 1; i >= 0; i--) {
        if (track[i].t <= t) {
            return track[i];
        }
    }
    return track[0] ?? null;
}
