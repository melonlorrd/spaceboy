// Surfaces worked out pixel by pixel so they read like photographs rather than drawings: planets as lit spheres with
// oceans, clouds, city lights and ring shadows; ring systems; stars with limb darkening and convection cells; and
// cratered asteroids. Light comes only from stars, each in its own colour, with no ambient light, so shadows are black.

import {blackbodyRgb} from './blackbody.js';
import {cells, fbm, seedOf, valueNoise} from './noise.js';

/**
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').Pixels} Pixels
 * @typedef {import('../types.js').PlanetSurface} PlanetSurface
 * @typedef {import('../types.js').Relief} Relief
 * @typedef {import('../types.js').LightSource} LightSource
 * @typedef {[number, number, number]} Rgb
 */

export const SURFACE_WIDTH = 256;
export const SURFACE_HEIGHT = 128;
/** We look down on the orbital plane, with each planet's spin axis tipped this far from our line of sight. */
export const VIEW_INCLINATION = Math.acos(0.38);
/** The atmosphere's glow reaches this many planet radii; buffers for planets are this much wider than the disc. */
export const ATMOSPHERE_REACH = 1.07;
/** A star's disc is overexposed by this much, so its centre saturates to white as in a photograph. */
const STAR_EXPOSURE = 1.5;
const TAU = Math.PI * 2;
/** Galaxy light and planetshine, lifted by the camera's exposure: just enough to make out an asteroid's dark side. */
const ASTEROID_AMBIENT = 0.04;
const OUTLINE_STEPS = 256;

/** @type {Record<Asteroid['kind'], Rgb>} */
const ROCK = {C: [0.2, 0.19, 0.18], S: [0.36, 0.31, 0.26], M: [0.42, 0.43, 0.45]};
/** @type {Record<string, Rgb>} */
const SKY_SCATTER = {terrestrial: [0.45, 0.65, 1], gas_giant: [0.9, 0.75, 0.55], ice: [0.75, 0.88, 1], lava: [1, 0.45, 0.25]};

/**
 * Brightness a lit surface is shown at for a starlight intensity (1 at the home planet): the square root, as a
 * camera's tone curve and auto exposure would, so far-out worlds are dimmer but still visible.
 * @param {number} intensity
 */
export function exposureFor(intensity) {
    return Math.max(0.12, Math.min(1.3, Math.sqrt(intensity)));
}

/**
 * Parses "#rrggbb" or "rgb(a)(r, g, b, ...)" into 0-255 channels.
 * @param {string} color
 * @returns {Rgb}
 */
export function parseColor(color) {
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
    if (hex) {
        return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16)];
    }
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(color);
    if (rgb) {
        return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    }
    throw new Error(`invalid colour "${color}"`);
}

/**
 * The surface maps of a planet, from noise seeded by its name: continents, oceans, deserts, ice caps, cities and
 * clouds; cloud belts and a storm on a gas giant; cracked ice; or dark crust split by lava.
 * @param {Body} body
 * @returns {PlanetSurface}
 */
export function planetSurface(body) {
    const width = SURFACE_WIDTH;
    const height = SURFACE_HEIGHT;
    const albedo = new Uint8ClampedArray(width * height * 3);
    const shine = new Uint8Array(width * height);
    const glow = new Uint8Array(width * height);
    const clouds = new Uint8Array(width * height);
    const seed = seedOf(body.name);
    const texel = texelPainter(body, seed);
    for (let j = 0; j < height; j++) {
        const lat = (0.5 - (j + 0.5) / height) * Math.PI;
        for (let i = 0; i < width; i++) {
            const lon = ((i + 0.5) / width) * TAU;
            const p = {x: Math.cos(lat) * Math.cos(lon), y: Math.cos(lat) * Math.sin(lon), z: Math.sin(lat)};
            const t = texel(p, lat);
            const k = j * width + i;
            albedo[k * 3] = t.rgb[0];
            albedo[k * 3 + 1] = t.rgb[1];
            albedo[k * 3 + 2] = t.rgb[2];
            shine[k] = t.shine;
            glow[k] = t.glow;
            clouds[k] = t.cloud;
        }
    }
    return {width, height, albedo, shine, glow, clouds};
}

/**
 * Renders a planet into out, a square buffer ATMOSPHERE_REACH times the planet's diameter across: a sphere turned by
 * rotation (gas giant bands turn at different rates), lit by each star in lights in that star's colour, with cloud
 * and ring shadows, sun glint on water and ice, the scattering glow of its atmosphere at the limb, and city lights or
 * lava on the night side.
 * @param {Pixels} out
 * @param {PlanetSurface} surface
 * @param {Body} body
 * @param {{rotation: number, lights: LightSource[]}} options
 */
