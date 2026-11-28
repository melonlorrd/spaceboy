// The distant sky, as a long exposure would show it: our galaxy's disc seen edge-on as a band of unresolved star
// clouds with a warm bulge and a bluer outer disc, cut by dark dust filaments that redden the light at their edges,
// dotted with red hydrogen and teal oxygen nebulae; thousands of resolved stars crowding towards the band; and a few
// far galaxies. Everything is worked out per pixel from seeded noise, the same in every game.

import {blackbodyRgb} from './blackbody.js';
import {fbm, valueNoise} from './noise.js';

/**
 * @typedef {import('../types.js').Sky} Sky
 * @typedef {import('../types.js').Pixels} Pixels
 * @typedef {[number, number, number]} Rgb
 */

const SKY_SEED = 20240917;
const BAND_ANGLE = -0.38;
const GALAXIES = 4;
/** Half-widths across the band, as fractions of the screen diagonal: the thin disc, the bulge and the dark rift. */
const DISC_WIDTH = 0.07;
const BULGE_WIDTH = 0.11;
const RIFT_WIDTH = 0.03;
/** Below this the band's light is cut to nothing, so the sky away from it is truly black, not a grey wash. */
const EDGE = 0.03;
/** Where along the band the bulge sits, and how long it is. */
const BULGE_AT = 0.55;
const BULGE_LENGTH = 0.2;
/** The brightest the band gets, as a fraction of white, so space away from it stays black. */
const BAND_BRIGHTNESS = 0.36;
/** One resolved star for about this many pixels of screen. */
const PIXELS_PER_STAR = 30;
/** Share of stars that belong to the band; the rest are spread over the whole sky. */
const BAND_STAR_SHARE = 0.75;
/** @type {Rgb} */
const BULGE_LIGHT = [255, 222, 190];
/** @type {Rgb} */
const DISC_LIGHT = [205, 218, 255];
/** Starlight seen through thin dust is reddened and dimmed. */
/** @type {Rgb} */
const REDDENED = [190, 140, 110];
/** Hydrogen-alpha at 656 nm, the red of star-forming regions, and doubly ionised oxygen at 501 nm, teal. */
/** @type {Rgb} */
const H_ALPHA = [255, 70, 110];
/** @type {Rgb} */
const OXYGEN_III = [70, 220, 205];

/**
 * The sky's fixed layout, the same in every game: the band's angle, the noise seed, and a few far galaxies placed
 * by fractions of the screen. It is so far away that travelling does not shift it.
 * @returns {Sky}
 */
export function createSky() {
    const random = seeded(SKY_SEED);
    const galaxies = [];
    for (let i = 0; i < GALAXIES; i++) {
        galaxies.push({
            x: 0.08 + random() * 0.84,
            y: 0.08 + random() * 0.84,
            size: 3 + random() * 5,
            tilt: random() * Math.PI,
            flatten: 0.2 + random() * 0.6,
            color: `rgba(${blackbodyRgb(4200 + random() * 3500).join(', ')}, 0.55)`,
        });
    }
    return {angle: BAND_ANGLE, seed: SKY_SEED, galaxies};
}

/**
 * Paints the band's glow into out, which covers a width by height screen, usually at lower resolution: a thin disc
 * and a bulge of unresolved stars, mottled at several scales, split by a dark rift and branching dust filaments that
 * redden what they do not hide, with red hydrogen nebulae near the plane, some with teal oxygen cores.
 * @param {Pixels} out
 * @param {Sky} sky
 * @param {number} width
 * @param {number} height
 */
