// Heat: the hull absorbs starlight and waste heat from weapons and the afterburner, and radiates it away as T^4.

import {burst} from './effects.js';
import {starlight} from './light.js';
import {HULL_MELTING_K} from './sectors.js';
import {centerOf, damageShip, isShielded} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 */

/** The cosmic microwave background. */
export const SPACE_KELVIN = 2.725;
/** Hull points lost per frame when the hull radiates at twice the rate its melting point allows. */
export const HEAT_DAMAGE = 0.13;
/** Deployed radiators add this many times the hull's own radiating area. */
export const RADIATOR_AREA = 2;
/** The laser shuts off once the hull is this close to its melting point, and relights when it has cooled to the reset. */
export const LASER_HEAT_LIMIT = 0.95;
export const LASER_HEAT_RESET = 0.85;
/**
 * How fast the hull's temperature answers an imbalance: kelvin per frame for each unit of (T / T_melt)^4 out of balance.
 * It sets the hull's heat capacity; about three seconds to heat from cold to melting next to a star.
 */
const RESPONSE = HULL_MELTING_K / 180;
const SHIELD_FACTOR = 0.4;

/**
 * The temperature a hull with no waste heat and no radiators settles at, where it radiates as much as it absorbs
 * from every unshadowed star and the 2.7 K cosmic background: T^4 = T_cmb^4 + sum(T_star^4 R^2 / 4 d^2).
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function environmentKelvin(game, x, y) {
    return (SPACE_KELVIN ** 4 + starlight(game, x, y).flux) ** 0.25;
}

/**
 * The ship's radiating area relative to its absorbing hull: 1 with the radiators stowed, up to 3 deployed.
 * @param {Ship} ship
 */
export function radiatingArea(ship) {
    return 1 + (ship.radiators ? RADIATOR_AREA * ship.systems.radiators : 0);
}

/**
 * Where the hull temperature settles when it absorbs as an area-1 hull and radiates over area: T_env / area^(1/4).
 * @param {number} envKelvin
 * @param {number} area
 */
export function equilibriumKelvin(envKelvin, area) {
    return envKelvin / area ** 0.25;
}

/**
 * Advances a hull temperature by dt frames towards equilibrium, without overshooting it: radiation goes as T^4, so a
 * hot hull sheds heat fast and a cold one barely at all.
 * @param {number} kelvin
 * @param {number} envKelvin
 * @param {number} area
 * @param {number} dt
 */
export function stepTemperature(kelvin, envKelvin, area, dt) {
    const target = equilibriumKelvin(envKelvin, area);
    const steps = Math.max(1, Math.ceil(dt));
    const h = dt / steps;
    const absorbed = (envKelvin / HULL_MELTING_K) ** 4;
    let t = kelvin;
    for (let i = 0; i < steps; i++) {
        const next = t + RESPONSE * (absorbed - area * (t / HULL_MELTING_K) ** 4) * h;
        t = t < target ? Math.min(next, target) : Math.max(next, target);
    }
    return t;
}

/**
 * Hull damage per frame from a hull above its melting point, growing with the excess it radiates, (T / T_melt)^4 - 1.
 * @param {number} kelvin
 */
export function overheatDamage(kelvin) {
    return Math.max(0, (kelvin / HULL_MELTING_K) ** 4 - 1) * HEAT_DAMAGE;
}

/**
 * Lets a ship's hull exchange heat with its surroundings for dt frames, and burns it while it is past melting.
 * @param {Game} game
 * @param {Ship} ship
 * @param {number} dt
 */
export function updateThermal(game, ship, dt) {
    const c = centerOf(ship);
    ship.temp = stepTemperature(ship.temp, environmentKelvin(game, c.x, c.y), radiatingArea(ship), dt);
    const burn = overheatDamage(ship.temp) * dt * (isShielded(ship) ? SHIELD_FACTOR : 1);
    if (burn <= 0 || ship.hp <= 0) {
        return;
    }
    damageShip(game, ship, burn, 0, 0);
    if (game.rng() < 0.45) {
        burst(game, c.x, c.y, '#ffb26b', 2, 4, true);
    }
    if (ship.isPlayer) {
        game.shake = Math.max(game.shake, Math.min(5, burn * 10));
    }
}

/**
 * Adds waste heat to the hull, in kelvin.
 * @param {Ship} ship
 * @param {number} kelvin
 */
export function addHeat(ship, kelvin) {
    ship.temp += kelvin;
}