export function renderPlanet(out, surface, body, {rotation, lights}) {
    const size = out.width;
    const center = size / 2;
    const r = center / ATMOSPHERE_REACH;
    const cosT = Math.cos(body.tilt);
    const sinT = Math.sin(body.tilt);
    const s = Math.sin(VIEW_INCLINATION);
    const c = Math.cos(VIEW_INCLINATION);
    const terms = lightTerms(lights, body.tilt);
    const scatter = SKY_SCATTER[body.subtype] ?? SKY_SCATTER.terrestrial;
    const atmosphere = body.atmosphereColor ? (body.subtype === 'terrestrial' ? 0.9 : 0.45) : 0;
    const wrap = atmosphere > 0.5 ? 0.06 : 0;
    const gas = body.subtype === 'gas_giant';
    const ringed = body.ringOuter > 0;
    const ringSeed = seedOf(`${body.name} rings`);
    const lava = body.subtype === 'lava' ? blackbodyRgb(1300) : null;
    const data = out.data;
    const diffuse = [0, 0, 0];
    const shine = [0, 0, 0];

    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const sx = (px + 0.5 - center) / r;
            const sy = (py + 0.5 - center) / r;
            const x = sx * cosT + sy * sinT;
            const y = -sx * sinT + sy * cosT;
            const d2 = x * x + y * y;
            const o = (py * size + px) * 4;
            if (d2 > 1) {
                writeHalo(data, o, Math.sqrt(d2), x, y, atmosphere, scatter, terms);
                continue;
            }
            const z = Math.sqrt(1 - d2);
            const lat = Math.asin(Math.max(-1, Math.min(1, -s * y + c * z)));
            const turn = gas ? rotation * (1 + 0.25 * Math.sin(3 * lat)) : rotation;
            const lon = Math.atan2(c * y + s * z, x) + turn;
            const k = texelIndex(surface, lon, lat);
            const cloud = surface.clouds[texelIndex(surface, lon + rotation * 0.25, lat)] / 255;
            const shadowCloud = surface.clouds[texelIndex(surface, lon + rotation * 0.25 - 0.05, lat)] / 255;
            const limb = (gas ? 0.6 + 0.4 * z : 1) * (1 - 0.45 * shadowCloud * (1 - cloud));
            const gloss = (surface.shine[k] / 255) * (1 - cloud);
            let daylight = 0;
            diffuse.fill(0);
            shine.fill(0);
            for (const term of terms) {
                const ndl = x * term.x + y * term.y;
                let lit = Math.max(0, (ndl + wrap) / (1 + wrap));
                if (ringed) {
                    lit *= ringShadow(x, y, z, term.x, term.y, body, ringSeed);
                }
                daylight = Math.max(daylight, lit * term.share);
                const spec = ndl > 0 ? gloss * Math.max(0, x * term.hx + y * term.hy + z * term.hz) ** 60 : 0;
                const rim = atmosphere * (1 - z) ** 2.5 * Math.max(0, ndl + 0.25);
                for (let ch = 0; ch < 3; ch++) {
                    diffuse[ch] += lit * limb * term.rgb[ch];
                    shine[ch] += (spec * 255 * 0.8 + rim * scatter[ch] * 200) * term.rgb[ch];
                }
            }
            const night = 1 - smoothstep(0.02, 0.15, daylight);
            const glow = surface.glow[k] / 255;
            for (let ch = 0; ch < 3; ch++) {
                const ground = surface.albedo[k * 3 + ch] * (1 - cloud) + 235 * cloud;
                let value = ground * diffuse[ch] + shine[ch];
                if (lava) {
                    value += lava[ch] * glow * 0.9;
                } else {
                    value += [255, 190, 120][ch] * glow * night * 0.7;
                }
                data[o + ch] = value;
            }
            data[o + 3] = 255 * Math.min(1, (1 - Math.sqrt(d2)) * r + 0.5);
        }
    }
}

/**
 * Each star's light as a direction in a frame turned by rotation, a half vector for highlights, its share of the
 * light, and its colour scaled by the camera's exposure for the total.
 * @param {LightSource[]} lights
 * @param {number} rotation
 */
