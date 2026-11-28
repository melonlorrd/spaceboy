// Repeatable noise for surface detail: hashed value noise in 3D, fractal sums of it, and cellular noise.

/**
 * A 32-bit seed from a name, so an object's surface is the same on every visit.
 * @param {string} name
 */
export function seedOf(name) {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) {
        h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    }
    return h >>> 0;
}

/**
 * Smooth noise in [0, 1) at a point in 3D, from random values at the integer lattice blended with smoothstep.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} seed
 */
export function valueNoise(x, y, z, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const fz = smooth(z - iz);
    const a = lerp(hash(ix, iy, iz, seed), hash(ix + 1, iy, iz, seed), fx);
    const b = lerp(hash(ix, iy + 1, iz, seed), hash(ix + 1, iy + 1, iz, seed), fx);
    const c = lerp(hash(ix, iy, iz + 1, seed), hash(ix + 1, iy, iz + 1, seed), fx);
    const d = lerp(hash(ix, iy + 1, iz + 1, seed), hash(ix + 1, iy + 1, iz + 1, seed), fx);
    return lerp(lerp(a, b, fy), lerp(c, d, fy), fz);
}

/**
 * Fractal noise in [0, 1]: octaves of value noise, each twice as fine and half as strong.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} seed
 * @param {number} octaves
 */
export function fbm(x, y, z, seed, octaves) {
    let sum = 0;
    let amplitude = 1;
    let total = 0;
    let scale = 1;
    for (let i = 0; i < octaves; i++) {
        sum += valueNoise(x * scale, y * scale, z * scale, seed + i * 1013) * amplitude;
        total += amplitude;
        amplitude *= 0.5;
        scale *= 2;
    }
    return sum / total;
}

/**
 * Cellular noise: the distance from a point to the nearest of one random feature point per lattice cell, about 0 at a
 * cell's centre and up to about 1 at its edges. It looks like convection cells and cracked crust.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} seed
 */
export function cells(x, y, z, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const cx = ix + dx;
                const cy = iy + dy;
                const cz = iz + dz;
                const px = cx + hash(cx, cy, cz, seed);
                const py = cy + hash(cx, cy, cz, seed + 1);
                const pz = cz + hash(cx, cy, cz, seed + 2);
                best = Math.min(best, (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2);
            }
        }
    }
    return Math.min(1, Math.sqrt(best));
}

/**
 * @param {number} t
 */
function smooth(t) {
    return t * t * (3 - 2 * t);
}

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * A random value in [0, 1) for a lattice point.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} seed
 */
function hash(x, y, z, seed) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
