// The Roche limit: how close a loose rubble-pile asteroid can come to a star, planet or black hole before tides pull it apart.

import {MU_SUN, WORLD_SCALE} from './gravity.js';

/**
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 */

/** A rubble-pile asteroid's bulk density in g/cm^3. */
const RUBBLE_DENSITY = 2;
/** The fluid Roche coefficient: a body with no strength of its own breaks up inside 2.44 R (rho_primary / rho)^(1/3). */
const FLUID_ROCHE = 2.44;
/**
 * Real mean densities in g/cm^3. The game's radii are compressed, so the Roche limit is worked out from real
 * densities in units of the body's own radius: the Sun's falls at 2.2 solar radii, Earth's at 3.4 Earth radii.
 * @type {Record<string, number>}
 */
const DENSITY = {
    yellow_main_sequence: 1.41,
    red_dwarf: 15,
    red_supergiant: 1e-8,
    blue_supergiant: 0.01,
    terrestrial: 5.5,
    gas_giant: 1.33,
    ice: 2,
    lava: 5,
};
/** The home star's Roche limit for rubble, which sets the tidal strength rubble can take near compact masses. */
const SUN_ROCHE = FLUID_ROCHE * 46 * WORLD_SCALE * (1.41 / RUBBLE_DENSITY) ** (1 / 3);

/**
 * The distance inside which a rubble-pile asteroid is torn apart. For stars and planets it follows from their real
 * density. White dwarfs, pulsars and black holes are far denser than their size on screen suggests, so for them it is
 * where their tide grows as strong as the Sun's tide at the Sun's Roche limit: the same distance times M^(1/3), and
 * for a black hole measured from the horizon, since Paczyński–Wiita tides go as 1 / (r - rs)^3.
 * @param {Body | BlackHole} mass
 */
export function rocheLimit(mass) {
    if ('rs' in mass) {
        return mass.rs + SUN_ROCHE * (mass.mu / MU_SUN) ** (1 / 3);
    }
    const density = DENSITY[mass.subtype];
    if (density === undefined) {
        return SUN_ROCHE * (mass.mu / MU_SUN) ** (1 / 3);
    }
    return FLUID_ROCHE * mass.radius * (density / RUBBLE_DENSITY) ** (1 / 3);
}
