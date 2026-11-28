// The distant sky: our galaxy's disc seen edge-on as a band, its dust lanes and star-forming regions, and far galaxies.

import {blackbodyColor} from './blackbody.js';

/**
 * @typedef {import('../types.js').Sky} Sky
 * @typedef {import('../types.js').SkyCloud} SkyCloud
 */

const SKY_SEED = 20240917;
const BAND_ANGLE = -0.38;
const BAND_CLOUDS = 70;
const DUST_LANES = 26;
const NEBULAE = 9;
const GALAXIES = 7;
const BAND_STARS = 900;
/** Hydrogen-alpha at 656 nm, the red glow of star-forming regions. */
const H_ALPHA = 'rgba(255, 92, 138, 0.06)';
/** Doubly ionised oxygen at 501 nm, the teal core of hot nebulae. */
const OXYGEN_III = 'rgba(80, 220, 200, 0.04)';

/**
 * The sky, the same in every game. Positions are fractions of the screen along and across the band, so it fits any
 * screen. It is so far away that it does not move when the ship does.
 * @returns {Sky}
 */
export function createSky() {
    const random = seeded(SKY_SEED);
    const gauss = () => (random() + random() + random() - 1.5) / 1.5;
    /** @type {SkyCloud[]} */
    const clouds = [];
    for (let i = 0; i < BAND_CLOUDS; i++) {
        const along = random() * 1.6 - 0.3;
        const bulge = Math.exp(-(((along - 0.55) / 0.22) ** 2));
        // Old stars make the central bulge warm; young ones make the outer disc bluer.
        const kelvin = 3800 + (1 - bulge) * 5000 + random() * 1500;
        clouds.push({
            along,
            across: gauss() * (0.06 + bulge * 0.05),
            size: 0.08 + random() * 0.12 + bulge * 0.1,
            color: blackbodyColor(kelvin, 0.016 + bulge * 0.022),
        });
    }
    /** @type {SkyCloud[]} */
    const lanes = [];
    for (let i = 0; i < DUST_LANES; i++) {
        lanes.push({along: random() * 1.6 - 0.3, across: gauss() * 0.025, size: 0.03 + random() * 0.06, color: 'rgba(2, 2, 6, 0.4)'});
    }
    /** @type {SkyCloud[]} */
    const nebulae = [];
    for (let i = 0; i < NEBULAE; i++) {
        nebulae.push({
            along: random() * 1.4 - 0.2,
            across: gauss() * 0.08,
            size: 0.015 + random() * 0.035,
            color: random() > 0.35 ? H_ALPHA : OXYGEN_III,
        });
    }
    /** @type {SkyCloud[]} */
    const stars = [];
    for (let i = 0; i < BAND_STARS; i++) {
        stars.push({
            along: random() * 1.6 - 0.3,
            across: gauss() * 0.09,
            size: 0.3 + random() * 0.7,
            color: blackbodyColor(3200 + random() ** 2 * 15000, 0.15 + random() * 0.35),
        });
    }
    const galaxies = [];
    for (let i = 0; i < GALAXIES; i++) {
        galaxies.push({
            x: random(),
            y: random(),
            size: 4 + random() * 10,
            tilt: random() * Math.PI,
            flatten: 0.25 + random() * 0.6,
            color: blackbodyColor(4500 + random() * 3000, 0.5),
        });
    }
    return {angle: BAND_ANGLE, clouds, lanes, nebulae, stars, galaxies};
}

/**
 * @param {number} seed
 */
function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
