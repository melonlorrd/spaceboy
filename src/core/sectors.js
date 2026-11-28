// The infinite universe: deterministic sectors generated around the camera and dropped when it moves away.

import {createAsteroid} from './asteroids.js';
import {blackbodyColor, diskColor, starColor} from './blackbody.js';
import {circularSpeedBlackHole, muOf, schwarzschildRadius, WORLD_SCALE} from './gravity.js';
import {rocheLimit} from './roche.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Sector} Sector
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').DiskParcel} DiskParcel
 * @typedef {import('../types.js').Rng} Rng
 * @typedef {import('../types.js').StarKind} StarKind
 * @typedef {import('../types.js').PlanetKind} PlanetKind
 * @typedef {import('../types.js').Vec} Vec
 */

export const SECTOR_SIZE = 2400 * WORLD_SCALE;
/** A hull starts to fail above the melting point of titanium. */
export const HULL_MELTING_K = 1941;

const ACTIVE_RANGE = 1;
const KEEP_RANGE = 2;
const BLACK_HOLE_CHANCE = 0.125;
/** Sectors rolling below this, and above the black hole chance, hold a binary: two stars, or a black hole and a star. */
const BINARY_CHANCE = 0.225;
const STAR_SYSTEM_CHANCE = 0.65;
/** Share of binaries that are two stars; the rest pair a black hole with a star. */
const TWO_STAR_SHARE = 0.65;
const MIN_SEPARATION = 600 * WORLD_SCALE;
const MAX_SEPARATION = 900 * WORLD_SCALE;
/** Asteroids in a binary sector only orbit the pair as a whole, further out than this many separations. */
const CIRCUMBINARY = 2;
const DISK_PARCELS = 160;
const DISK_OUTER_RS = 15;
const DISK_PROFILE_STOPS = 12;
/** Peak accretion disk temperature of a 10 solar mass black hole; it scales as M^(-1/4). */
const DISK_PEAK_10_SUNS = 1e7;
const ASTEROID_VELOCITY_SPREAD = 0.05;
const BELT_ASTEROIDS = 40;
/** Gargantua and its companion Pantagruel, in solar masses, and how far apart they orbit. */
const GARGANTUA_MASS = 25;
const PANTAGRUEL_MASS = 10;
const BINARY_SEPARATION = 1400 * WORLD_SCALE;
/** The fewest asteroids a sector's field has; up to two and a half times as many. */
const FIELD_ASTEROIDS = 16;
/** Wormhole Alpha in the home sector and its partner Omega in sector (1, -1). */
const ALPHA = {x: SECTOR_SIZE / 2 - 650 * WORLD_SCALE, y: SECTOR_SIZE / 2 + 450 * WORLD_SCALE};
const OMEGA = {x: SECTOR_SIZE * 1.5 + 200 * WORLD_SCALE, y: -SECTOR_SIZE / 2 - 200 * WORLD_SCALE};

/**
 * Star kinds by cumulative probability, with mass in solar masses and surface temperature in kelvin. Common stars
 * come first: red dwarfs outnumber everything, and the rare giants and remnants are over-represented so a run meets them.
 * A neutron star's thermal glow is left out: at its real 10 km radius it radiates about a thousandth of the Sun.
 * @type {{below: number, subtype: StarKind, name: (sx: number, sy: number) => string, radius: number, mass: number, temperature: number, radiates: boolean}[]}
 */
