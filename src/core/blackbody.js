// The colour of hot matter: a Planck spectrum seen through the CIE 1931 colour-matching functions, as sRGB.

const HC_OVER_K = 1.4388e7;
const FIRST_NM = 380;
const LAST_NM = 780;
const STEP_NM = 5;
const CACHE_STEP_K = 100;
const DISK_GLOW = 1.5;
const STAR_COOLEST_K = 3000;
const STAR_HOTTEST_K = 25000;

/** @type {Map<number, [number, number, number]>} */
const CACHE = new Map();

/**
 * The sRGB colour of a blackbody at a temperature in kelvin, normalised so the brightest channel is 255.
 * The Sun (5772 K) comes out nearly white, a red dwarf (3000 K) orange, a 20000 K star blue-white.
 * @param {number} kelvin
 * @returns {[number, number, number]}
 */
export function blackbodyRgb(kelvin) {
    if (!(kelvin > 0)) {
        throw new Error(`invalid temperature "${kelvin}"`);
    }
    const key = Math.max(CACHE_STEP_K, Math.round(kelvin / CACHE_STEP_K) * CACHE_STEP_K);
    const cached = CACHE.get(key);
    if (cached) {
        return cached;
    }
    const rgb = computeRgb(key);
    CACHE.set(key, rgb);
    return rgb;
}

/**
 * A CSS colour for a blackbody, such as "rgba(255, 243, 234, 0.5)".
 * @param {number} kelvin
 * @param {number} [alpha]
 */
export function blackbodyColor(kelvin, alpha = 1) {
    const [r, g, b] = blackbodyRgb(kelvin);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Temperature of a thin accretion disk (Shakura–Sunyaev) at radius r with inner edge rIn, scaled so its hottest
 * ring (at 49/36 rIn) is peak kelvin, and redshifted by sqrt(1 - 3rs/2r) for gas on circular orbits seen face-on.
 * Returns 0 inside the inner edge.
 * @param {number} r
 * @param {number} rIn
 * @param {number} rs
 * @param {number} peak
 */
export function diskTemperature(r, rIn, rs, peak) {
    if (r <= rIn) {
        return 0;
    }
    const scale = peak / ((36 / 49) ** 0.75 * (1 / 7) ** 0.25);
    const local = scale * (rIn / r) ** 0.75 * (1 - Math.sqrt(rIn / r)) ** 0.25;
    return local * Math.sqrt(1 - (1.5 * rs) / r);
}

/**
 * The colour of accretion disk gas at radius r, with its brightness tone-mapped from T^4 emission by 1 - exp(-1.5 (T / peak)^4).
 * Transparent inside the inner edge.
 * @param {number} r
 * @param {number} rIn
 * @param {number} rs
 * @param {number} peak
 */
export function diskColor(r, rIn, rs, peak) {
    const kelvin = diskTemperature(r, rIn, rs, peak);
    if (kelvin <= 0) {
        return 'rgba(0, 0, 0, 0)';
    }
    const glow = 1 - Math.exp(-DISK_GLOW * (kelvin / peak) ** 4);
    return blackbodyColor(kelvin, Math.round(glow * 100) / 100);
}

/**
 * The colour of a star picked from a spread of surface temperatures, for a value in [0, 1): cool orange stars at 0,
 * through white, to hot blue-white ones near 1.
 * @param {number} roll
 */
export function starColor(roll) {
    return blackbodyColor(STAR_COOLEST_K * (STAR_HOTTEST_K / STAR_COOLEST_K) ** roll);
}

/** @param {number} kelvin */
function computeRgb(kelvin) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let nm = FIRST_NM; nm <= LAST_NM; nm += STEP_NM) {
        const power = 1 / (nm ** 5 * Math.expm1(HC_OVER_K / (nm * kelvin)));
        x += power * (1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2));
        y += power * (0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1));
        z += power * (1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8));
    }
    const linear = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z].map(
        (c) => Math.max(0, c),
    );
    const max = Math.max(...linear) || 1;
    return /** @type {[number, number, number]} */ (linear.map((c) => Math.round(gamma(c / max) * 255)));
}

/**
 * A piecewise Gaussian from Wyman, Sloan and Shirley (2013).
 * @param {number} nm
 * @param {number} mean
 * @param {number} below
 * @param {number} above
 */
function lobe(nm, mean, below, above) {
    const t = (nm - mean) / (nm < mean ? below : above);
    return Math.exp(-0.5 * t * t);
}

/** @param {number} c */
function gamma(c) {
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}