export function skyGlow(out, sky, width, height) {
    const span = Math.hypot(width, height);
    const cos = Math.cos(sky.angle);
    const sin = Math.sin(sky.angle);
    const seed = sky.seed;
    const data = out.data;
    for (let py = 0; py < out.height; py++) {
        for (let px = 0; px < out.width; px++) {
            const x = ((px + 0.5) / out.width - 0.5) * width;
            const y = ((py + 0.5) / out.height - 0.5) * height;
            const along = (x * cos + y * sin) / span + 0.5;
            const across = (-x * sin + y * cos) / span;
            const bulge = Math.exp(-(((along - BULGE_AT) / BULGE_LENGTH) ** 2)) * Math.exp(-((across / BULGE_WIDTH) ** 2));
            const disc = Math.exp(-((across / (DISC_WIDTH * (0.8 + 0.4 * valueNoise(along * 3, 0.5, 0.5, seed)))) ** 2));
            const o = (py * out.width + px) * 4;
            if (disc + bulge < EDGE) {
                data[o] = 0;
                data[o + 1] = 0;
                data[o + 2] = 0;
                data[o + 3] = 255;
                continue;
            }
            const clouds = fbm(along * 9, across * 24, 0.5, seed, 5);
            const grain = fbm(along * 70, across * 140, 1.5, seed + 3, 2);
            const rift = Math.exp(-(((across - 0.006 * Math.sin(along * 9)) / RIFT_WIDTH) ** 2));
            const filaments = ridge(fbm(along * 16, across * 40, 2.5, seed + 7, 4)) ** 3;
            const globules = smoothstep(0.7, 0.82, fbm(along * 60, across * 120, 3.5, seed + 11, 2));
            const dust = Math.min(1, rift * (0.4 + 0.6 * filaments) * 1.4 + filaments * disc * 0.45 + globules * disc * 0.6);
            const light = Math.max(0, disc * 0.7 + bulge * 1.3 - EDGE) * (0.15 + 1.1 * clouds ** 1.6) * (0.75 + 0.5 * grain);
            const glow = light * (1 - 0.92 * dust) * BAND_BRIGHTNESS;
            const warm = Math.min(1, bulge * 0.9);
            const redden = dust * (1 - dust) * 1.1;
            const hii = disc * smoothstep(0.74, 0.86, fbm(along * 22, across * 55, 4.5, seed + 13, 3)) * (1 - dust * 0.7);
            const oiii = hii * smoothstep(0.6, 0.9, valueNoise(along * 90, across * 200, 5.5, seed + 17));
            for (let ch = 0; ch < 3; ch++) {
                const tint = DISC_LIGHT[ch] + (BULGE_LIGHT[ch] - DISC_LIGHT[ch]) * warm;
                const seen = tint + (REDDENED[ch] - tint) * Math.min(1, redden);
                data[o + ch] = seen * glow + H_ALPHA[ch] * hii * 0.05 + OXYGEN_III[ch] * oiii * 0.035;
            }
            data[o + 3] = 255;
        }
    }
}

/**
 * Adds the resolved stars into out, at full resolution: thousands of points, most faint, a few bright with a soft
 * halo, crowding towards the band, each in its blackbody colour. The same screen size always gets the same stars.
 * @param {Pixels} out
 * @param {Sky} sky
 */
export function skyStars(out, sky) {
    const {width, height, data} = out;
    const random = seeded(sky.seed + width * 7919 + height);
    const span = Math.hypot(width, height);
    const cos = Math.cos(sky.angle);
    const sin = Math.sin(sky.angle);
    const count = Math.round((width * height) / PIXELS_PER_STAR);
    for (let i = 0; i < count; i++) {
        let x;
        let y;
        if (random() < BAND_STAR_SHARE) {
            const along = (random() - 0.5) * 1.6;
            const across = (random() + random() + random() - 1.5) * DISC_WIDTH * 0.9;
            // Stars bunch into the same clouds that make the band's glow, and thin out behind its dust.
            if (random() > fbm(along * 9 + 0.5, across * 24, 0.5, sky.seed, 3) ** 2 * 2.2) {
                continue;
            }
            // The dark rift hides most of the stars behind it.
            if (random() < 0.8 * Math.exp(-(((across - 0.006 * Math.sin(along * 9)) / RIFT_WIDTH) ** 2))) {
                continue;
            }
            x = width / 2 + (along * cos - across * sin) * span;
            y = height / 2 + (along * sin + across * cos) * span;
        } else {
            x = random() * width;
            y = random() * height;
        }
        // Faint stars far outnumber bright ones, as the brightness function of real star fields goes.
        const brightness = random() ** 7;
        const kelvin = 2800 + random() ** 2 * 22000;
        const rgb = blackbodyRgb(kelvin);
        const level = 0.03 + 0.25 * random() ** 2 + brightness * 0.72;
        plot(data, width, height, Math.floor(x), Math.floor(y), rgb, level);
        if (brightness > 0.35) {
            const halo = (brightness - 0.35) * 0.5;
            for (const [dx, dy] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ]) {
                plot(data, width, height, Math.floor(x) + dx, Math.floor(y) + dy, rgb, halo);
            }
        }
    }
}

/**
 * Adds a star's light to a pixel, clipping at white.
 * @param {Uint8ClampedArray} data
 * @param {number} width
 * @param {number} height
 * @param {number} x
 * @param {number} y
 * @param {Rgb} rgb
 * @param {number} level
 */
function plot(data, width, height, x, y, rgb, level) {
    if (x < 0 || y < 0 || x >= width || y >= height) {
        return;
    }
    const o = (y * width + x) * 4;
    for (let ch = 0; ch < 3; ch++) {
        data[o + ch] += rgb[ch] * level;
    }
    data[o + 3] = 255;
}

/**
 * Sharp ridges from smooth noise: 1 along the noise's midline, falling away either side, like dust filaments.
 * @param {number} n noise in [0, 1]
 */
function ridge(n) {
    return 1 - Math.abs(2 * n - 1);
}

/**
 * @param {number} from
 * @param {number} to
 * @param {number} x
 */
function smoothstep(from, to, x) {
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