const STAR_KINDS = [
    {
        below: 0.4,
        subtype: 'red_dwarf',
        name: (sx, sy) => `PROXIMA-${Math.abs(sx * 5 + sy * 3)}`,
        radius: 22 * WORLD_SCALE,
        mass: 0.3,
        temperature: 3200,
        radiates: true,
    },
    {
        below: 0.7,
        subtype: 'yellow_main_sequence',
        name: (sx, sy) => `HELIOS-${Math.abs(sx * 13 + sy)}`,
        radius: 42 * WORLD_SCALE,
        mass: 1,
        temperature: 5772,
        radiates: true,
    },
    {
        below: 0.82,
        subtype: 'white_dwarf',
        name: (sx, sy) => `SIRIUS-B ${Math.abs(sx * 11 + sy)}`,
        radius: 16 * WORLD_SCALE,
        mass: 0.6,
        temperature: 7000,
        radiates: true,
    },
    {
        below: 0.9,
        subtype: 'red_supergiant',
        name: (sx, sy) => `BETELGEUSE-${Math.abs(sx * 3 + sy * 5)}`,
        radius: 70 * WORLD_SCALE,
        mass: 12,
        temperature: 3600,
        radiates: true,
    },
    {
        below: 0.95,
        subtype: 'blue_supergiant',
        name: (sx, sy) => `CYGNUS-O ${Math.abs(sx + sy * 7)}`,
        radius: 50 * WORLD_SCALE,
        mass: 12,
        temperature: 11000,
        radiates: true,
    },
    {
        below: 1,
        subtype: 'pulsar',
        name: (sx, sy) => `PULSAR PSR-${Math.abs(sx * 17 + sy)}`,
        radius: 12 * WORLD_SCALE,
        mass: 1.4,
        temperature: 1e6,
        radiates: false,
    },
];

/**
 * Planet looks and masses in solar masses. The masses are far above a real Jupiter's or Earth's so each planet's pull
 * reaches a few of its radii out and a flyby can bend a path and trade speed: a gravity assist.
 */
/** @type {{below: number, subtype: PlanetKind, mass: number, fields: Partial<Body>}[]} */
const PLANET_KINDS = [
    {
        below: 0.35,
        subtype: 'gas_giant',
        mass: 0.02,
        fields: {
            radius: 48 * WORLD_SCALE,
            color: '#d97706',
            bandColor: '#b45309',
            atmosphereColor: 'rgba(245, 158, 11, 0.25)',
            ringInner: 62 * WORLD_SCALE,
            ringOuter: 95 * WORLD_SCALE,
            ringColor: 'rgba(217, 119, 6, 0.4)',
        },
    },
    {
        below: 0.6,
        subtype: 'terrestrial',
        mass: 0.012,
        fields: {
            radius: 34 * WORLD_SCALE,
            color: '#0284c7',
            landColor: '#16a34a',
            cloudColor: 'rgba(255, 255, 255, 0.5)',
            atmosphereColor: 'rgba(56, 189, 248, 0.35)',
        },
    },
    {
        below: 0.8,
        subtype: 'ice',
        mass: 0.01,
        fields: {radius: 34 * WORLD_SCALE, color: '#38bdf8', atmosphereColor: 'rgba(186, 230, 253, 0.3)'},
    },
    {
        below: 1,
        subtype: 'lava',
        mass: 0.008,
        fields: {
            radius: 28 * WORLD_SCALE,
            heatRadius: 55 * WORLD_SCALE,
            color: '#ea580c',
            bandColor: '#f59e0b',
            atmosphereColor: 'rgba(239, 68, 68, 0.25)',
        },
    },
];

/**
 * A deterministic value in [0, 1) for a sector and salt, so a sector looks the same every time it is generated.
 * @param {number} sx
 * @param {number} sy
 * @param {number} salt
 */