export function lightTerms(lights, rotation) {
    const total = lights.reduce((sum, l) => sum + l.intensity, 0);
    const gain = exposureFor(total);
    return lights.map((l) => {
        const x = Math.cos(l.angle - rotation);
        const y = Math.sin(l.angle - rotation);
        const half = Math.hypot(x, y, 1);
        const share = total > 0 ? l.intensity / total : 0;
        const tint = blackbodyRgb(l.kelvin);
        return {x, y, hx: x / half, hy: y / half, hz: 1 / half, share, rgb: tint.map((v) => (v / 255) * share * gain)};
    });
}

/**
 * How solid a planet's rings are at fraction t of the way from their inner to their outer edge: fine ringlets, a
 * faint inner ring and a dark Cassini-like gap.
 * @param {number} t
 * @param {number} seed
 */
export function ringDensity(t, seed) {
    if (t < 0 || t > 1) {
        return 0;
    }
    const ringlets = 0.55 + 0.45 * valueNoise(t * 60, 0.5, 0.5, seed);
    if (t > 0.58 && t < 0.64) {
        return 0.04;
    }
    if (t < 0.16) {
        return ringlets * 0.3;
    }
    return ringlets * (t > 0.9 ? 0.5 : 1);
}

/**
 * Renders a planet's rings into two square buffers 2 ringOuter across: the far half, drawn before the planet, and the
 * near half after it. Rings are a thin sheet in the planet's equatorial plane, lit from the star and dark where the
 * planet's shadow falls across them.
 * @param {Pixels} back
 * @param {Pixels} front
 * @param {Body} body
 * @param {{light: number, intensity: number}} options
 */
export function renderRings(back, front, body, {light, intensity}) {
    const size = back.width;
    const center = size / 2;
    const cosT = Math.cos(body.tilt);
    const sinT = Math.sin(body.tilt);
    const s = Math.sin(VIEW_INCLINATION);
    const c = Math.cos(VIEW_INCLINATION);
    const lx = Math.cos(light - body.tilt);
    const ly = Math.sin(light - body.tilt);
    const gain = exposureFor(intensity);
    const tint = parseColor(body.ringColor ?? '#c8b89a');
    const color = mix(tint, [226, 212, 188], 0.6);
    const seed = seedOf(`${body.name} rings`);
    const r = body.radius;
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const sx = px + 0.5 - center;
            const sy = py + 0.5 - center;
            const x = sx * cosT + sy * sinT;
            const y = -sx * sinT + sy * cosT;
            const rho = Math.hypot(x, y / c);
            const o = (py * size + px) * 4;
            const t = (rho - body.ringInner) / (body.ringOuter - body.ringInner);
            const density = ringDensity(t, seed);
            if (density <= 0) {
                continue;
            }
            const z = (s * y) / c;
            const along = (x * lx + y * ly) / r;
            const across2 = (x * x + y * y + z * z) / (r * r) - along * along;
            const shadow = along < 0 && across2 < 1 ? 0.12 : 1;
            const target = z > 0 ? front.data : back.data;
            const light2 = gain * (0.55 + 0.45 * density) * shadow;
            for (let ch = 0; ch < 3; ch++) {
                target[o + ch] = color[ch] * light2;
            }
            target[o + 3] = 255 * Math.min(1, density * 0.85);
        }
    }
}

/**
 * Renders a star's photosphere into out, a square buffer as wide as the star: limb darkened and reddened towards the
 * edge, overexposed so the centre is white, with convection cells (a few giant ones on a red supergiant) and sunspots.
 * @param {Pixels} out
 * @param {Body} star
 */
export function renderStar(out, star) {
    const size = out.width;
    const r = size / 2;
    const seed = seedOf(star.name);
    const giant = star.subtype === 'red_supergiant';
    const scale = giant ? 2.4 : 13;
    const contrast = giant ? 0.3 : star.subtype === 'blue_supergiant' ? 0.04 : 0.08;
    const spotted = star.subtype === 'yellow_main_sequence' || star.subtype === 'red_dwarf';
    const data = out.data;
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const x = (px + 0.5 - r) / r;
            const y = (py + 0.5 - r) / r;
            const d2 = x * x + y * y;
            const o = (py * size + px) * 4;
            if (d2 > 1) {
                data[o + 3] = 0;
                continue;
            }
            const mu = Math.sqrt(1 - d2);
            const limb = 1 - 0.6 * (1 - mu) - 0.15 * (1 - mu) ** 2;
            const granule = 1 + contrast * (0.5 - cells(x * scale, y * scale, mu * scale, seed)) * 2;
            const spot = spotted ? 1 - 0.75 * smoothstep(0.7, 0.76, fbm(x * 3, y * 3, mu * 3, seed + 9, 4)) : 1;
            const rgb = blackbodyRgb(star.temperature * (0.78 + 0.22 * mu));
            const brightness = limb * granule * spot * STAR_EXPOSURE;
            for (let ch = 0; ch < 3; ch++) {
                data[o + ch] = rgb[ch] * brightness + Math.max(0, brightness - 1) * 120;
            }
            data[o + 3] = 255 * Math.min(1, (1 - Math.sqrt(d2)) * r + 0.5);
        }
    }
}

