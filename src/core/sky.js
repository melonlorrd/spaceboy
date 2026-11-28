// The distant sky: our galaxy's disc seen edge-on as a faint band with dust lanes along its middle, its stars, and a
// few far galaxies. The band's glow is worked out per pixel, smooth and dim, as in a long-exposure photograph.

import {blackbodyColor} from './blackbody.js';
import {fbm} from './noise.js';

/**
 * @typedef {import('../types.js').Sky} Sky
 * @typedef {import('../types.js').SkyCloud} SkyCloud
 * @typedef {import('../types.js').Pixels} Pixels
 */

const SKY_SEED = 20240917;
const BAND_ANGLE = -0.38;
const GALAXIES = 3;
const BAND_STARS = 900;
/** Half-width of the band's glow and of its dust lanes, as fractions of the screen diagonal. */
const BAND_WIDTH = 0.08;
const LANE_WIDTH = 0.025;
/** The brightest the band gets, as a fraction of white: faint enough that space still reads as black. */
const BAND_BRIGHTNESS = 0.085;
/** The warm glow of old stars in the galaxy's bulge, and the bluer light of its young outer disc. */
const BULGE = [255, 222, 186];
const DISC = [196, 210, 255];
/** Hydrogen-alpha at 656 nm, the red of star-forming regions dotted along the band. */
const H_ALPHA = [255, 80, 120];

/**
 * The sky, the same in every game. Positions are fractions of the screen along and across the band, so it fits any
 * screen. It is so far away that it does not move when the ship does.
 * @returns {Sky}
 */
export function createSky() {
    const random = seeded(SKY_SEED);
    const gauss = () => (random() + random() + random() - 1.5) / 1.5;
    /** @type {SkyCloud[]} */
    const stars = [];
    for (let i = 0; i < BAND_STARS; i++) {
        stars.push({
            along: random() * 1.6 - 0.3,
            across: gauss() * 0.09,
            size: 0.4 + random() * 0.6,
            color: blackbodyColor(3200 + random() ** 2 * 15000, 0.12 + random() * 0.3),
        });
    }
    const galaxies = [];
    for (let i = 0; i < GALAXIES; i++) {
        galaxies.push({
            x: 0.1 + random() * 0.8,
            y: 0.1 + random() * 0.8,
            size: 2 + random() * 3,
            tilt: random() * Math.PI,
            flatten: 0.3 + random() * 0.5,
            color: blackbodyColor(4500 + random() * 3000, 0.35),
        });
    }
    return {angle: BAND_ANGLE, seed: SKY_SEED, stars, galaxies};
}

/**
 * Paints the band's glow into out, which covers a width by height screen at lower resolution: brightest along the
 * middle and in the bulge, mottled by unresolved star clouds, cut by dark dust lanes, with faint red star-forming
 * regions.
 * @param {Pixels} out
 * @param {Sky} sky
 * @param {number} width
 * @param {number} height
 */
export function skyGlow(out, sky, width, height) {
    const span = Math.hypot(width, height);
    const cos = Math.cos(sky.angle);
    const sin = Math.sin(sky.angle);
    const data = out.data;
    for (let py = 0; py < out.height; py++) {
        for (let px = 0; px < out.width; px++) {
            const x = ((px + 0.5) / out.width - 0.5) * width;
            const y = ((py + 0.5) / out.height - 0.5) * height;
            const along = (x * cos + y * sin) / span + 0.5;
            const across = (-x * sin + y * cos) / span;
            const band = Math.exp(-((across / BAND_WIDTH) ** 2));
            const bulge = Math.exp(-(((along - 0.55) / 0.22) ** 2));
            const clouds = fbm(along * 12, across * 30, 0.5, sky.seed, 5);
            const lane = Math.exp(-((across / LANE_WIDTH) ** 2)) * smooth(0.45, 0.7, fbm(along * 18, across * 50, 1.5, sky.seed + 7, 4));
            const glow = band * (0.25 + 0.75 * clouds) * (0.45 + 0.55 * bulge) * (1 - 0.85 * lane) * BAND_BRIGHTNESS;
            const hii = band * smooth(0.72, 0.85, fbm(along * 25, across * 60, 2.5, sky.seed + 13, 3)) * 0.02;
            const o = (py * out.width + px) * 4;
            for (let ch = 0; ch < 3; ch++) {
                const tint = DISC[ch] + (BULGE[ch] - DISC[ch]) * bulge;
                data[o + ch] = tint * glow + H_ALPHA[ch] * hii;
            }
            data[o + 3] = 255;
        }
    }
}

/**
 * @param {number} from
 * @param {number} to
 * @param {number} x
 */
function smooth(from, to, x) {
    const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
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