export function sectorHash(sx, sy, salt) {
    let h = ((sx * 73856093) ^ (sy * 19349663) ^ (salt * 83492791)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** @param {number} coordinate */
export function sectorOf(coordinate) {
    return Math.floor(coordinate / SECTOR_SIZE);
}

/**
 * Where radiated heat from a star of this radius and surface temperature starts to melt a hull. A fast-spinning hull at
 * distance d settles at T sqrt(R / 2d) (Stefan–Boltzmann with the inverse-square law), so the reach is (R / 2)(T / T_melt)^2.
 * @param {number} radius
 * @param {number} kelvin
 */
export function heatReach(radius, kelvin) {
    return (radius / 2) * (kelvin / HULL_MELTING_K) ** 2;
}

/**
 * Loads the 3x3 sectors around a point and unloads any more than two sectors away.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function updateSectors(game, x, y) {
    const cx = sectorOf(x);
    const cy = sectorOf(y);
    for (let dy = -ACTIVE_RANGE; dy <= ACTIVE_RANGE; dy++) {
        for (let dx = -ACTIVE_RANGE; dx <= ACTIVE_RANGE; dx++) {
            loadSector(game, cx + dx, cy + dy);
        }
    }
    for (const [key, sector] of game.sectors) {
        if (Math.abs(sector.sx - cx) > KEEP_RANGE || Math.abs(sector.sy - cy) > KEEP_RANGE) {
            unloadSector(game, sector);
            game.sectors.delete(key);
        }
    }
}

/**
 * Moves every planet, and every star and black hole in a binary, along its circular orbit to the current game time.
 * @param {Game} game
 */
export function updateOrbits(game) {
    for (const body of game.bodies) {
        placeOnOrbit(body, game.time);
    }
    for (const bh of game.blackHoles) {
        placeOnOrbit(bh, game.time);
    }
}

/**
 * Where something on a circular orbit is at a time, and how fast it is moving.
 * @param {import('../types.js').Orbit} orbit
 * @param {number} time
 */
export function orbitState(orbit, time) {
    const {cx, cy, radius, phase, rate} = orbit;
    const angle = phase + rate * time;
    return {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        vx: -Math.sin(angle) * radius * rate,
        vy: Math.cos(angle) * radius * rate,
    };
}

/**
 * @param {Game} game
 * @param {number} sx
 * @param {number} sy
 */
function loadSector(game, sx, sy) {
    const key = `${sx},${sy}`;
    if (game.sectors.has(key)) {
        return;
    }
    /** @type {Sector} */
    const sector = {key, sx, sy, stars: fieldStars(sx, sy), bodies: [], blackHoles: [], wormholes: [], asteroids: []};
    fillSector(game, sector);
    for (const b of sector.bodies) {
        placeOnOrbit(b, game.time);
    }
    game.stars.push(...sector.stars);
    game.bodies.push(...sector.bodies);
    game.blackHoles.push(...sector.blackHoles);
    game.wormholes.push(...sector.wormholes);
    game.asteroids.push(...sector.asteroids);
    game.sectors.set(key, sector);
}

/**
 * @param {Game} game
 * @param {Sector} sector
 */
function unloadSector(game, sector) {
    game.stars = game.stars.filter((s) => !sector.stars.includes(s));
    game.bodies = game.bodies.filter((b) => !sector.bodies.includes(b));
    game.blackHoles = game.blackHoles.filter((b) => !sector.blackHoles.includes(b));
    game.wormholes = game.wormholes.filter((w) => !sector.wormholes.includes(w));
    game.asteroids = game.asteroids.filter((a) => !sector.asteroids.includes(a));
}

/**
 * @param {Game} game
 * @param {Sector} sector
 */
function fillSector(game, sector) {
    const {sx, sy} = sector;
    if (sx === 0 && sy === 0) {
        fillHomeSector(game, sector);
    } else if (sx === 1 && sy === 1) {
        fillGargantuaSector(game, sector);
    } else if (sx === 1 && sy === -1) {
        fillOmegaSector(game, sector);
    } else {
        fillRandomSector(game, sector);
    }
}

/**
 * The starting system: a sun, an earth-like planet, a ringed gas giant, an asteroid belt between them and wormhole Alpha.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillHomeSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    const sun = star({
        subtype: 'yellow_main_sequence',
        name: 'SOL PRIME',
        x: cx - 220 * WORLD_SCALE,
        y: cy - 180 * WORLD_SCALE,
        radius: 46 * WORLD_SCALE,
        mass: 1,
        temperature: 5772,
    });
    sector.bodies.push(
        sun,
        planet(sun, {
            subtype: 'terrestrial',
            name: 'TERRA NOVA',
            mass: 0.03,
            orbitRadius: 583 * WORLD_SCALE,
            phase: Math.atan2(60, 580),
            direction: 1,
            fields: {
                radius: 34 * WORLD_SCALE,
                color: '#0284c7',
                landColor: '#16a34a',
                cloudColor: 'rgba(255, 255, 255, 0.55)',
                atmosphereColor: 'rgba(56, 189, 248, 0.35)',
            },
        }),
        planet(sun, {
            subtype: 'gas_giant',
            name: 'KRONOS IX',
            mass: 0.02,
            orbitRadius: 1130 * WORLD_SCALE,
            phase: Math.atan2(580, 970),
            direction: 1,
            fields: {
                radius: 52 * WORLD_SCALE,
                color: '#d97706',
                bandColor: '#b45309',
                ringInner: 68 * WORLD_SCALE,
                ringOuter: 105 * WORLD_SCALE,
                ringColor: 'rgba(217, 119, 6, 0.45)',
                atmosphereColor: 'rgba(245, 158, 11, 0.25)',
                tilt: -0.38,
            },
        }),
    );

    const rng = game.rng;
    for (let i = 0; i < BELT_ASTEROIDS; i++) {
        const angle = (i / BELT_ASTEROIDS) * Math.PI * 2 + rng() * 0.05;
        const dist = (760 + rng() * 200) * WORLD_SCALE;
        const at = {x: sun.x + Math.cos(angle) * dist, y: sun.y + Math.sin(angle) * dist};
        const v = circularVelocity(sun, sun.mu, at, 1);
        addAsteroid(game, sector, `ast_0_0_${i}`, at.x, at.y, 20 + rng() * 24, v.x, v.y);
    }

    sector.wormholes.push(wormhole(rng, 'alpha', 'omega', ALPHA.x, ALPHA.y, 'EINSTEIN-ROSEN ALPHA', OMEGA.x, OMEGA.y));
}

/**
 * Gargantua, a 25 solar mass black hole, in a binary with Pantagruel, a red supergiant: both circle their centre of
 * mass in the middle of the sector, so a ship can slingshot off either. A ring of asteroids orbits the black hole.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillGargantuaSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    const bh = blackHole(game.rng, {name: 'GARGANTUA SINGULARITY', x: cx, y: cy, mass: GARGANTUA_MASS, spin: 0.9});
    const companion = star({
        subtype: 'red_supergiant',
        name: 'PANTAGRUEL',
        x: cx,
        y: cy,
        radius: 70 * WORLD_SCALE,
        mass: PANTAGRUEL_MASS,
        temperature: 3600,
    });
    pairUp(bh, companion, {x: cx, y: cy}, BINARY_SEPARATION, 1, game.time);
    sector.blackHoles.push(bh);
    sector.bodies.push(companion);

    const rng = game.rng;
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const dist = (400 + rng() * 150) * WORLD_SCALE;
        const at = {x: bh.x + Math.cos(angle) * dist, y: bh.y + Math.sin(angle) * dist};
        const speed = circularSpeedBlackHole(bh, dist);
        const id = `ast_bh_${sector.sx}_${sector.sy}_${i}`;
        addAsteroid(game, sector, id, at.x, at.y, 18 + rng() * 22, bh.vx - Math.sin(angle) * speed, bh.vy + Math.cos(angle) * speed);
    }
}

/**
 * Wormhole Omega, the exit of Alpha, beyond the reach of a blue supergiant's heat.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillOmegaSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    sector.wormholes.push(wormhole(game.rng, 'omega', 'alpha', OMEGA.x, OMEGA.y, 'EINSTEIN-ROSEN OMEGA', ALPHA.x, ALPHA.y));
    sector.bodies.push(
        star({
            subtype: 'blue_supergiant',
            name: 'RIGEL CYGNI',
            x: cx - 600 * WORLD_SCALE,
            y: cy + 500 * WORLD_SCALE,
            radius: 56 * WORLD_SCALE,
            mass: 12,
            temperature: 11000,
        }),
    );
}

/**
 * Any other sector: maybe a black hole, maybe a star with one planet, and always an asteroid field. Asteroids near a
 * star or black hole start on circular orbits around it.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillRandomSector(game, sector) {
    const {sx, sy} = sector;
    const {x: cx, y: cy} = sectorCenter(sector);
    const archetype = sectorHash(sx, sy, 2);
    const direction = sectorHash(sx, sy, 17) > 0.5 ? 1 : -1;
    /** @type {((at: Vec) => Vec | null) | null} */
    let orbitAround = null;

    if (archetype < BLACK_HOLE_CHANCE) {
        const spinSign = sectorHash(sx, sy, 8) > 0.5 ? 1 : -1;
        const bh = blackHole(game.rng, {
            name: `KERR SINGULARITY ${Math.abs(sx * 31 + sy)}`,
            x: cx + (sectorHash(sx, sy, 5) - 0.5) * 800 * WORLD_SCALE,
            y: cy + (sectorHash(sx, sy, 6) - 0.5) * 800 * WORLD_SCALE,
            mass: 6 + sectorHash(sx, sy, 7) * 14,
            spin: spinSign * (0.3 + sectorHash(sx, sy, 9) * 0.68),
        });
        sector.blackHoles.push(bh);
        orbitAround = (at) => {
            const r = Math.hypot(at.x - bh.x, at.y - bh.y);
            if (r < rocheLimit(bh) * 1.1) {
                return null;
            }
            const speed = circularSpeedBlackHole(bh, r) * Math.sign(bh.spin);
            return {x: (-(at.y - bh.y) / r) * speed, y: ((at.x - bh.x) / r) * speed};
        };
    } else if (archetype < BINARY_CHANCE) {
        const pair = binary(game, sector, direction);
        orbitAround = (at) => {
            const r = Math.hypot(at.x - cx, at.y - cy);
            return r < pair.separation * CIRCUMBINARY ? null : circularVelocity({x: cx, y: cy}, muOf(pair.mass), at, direction);
        };
    } else if (archetype < STAR_SYSTEM_CHANCE) {
        const [host, world] = starSystem(sx, sy, cx, cy, direction);
        sector.bodies.push(host, world);
        orbitAround = (at) =>
            Math.hypot(at.x - host.x, at.y - host.y) < Math.max(host.radius * 1.5, rocheLimit(host) * 1.1)
                ? null
                : circularVelocity(host, host.mu, at, direction);
    }

    const count = FIELD_ASTEROIDS + Math.floor(sectorHash(sx, sy, 20) * FIELD_ASTEROIDS * 1.5);
    for (let i = 0; i < count; i++) {
        const at = {
            x: sx * SECTOR_SIZE + sectorHash(sx, sy, 30 + i) * SECTOR_SIZE,
            y: sy * SECTOR_SIZE + sectorHash(sx, sy, 40 + i) * SECTOR_SIZE,
        };
        const v = orbitAround
            ? orbitAround(at)
            : {x: (sectorHash(sx, sy, 60 + i) - 0.5) * 0.4, y: (sectorHash(sx, sy, 70 + i) - 0.5) * 0.4};
        if (!v) {
            continue;
        }
        const spread = 1 + (sectorHash(sx, sy, 80 + i) - 0.5) * 2 * ASTEROID_VELOCITY_SPREAD;
        addAsteroid(game, sector, `ast_${sx}_${sy}_${i}`, at.x, at.y, 18 + sectorHash(sx, sy, 50 + i) * 26, v.x * spread, v.y * spread);
    }
}

/**
 * A binary at the sector's centre: two stars of kinds picked for the sector, or a black hole and a star, circling
 * their centre of mass. Returns their total mass and separation.
 * @param {Game} game
 * @param {Sector} sector
 * @param {number} direction 1 or -1
 */
function binary(game, sector, direction) {
    const {sx, sy} = sector;
    const center = sectorCenter(sector);
    const secondKind = pick(STAR_KINDS, sectorHash(sx, sy, 92));
    const secondName = secondKind.name(sx, sy);
    const second = star({...secondKind, name: `${secondName} B`, x: center.x, y: center.y});
    /** @type {Body | BlackHole} */
    let first;
    if (sectorHash(sx, sy, 90) < TWO_STAR_SHARE) {
        const firstKind = pick(STAR_KINDS, sectorHash(sx, sy, 91));
        first = star({...firstKind, name: `${secondName} A`, x: center.x, y: center.y});
        first.beamAngle = sectorHash(sx, sy, 13) * Math.PI * 2;
        sector.bodies.push(first);
    } else {
        first = blackHole(game.rng, {
            name: `KERR SINGULARITY ${Math.abs(sx * 31 + sy)}`,
            x: center.x,
            y: center.y,
            mass: 6 + sectorHash(sx, sy, 7) * 14,
            spin: direction * (0.3 + sectorHash(sx, sy, 9) * 0.68),
        });
        sector.blackHoles.push(first);
    }
    second.beamAngle = sectorHash(sx, sy, 14) * Math.PI * 2;
    sector.bodies.push(second);
    const reach = (/** @type {Body | BlackHole} */ m) => ('rs' in m ? rocheLimit(m) : m.radius * 3);
    const separation = Math.min(
        MAX_SEPARATION,
        Math.max(MIN_SEPARATION + sectorHash(sx, sy, 93) * (MAX_SEPARATION - MIN_SEPARATION), reach(first) + reach(second)),
    );
    pairUp(first, second, center, separation, direction, game.time);
    return {mass: first.mass + second.mass, separation};
}

/**
 * Puts two masses on circular orbits around their centre of mass at center, separation apart on opposite sides:
 * each at a distance in inverse proportion to its mass, both turning at sqrt(G (m1 + m2) / a^3).
 * @param {Body | BlackHole} a
 * @param {Body | BlackHole} b
 * @param {Vec} center
 * @param {number} separation
 * @param {number} direction 1 or -1
 * @param {number} time
 */
function pairUp(a, b, center, separation, direction, time) {
    const total = a.mass + b.mass;
    const rate = direction * Math.sqrt(muOf(total) / separation ** 3);
    a.orbit = {cx: center.x, cy: center.y, radius: (separation * b.mass) / total, phase: 0, rate};
    b.orbit = {cx: center.x, cy: center.y, radius: (separation * a.mass) / total, phase: Math.PI, rate};
    placeOnOrbit(a, time);
    placeOnOrbit(b, time);
}

/**
 * A star of a kind picked for the sector, and one planet on a circular orbit around it.
 * @param {number} sx
 * @param {number} sy
 * @param {number} cx
 * @param {number} cy
 * @param {number} direction 1 or -1
 * @returns {[Body, Body]}
 */
function starSystem(sx, sy, cx, cy, direction) {
    const kind = pick(STAR_KINDS, sectorHash(sx, sy, 10));
    const name = kind.name(sx, sy);
    const host = star({
        subtype: kind.subtype,
        name,
        x: cx + (sectorHash(sx, sy, 11) - 0.5) * 700 * WORLD_SCALE,
        y: cy + (sectorHash(sx, sy, 12) - 0.5) * 700 * WORLD_SCALE,
        radius: kind.radius,
        mass: kind.mass,
        temperature: kind.temperature,
        radiates: kind.radiates,
    });
    host.beamAngle = sectorHash(sx, sy, 13) * Math.PI * 2;

    const planetKind = pick(PLANET_KINDS, sectorHash(sx, sy, 14));
    const world = planet(host, {
        subtype: planetKind.subtype,
        name: `${name} ${planetKind.subtype.toUpperCase()}`,
        mass: planetKind.mass,
        orbitRadius: host.radius * 4 + (200 + sectorHash(sx, sy, 15) * 350) * WORLD_SCALE,
        phase: sectorHash(sx, sy, 16) * Math.PI * 2,
        direction,
        fields: {...planetKind.fields, tilt: -0.3},
    });
    return [host, world];
}

/**
 * @param {{subtype: StarKind, name: string, x: number, y: number, radius: number, mass: number, temperature: number, radiates?: boolean}} spec
 * @returns {Body}
 */
function star({subtype, name, x, y, radius, mass, temperature, radiates = true}) {
    return body({
        type: 'star',
        subtype,
        name,
        x,
        y,
        radius,
        mass,
        mu: muOf(mass),
        temperature,
        heatRadius: radiates ? heatReach(radius, temperature) : 0,
        color: blackbodyColor(temperature),
        coreColor: '#ffffff',
        coronaColor: blackbodyColor(temperature, 0.4),
    });
}

/**
 * A planet on a circular Kepler orbit around a star, with angular rate sqrt(G (M + m) / a^3).
 * @param {Body} host
 * @param {{subtype: PlanetKind, name: string, mass: number, orbitRadius: number, phase: number, direction: number, fields: Partial<Body>}} spec
 * @returns {Body}
 */
function planet(host, {subtype, name, mass, orbitRadius, phase, direction, fields}) {
    const rate = direction * Math.sqrt(muOf(host.mass + mass) / orbitRadius ** 3);
    return body({
        ...fields,
        type: 'planet',
        subtype,
        name,
        x: host.x,
        y: host.y,
        mass,
        mu: muOf(mass),
        temperature: 0,
        orbit: {cx: host.x, cy: host.y, radius: orbitRadius, phase, rate},
    });
}

/**
 * @param {{orbit: import('../types.js').Orbit | null, x: number, y: number, vx: number, vy: number}} b
 * @param {number} time
 */
function placeOnOrbit(b, time) {
    if (b.orbit) {
        Object.assign(b, orbitState(b.orbit, time));
    }
}

/**
 * The velocity of a circular orbit around a point mass, sqrt(GM / r) along the tangent.
 * @param {Vec} center
 * @param {number} mu
 * @param {Vec} at
 * @param {number} direction 1 or -1
 */
function circularVelocity(center, mu, at, direction) {
    const dx = at.x - center.x;
    const dy = at.y - center.y;
    const r = Math.hypot(dx, dy);
    const speed = Math.sqrt(mu / r) * direction;
    return {x: (-dy / r) * speed, y: (dx / r) * speed};
}

/**
 * @param {number} sx
 * @param {number} sy
 */
function fieldStars(sx, sy) {
    const count = 100 + Math.floor(sectorHash(sx, sy, 1) * 90);
    const stars = [];
    for (let i = 0; i < count; i++) {
        stars.push({
            x: sx * SECTOR_SIZE + sectorHash(sx, sy, 100 + i) * SECTOR_SIZE,
            y: sy * SECTOR_SIZE + sectorHash(sx, sy, 200 + i) * SECTOR_SIZE,
            size: sectorHash(sx, sy, 400 + i) * 1.8 + 0.6,
            alpha: sectorHash(sx, sy, 500 + i) * 0.5 + 0.4,
            color: starColor(sectorHash(sx, sy, 300 + i)),
        });
    }
    return stars;
}

/**
 * Adds an asteroid unless the player already destroyed the one with this id.
 * @param {Game} game
 * @param {Sector} sector
 * @param {string} id
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} vx
 * @param {number} vy
 */
function addAsteroid(game, sector, id, x, y, radius, vx, vy) {
    if (!game.destroyedAsteroids.has(id)) {
        sector.asteroids.push(createAsteroid(game.rng, x, y, radius, vx, vy, id));
    }
}

/** @param {Sector} sector */
function sectorCenter(sector) {
    return {x: sector.sx * SECTOR_SIZE + SECTOR_SIZE / 2, y: sector.sy * SECTOR_SIZE + SECTOR_SIZE / 2};
}

/**
 * @template {{below: number}} T
 * @param {T[]} table
 * @param {number} roll
 */
function pick(table, roll) {
    return table.find((row) => roll < row.below) ?? table[table.length - 1];
}

/**
 * @param {Partial<Body> & Pick<Body, 'type' | 'subtype' | 'name' | 'x' | 'y' | 'mass' | 'mu' | 'temperature'>} fields
 * @returns {Body}
 */
function body(fields) {
    return {
        vx: 0,
        vy: 0,
        radius: 0,
        heatRadius: 0,
        orbit: null,
        color: '#ffffff',
        coreColor: '#ffffff',
        coronaColor: 'rgba(0, 0, 0, 0)',
        bandColor: null,
        landColor: null,
        cloudColor: null,
        atmosphereColor: null,
        ringInner: 0,
        ringOuter: 0,
        ringColor: null,
        tilt: 0,
        pulse: 0,
        rotation: 0,
        beamAngle: 0,
        ...fields,
    };
}

/**
 * A black hole with its characteristic radii and an accretion disk from the innermost stable orbit outwards.
 * @param {Rng} rng
 * @param {{name: string, x: number, y: number, mass: number, spin: number}} spec
 * @returns {BlackHole}
 */
function blackHole(rng, {name, x, y, mass, spin}) {
    const rs = schwarzschildRadius(mass);
    const isco = 3 * rs;
    const diskOuter = DISK_OUTER_RS * rs;
    /** @type {DiskParcel[]} */
    const disk = [];
    for (let i = 0; i < DISK_PARCELS; i++) {
        disk.push({radius: isco + rng() * (diskOuter - isco), angle: rng() * Math.PI * 2, size: 1.2 + rng() * 2, color: '#ffffff'});
    }
    const diskPeak = DISK_PEAK_10_SUNS * (mass / 10) ** -0.25;
    /** @type {[number, string][]} */
    const diskProfile = [];
    for (let i = 0; i <= DISK_PROFILE_STOPS; i++) {
        const at = i / DISK_PROFILE_STOPS;
        diskProfile.push([at, diskColor(isco + (diskOuter - isco) * at + 0.01, isco, rs, diskPeak)]);
    }
    return {
        name,
        x,
        y,
        vx: 0,
        vy: 0,
        orbit: null,
        mass,
        mu: muOf(mass),
        rs,
        spin,
        photonSphere: 1.5 * rs,
        shadowRadius: ((3 * Math.sqrt(3)) / 2) * rs,
        isco,
        diskOuter,
        diskPeak,
        diskProfile,
        rotation: 0,
        disk,
    };
}

/**
 * One mouth of an Ellis wormhole pair, with a view of distant stars inside its throat.
 * @param {Rng} rng
 * @param {string} id
 * @param {string} targetId
 * @param {number} x
 * @param {number} y
 * @param {string} name
 * @param {number} targetX
 * @param {number} targetY
 * @returns {Wormhole}
 */
function wormhole(rng, id, targetId, x, y, name, targetX, targetY) {
    const throatStars = [];
    for (let i = 0; i < 35; i++) {
        throatStars.push({
            angle: rng() * Math.PI * 2,
            radiusRatio: Math.sqrt(rng()),
            size: rng() * 1.6 + 0.6,
            brightness: rng() * 0.6 + 0.4,
            speed: (rng() - 0.5) * 0.005,
            color: rng() > 0.4 ? '#ffffff' : rng() > 0.5 ? '#cfe8ff' : '#ffe8b8',
        });
    }
    return {id, targetId, name, x, y, targetX, targetY, throatRadius: 36 * WORLD_SCALE, rotation: 0, throatStars};
}