/**
 * An asteroid's relief, worked out once: a lumpy outline from noise, a dome of rock with bumps, its craters as bowls
 * with raised rims, albedo for its composition, and a network of cracks for when tides melt it.
 * @param {Asteroid} ast
 * @returns {Relief}
 */
export function asteroidRelief(ast) {
    const size = Math.ceil(ast.radius * 1.35) * 2;
    const half = size / 2;
    const n = size * size;
    const normals = new Float32Array(n * 3);
    const albedo = new Float32Array(n * 3);
    const alpha = new Float32Array(n);
    const cracks = new Float32Array(n);
    const height = new Float32Array(n);
    const seed = seedOf(ast.id);
    const base = ROCK[ast.kind];
    const detail = 6 / ast.radius;
    const outline = new Float32Array(OUTLINE_STEPS);
    for (let i = 0; i < OUTLINE_STEPS; i++) {
        const theta = (i / OUTLINE_STEPS) * TAU;
        outline[i] = ast.radius * (0.84 + 0.32 * fbm(Math.cos(theta) * 1.3 + 5, Math.sin(theta) * 1.3 + 5, 0.5, seed, 3));
    }
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const u = px + 0.5 - half;
            const v = py + 0.5 - half;
            const k = py * size + px;
            const edge = outline[Math.floor(((Math.atan2(v, u) / TAU + 1) % 1) * OUTLINE_STEPS) % OUTLINE_STEPS];
            const rho = Math.hypot(u, v);
            alpha[k] = Math.max(0, Math.min(1, edge + 0.5 - rho));
            const dome = Math.sqrt(Math.max(0, 1 - (rho / edge) ** 2));
            let h = dome * ast.radius * 0.8 + fbm(u * detail, v * detail, 0.3, seed + 3, 3) * 6;
            let tone = 0.85 + 0.3 * fbm(u * detail * 2, v * detail * 2, 0.7, seed + 5, 2);
            for (const crater of ast.craters) {
                const d = Math.hypot(u - crater.x, v - crater.y) / crater.r;
                if (d < 1) {
                    h -= crater.r * 0.45 * (1 - d * d);
                    tone *= 0.85;
                } else if (d < 1.3) {
                    const rim = 1 - (d - 1) / 0.3;
                    h += crater.r * 0.12 * rim;
                    tone *= 1 + 0.12 * rim;
                }
            }
            height[k] = h;
            for (let ch = 0; ch < 3; ch++) {
                albedo[k * 3 + ch] = base[ch] * tone;
            }
            cracks[k] = smoothstep(0.86, 0.97, 1 - Math.abs(valueNoise(u * detail * 1.5, v * detail * 1.5, 0.2, seed + 11) * 2 - 1));
        }
    }
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const k = py * size + px;
            if (alpha[k] <= 0) {
                continue;
            }
            const at = (/** @type {number} */ x, /** @type {number} */ y) =>
                alpha[y * size + x] > 0 ? height[y * size + x] : height[k] - ast.radius * 0.3;
            const nx = (at(Math.max(0, px - 1), py) - at(Math.min(size - 1, px + 1), py)) / 2;
            const ny = (at(px, Math.max(0, py - 1)) - at(px, Math.min(size - 1, py + 1))) / 2;
            const length = Math.hypot(nx, ny, 1);
            normals[k * 3] = nx / length;
            normals[k * 3 + 1] = ny / length;
            normals[k * 3 + 2] = 1 / length;
        }
    }
    return {size, normals, albedo, alpha, cracks};
}

/**
 * Lights an asteroid's relief into out: lights are the stars in the asteroid's own frame, each in its colour, and
 * molten (0 to 1) how far tides have melted the rock, which then glows through its cracks.
 * @param {Pixels} out
 * @param {Relief} relief
 * @param {{lights: LightSource[], molten: number, metal: boolean}} options
 */
export function shadeAsteroid(out, relief, {lights, molten, metal}) {
    const terms = lightTerms(lights, 0);
    const lz = 0.12;
    const hot = blackbodyRgb(1400 + molten * 1600);
    const data = out.data;
    const lit = [0, 0, 0];
    for (let k = 0; k < relief.size * relief.size; k++) {
        const o = k * 4;
        const a = relief.alpha[k];
        if (a <= 0) {
            data[o + 3] = 0;
            continue;
        }
        const nx = relief.normals[k * 3];
        const ny = relief.normals[k * 3 + 1];
        const nz = relief.normals[k * 3 + 2];
        lit.fill(ASTEROID_AMBIENT);
        let spec = 0;
        for (const term of terms) {
            const ndl = Math.max(0, nx * term.x * 0.99 + ny * term.y * 0.99 + nz * lz);
            const gleam = metal && ndl > 0 ? Math.max(0, nx * term.x * 0.5 + ny * term.y * 0.5 + nz * 0.85) ** 30 * 0.6 : 0;
            for (let ch = 0; ch < 3; ch++) {
                lit[ch] += ndl * term.rgb[ch] * 1.6;
            }
            spec += gleam * term.share;
        }
        const glow = molten * (0.35 + 0.65 * relief.cracks[k]);
        for (let ch = 0; ch < 3; ch++) {
            const rock = relief.albedo[k * 3 + ch] * lit[ch] + spec * lit[ch];
            data[o + ch] = 255 * gamma(rock) * (1 - glow * 0.6) + hot[ch] * glow;
        }
        data[o + 3] = 255 * a;
    }
}

/**
 * The texel a longitude and latitude fall in, wrapping longitude.
 * @param {PlanetSurface} surface
 * @param {number} lon
 * @param {number} lat
 */
function texelIndex(surface, lon, lat) {
    const u = (((lon / TAU) % 1) + 1) % 1;
    const i = Math.min(surface.width - 1, Math.floor(u * surface.width));
    const j = Math.max(0, Math.min(surface.height - 1, Math.floor((0.5 - lat / Math.PI) * surface.height)));
    return j * surface.width + i;
}

/**
 * The glow of a planet's atmosphere just outside its limb, brightest where a star lights it.
 * @param {Uint8ClampedArray} data
 * @param {number} o
 * @param {number} dist in planet radii
 * @param {number} x position in the planet's frame
 * @param {number} y
 * @param {number} strength
 * @param {Rgb} scatter
 * @param {ReturnType<typeof lightTerms>} terms
 */
function writeHalo(data, o, dist, x, y, strength, scatter, terms) {
    if (strength <= 0 || dist >= ATMOSPHERE_REACH) {
        data[o + 3] = 0;
        return;
    }
    const fade = (1 - (dist - 1) / (ATMOSPHERE_REACH - 1)) ** 2;
    let lit = 0;
    const color = [0, 0, 0];
    for (const term of terms) {
        const facing = Math.max(0, (x * term.x + y * term.y) / dist + 0.3) / 1.3;
        lit = Math.max(lit, facing * term.share);
        for (let ch = 0; ch < 3; ch++) {
            color[ch] += scatter[ch] * 255 * term.rgb[ch] * facing;
        }
    }
    const peak = Math.max(1e-6, ...color);
    for (let ch = 0; ch < 3; ch++) {
        data[o + ch] = (color[ch] / peak) * scatter[ch] * 255;
    }
    data[o + 3] = 255 * Math.min(1, fade * lit * strength * 0.8);
}

/**
 * How much of the starlight reaches a point on a ringed planet past the shadow its rings throw: follow the ray from
 * the point towards the star to the ring plane and look up the rings' density there.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} lx
 * @param {number} ly
 * @param {Body} body
 * @param {number} seed
 */
function ringShadow(x, y, z, lx, ly, body, seed) {
    // The ring plane's normal is (0, -s, c); the point is (x, y, z) in planet radii and the light (lx, ly, 0).
    const s = Math.sin(VIEW_INCLINATION);
    const c = Math.cos(VIEW_INCLINATION);
    const ldn = -s * ly;
    if (Math.abs(ldn) < 1e-6) {
        return 1;
    }
    const t = -(-s * y + c * z) / ldn;
    if (t <= 0) {
        return 1;
    }
    const rho = Math.hypot(x + lx * t, y + ly * t, z) * body.radius;
    return 1 - ringDensity((rho - body.ringInner) / (body.ringOuter - body.ringInner), seed) * 0.7;
}

/**
 * The surface colour, shine, glow and cloud for a point p on a planet's unit sphere at latitude lat.
 * @param {Body} body
 * @param {number} seed
 * @returns {(p: {x: number, y: number, z: number}, lat: number) => {rgb: Rgb, shine: number, glow: number, cloud: number}}
 */
function texelPainter(body, seed) {
    switch (body.subtype) {
        case 'terrestrial':
            return (p, lat) => {
                const h = fbm(p.x * 2.2 + 3, p.y * 2.2, p.z * 2.2, seed, 6);
                const cloudNoise = fbm(p.x * 3 + 9, p.y * 3, p.z * 5, seed + 7, 5);
                const cloud = Math.round(smoothstep(0.52, 0.72, cloudNoise) * 230);
                const ice = Math.abs(lat) > 1.18 - 0.15 * fbm(p.x * 4, p.y * 4, p.z * 4, seed + 2, 3);
                if (ice) {
                    return {rgb: [232, 238, 244], shine: 60, glow: 0, cloud};
                }
                if (h < 0.53) {
                    const depth = h / 0.53;
                    return {rgb: mix([6, 22, 52], [22, 70, 118], depth ** 3), shine: 255, glow: 0, cloud};
                }
                const height = (h - 0.53) / 0.47;
                const dry = smoothstep(0.45, 0.7, fbm(p.x * 3, p.y * 3, p.z * 3, seed + 4, 4)) * (1 - Math.abs(Math.abs(lat) - 0.45) * 1.5);
                const green = mix([52, 78, 38], [112, 98, 70], Math.min(1, height * 2.2));
                const city = fbm(p.x * 9, p.y * 9, p.z * 9, seed + 5, 3);
                return {
                    rgb: mix(green, [176, 146, 102], Math.max(0, dry)),
                    shine: 10,
                    glow: Math.round(smoothstep(0.62, 0.75, city) * 255),
                    cloud,
                };
            };
        case 'gas_giant': {
            const zone = mix(parseColor(body.color), [236, 222, 196], 0.7);
            const belt = mix(parseColor(body.bandColor ?? body.color), [70, 44, 28], 0.35);
            return (p, lat) => {
                const turbulence = fbm(p.x * 2, p.y * 2, p.z * 7, seed, 5);
                const band = 0.5 + 0.5 * Math.sin(lat * 11 + turbulence * 3.2);
                const swirl = fbm(p.x * 6, p.y * 6, p.z * 14, seed + 3, 4);
                let rgb = mix(belt, zone, smoothstep(0.25, 0.75, band + (swirl - 0.5) * 0.5));
                const storm = ((lat + 0.38) / 0.09) ** 2 + (Math.atan2(p.y, p.x) / 0.32) ** 2;
                if (storm < 1) {
                    rgb = mix(rgb, [184, 96, 70], (1 - storm) * 0.85);
                }
                return {rgb, shine: 0, glow: 0, cloud: 0};
            };
        }
        case 'ice':
            return (p) => {
                const frost = fbm(p.x * 3, p.y * 3, p.z * 3, seed, 5);
                const ridge = 1 - Math.abs(valueNoise(p.x * 7 + 1, p.y * 7, p.z * 7, seed + 1) * 2 - 1);
                const crack = smoothstep(0.9, 0.97, ridge);
                const rgb = mix(mix([176, 198, 214], [236, 244, 250], frost), [104, 132, 150], crack);
                return {rgb, shine: 140, glow: 0, cloud: 0};
            };
        default:
            return (p) => {
                const crust = fbm(p.x * 4, p.y * 4, p.z * 4, seed, 5);
                const fissure = smoothstep(0.62, 0.8, cells(p.x * 4, p.y * 4, p.z * 4, seed + 1));
                const lake = smoothstep(0.7, 0.78, fbm(p.x * 2, p.y * 2, p.z * 2, seed + 2, 4));
                const rgb = mix([30, 26, 24], [64, 52, 44], crust);
                return {rgb, shine: 0, glow: Math.round(Math.max(fissure, lake) * 255), cloud: 0};
            };
    }
}

/**
 * @param {Rgb} a
 * @param {Rgb} b
 * @param {number} t
 * @returns {Rgb}
 */
function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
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
 * Linear light to the screen's sRGB curve, clipped at white.
 * @param {number} c
 */
function gamma(c) {
    const v = Math.max(0, Math.min(1, c));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}
