// The infinite universe: deterministic sectors generated around the camera and dropped when it moves away.

import {createAsteroid} from './asteroids.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Sector} Sector
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').Inflow} Inflow
 * @typedef {import('../types.js').Rng} Rng
 * @typedef {import('../types.js').StarKind} StarKind
 * @typedef {import('../types.js').PlanetKind} PlanetKind
 */

export const SECTOR_SIZE = 2400;

const ACTIVE_RANGE = 1;
const KEEP_RANGE = 2;
const BLACK_HOLE_CHANCE = 0.125;
const STAR_SYSTEM_CHANCE = 0.65;

/**
 * Star kinds by cumulative probability, with their look and hazard strength.
 * @type {{below: number, subtype: StarKind, name: (sx: number, sy: number) => string, radius: number, color: string,
 *   coronaColor: string, heatRadius: number, heatDmgMult: number, gravityRadius: number, gravityStrength: number}[]}
 */
const STAR_KINDS = [
    {
        below: 0.2,
        subtype: 'blue_supergiant',
        name: (sx, sy) => `CYGNUS-O ${Math.abs(sx + sy * 7)}`,
        radius: 54,
        color: '#38bdf8',
        coronaColor: 'rgba(56, 189, 248, 0.45)',
        heatRadius: 250,
        heatDmgMult: 1.5,
        gravityRadius: 520,
        gravityStrength: 1.35,
    },
    {
        below: 0.48,
        subtype: 'yellow_main_sequence',
        name: (sx, sy) => `HELIOS-${Math.abs(sx * 13 + sy)}`,
        radius: 42,
        color: '#f59e0b',
        coronaColor: 'rgba(251, 191, 36, 0.4)',
        heatRadius: 190,
        heatDmgMult: 1,
        gravityRadius: 420,
        gravityStrength: 1,
    },
    {
        below: 0.72,
        subtype: 'red_supergiant',
        name: (sx, sy) => `BETELGEUSE-${Math.abs(sx * 3 + sy * 5)}`,
        radius: 70,
        color: '#dc2626',
        coronaColor: 'rgba(239, 68, 68, 0.4)',
        heatRadius: 280,
        heatDmgMult: 0.9,
        gravityRadius: 600,
        gravityStrength: 1.2,
    },
    {
        below: 0.88,
        subtype: 'white_dwarf',
        name: (sx, sy) => `SIRIUS-B ${Math.abs(sx * 11 + sy)}`,
        radius: 16,
        color: '#ffffff',
        coronaColor: 'rgba(192, 132, 252, 0.35)',
        heatRadius: 130,
        heatDmgMult: 1.25,
        gravityRadius: 380,
        gravityStrength: 1.3,
    },
    {
        below: 1,
        subtype: 'pulsar',
        name: (sx, sy) => `PULSAR PSR-${Math.abs(sx * 17 + sy)}`,
        radius: 12,
        color: '#00f0ff',
        coronaColor: 'rgba(6, 182, 212, 0.6)',
        heatRadius: 150,
        heatDmgMult: 1.4,
        gravityRadius: 450,
        gravityStrength: 1.45,
    },
];

/** @type {{below: number, subtype: PlanetKind, fields: Partial<Body>}[]} */
const PLANET_KINDS = [
    {
        below: 0.35,
        subtype: 'gas_giant',
        fields: {
            radius: 48,
            gravityRadius: 360,
            gravityStrength: 0.65,
            color: '#d97706',
            bandColor: '#b45309',
            atmosphereColor: 'rgba(245, 158, 11, 0.25)',
            ringInner: 62,
            ringOuter: 95,
            ringColor: 'rgba(217, 119, 6, 0.4)',
        },
    },
    {
        below: 0.6,
        subtype: 'terrestrial',
        fields: {
            radius: 34,
            gravityRadius: 240,
            gravityStrength: 0.45,
            color: '#0284c7',
            landColor: '#16a34a',
            cloudColor: 'rgba(255, 255, 255, 0.5)',
            atmosphereColor: 'rgba(56, 189, 248, 0.35)',
        },
    },
    {
        below: 0.8,
        subtype: 'ice',
        fields: {radius: 34, gravityRadius: 220, gravityStrength: 0.4, color: '#38bdf8', atmosphereColor: 'rgba(186, 230, 253, 0.3)'},
    },
    {
        below: 1,
        subtype: 'lava',
        fields: {
            radius: 28,
            gravityRadius: 220,
            gravityStrength: 0.45,
            heatRadius: 55,
            heatDmgMult: 0.5,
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
 * The starting system: a sun, an earth-like planet, a ringed gas giant, an asteroid belt and wormhole Alpha.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillHomeSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    const sunX = cx - 220;
    const sunY = cy - 180;
    sector.bodies.push(
        body({
            type: 'star',
            subtype: 'yellow_main_sequence',
            name: 'SOL PRIME',
            x: sunX,
            y: sunY,
            radius: 46,
            gravityRadius: 420,
            gravityStrength: 1,
            heatRadius: 190,
            heatDmgMult: 1,
            color: '#f59e0b',
            coronaColor: 'rgba(251, 191, 36, 0.45)',
        }),
        body({
            type: 'planet',
            subtype: 'terrestrial',
            name: 'TERRA NOVA',
            x: cx + 360,
            y: cy - 120,
            radius: 34,
            gravityRadius: 240,
            gravityStrength: 0.45,
            color: '#0284c7',
            landColor: '#16a34a',
            cloudColor: 'rgba(255, 255, 255, 0.55)',
            atmosphereColor: 'rgba(56, 189, 248, 0.35)',
        }),
        body({
            type: 'planet',
            subtype: 'gas_giant',
            name: 'KRONOS IX',
            x: cx + 750,
            y: cy + 400,
            radius: 52,
            gravityRadius: 360,
            gravityStrength: 0.65,
            color: '#d97706',
            bandColor: '#b45309',
            ringInner: 68,
            ringOuter: 105,
            ringColor: 'rgba(217, 119, 6, 0.45)',
            atmosphereColor: 'rgba(245, 158, 11, 0.25)',
            tilt: -0.38,
        }),
    );

    const rng = game.rng;
    for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + rng() * 0.2;
        const dist = 520 + rng() * 220;
        addAsteroid(game, sector, `ast_0_0_${i}`, sunX + Math.cos(angle) * dist, sunY + Math.sin(angle) * dist, 20 + rng() * 24);
    }

    sector.wormholes.push(wormhole(rng, 'alpha', 'omega', cx - 650, cy + 450, 'EINSTEIN-ROSEN ALPHA', 3800, -1400));
}

/**
 * A large black hole with a ring of asteroids already orbiting it.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillGargantuaSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    sector.blackHoles.push(
        blackHole(game.rng, {
            name: 'GARGANTUA SINGULARITY',
            x: cx,
            y: cy,
            shadowRadius: 46,
            ergosphereRadius: 110,
            tidalRadius: 280,
            gravityRadius: 1150,
            accretionRadius: 360,
            spin: 1,
        }),
    );

    const rng = game.rng;
    const orbitSpeed = 1.8;
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const dist = 260 + rng() * 180;
        const id = `ast_bh_${sector.sx}_${sector.sy}_${i}`;
        const x = cx + Math.cos(angle) * dist;
        const y = cy + Math.sin(angle) * dist;
        addAsteroid(game, sector, id, x, y, 18 + rng() * 22, -Math.sin(angle) * orbitSpeed, Math.cos(angle) * orbitSpeed);
    }
}

/**
 * Wormhole Omega, the exit of Alpha, next to a blue supergiant.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillOmegaSector(game, sector) {
    const {x: cx, y: cy} = sectorCenter(sector);
    sector.wormholes.push(wormhole(game.rng, 'omega', 'alpha', cx + 200, cy - 200, 'EINSTEIN-ROSEN OMEGA', 550, 1650));
    sector.bodies.push(
        body({
            type: 'star',
            subtype: 'blue_supergiant',
            name: 'RIGEL CYGNI',
            x: cx - 400,
            y: cy + 300,
            radius: 56,
            gravityRadius: 520,
            gravityStrength: 1.35,
            heatRadius: 250,
            heatDmgMult: 1.5,
            color: '#38bdf8',
            coronaColor: 'rgba(56, 189, 248, 0.5)',
        }),
    );
}

/**
 * Any other sector: maybe a black hole, maybe a star with one planet, and always an asteroid field.
 * @param {Game} game
 * @param {Sector} sector
 */
function fillRandomSector(game, sector) {
    const {sx, sy} = sector;
    const {x: cx, y: cy} = sectorCenter(sector);
    const archetype = sectorHash(sx, sy, 2);

    if (archetype < BLACK_HOLE_CHANCE) {
        sector.blackHoles.push(
            blackHole(game.rng, {
                name: `KERR SINGULARITY ${Math.abs(sx * 31 + sy)}`,
                x: cx + (sectorHash(sx, sy, 5) - 0.5) * 800,
                y: cy + (sectorHash(sx, sy, 6) - 0.5) * 800,
                shadowRadius: 42 + sectorHash(sx, sy, 7) * 10,
                ergosphereRadius: 100,
                tidalRadius: 260,
                gravityRadius: 1100,
                accretionRadius: 340,
                spin: sectorHash(sx, sy, 8) > 0.5 ? 1 : -1,
            }),
        );
    } else if (archetype < STAR_SYSTEM_CHANCE) {
        sector.bodies.push(...starSystem(sx, sy, cx, cy));
    }

    const count = 8 + Math.floor(sectorHash(sx, sy, 20) * 12);
    for (let i = 0; i < count; i++) {
        const x = sx * SECTOR_SIZE + sectorHash(sx, sy, 30 + i) * SECTOR_SIZE;
        const y = sy * SECTOR_SIZE + sectorHash(sx, sy, 40 + i) * SECTOR_SIZE;
        addAsteroid(game, sector, `ast_${sx}_${sy}_${i}`, x, y, 18 + sectorHash(sx, sy, 50 + i) * 26);
    }
}

/**
 * @param {number} sx
 * @param {number} sy
 * @param {number} cx
 * @param {number} cy
 * @returns {Body[]}
 */
function starSystem(sx, sy, cx, cy) {
    const kind = pick(STAR_KINDS, sectorHash(sx, sy, 10));
    const name = kind.name(sx, sy);
    const starX = cx + (sectorHash(sx, sy, 11) - 0.5) * 700;
    const starY = cy + (sectorHash(sx, sy, 12) - 0.5) * 700;
    const star = body({
        type: 'star',
        subtype: kind.subtype,
        name,
        x: starX,
        y: starY,
        radius: kind.radius,
        gravityRadius: kind.gravityRadius,
        gravityStrength: kind.gravityStrength,
        heatRadius: kind.heatRadius,
        heatDmgMult: kind.heatDmgMult,
        color: kind.color,
        coronaColor: kind.coronaColor,
        beamAngle: sectorHash(sx, sy, 13) * Math.PI * 2,
    });

    const planetKind = pick(PLANET_KINDS, sectorHash(sx, sy, 14));
    const dist = 360 + sectorHash(sx, sy, 15) * 350;
    const angle = sectorHash(sx, sy, 16) * Math.PI * 2;
    const planet = body({
        ...planetKind.fields,
        type: 'planet',
        subtype: planetKind.subtype,
        name: `${name} ${planetKind.subtype.toUpperCase()}`,
        x: starX + Math.cos(angle) * dist,
        y: starY + Math.sin(angle) * dist,
        tilt: -0.3,
    });
    return [star, planet];
}

/**
 * @param {number} sx
 * @param {number} sy
 */
function fieldStars(sx, sy) {
    const count = 35 + Math.floor(sectorHash(sx, sy, 1) * 30);
    const stars = [];
    for (let i = 0; i < count; i++) {
        stars.push({
            x: sx * SECTOR_SIZE + sectorHash(sx, sy, 100 + i) * SECTOR_SIZE,
            y: sy * SECTOR_SIZE + sectorHash(sx, sy, 200 + i) * SECTOR_SIZE,
            size: sectorHash(sx, sy, 400 + i) * 1.8 + 0.6,
            alpha: sectorHash(sx, sy, 500 + i) * 0.5 + 0.4,
            color: sectorHash(sx, sy, 300 + i) > 0.4 ? '#ffffff' : '#e0c3fc',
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
 * @param {number | null} [vx]
 * @param {number | null} [vy]
 */
function addAsteroid(game, sector, id, x, y, radius, vx = null, vy = null) {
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
 * @param {Partial<Body> & Pick<Body, 'type' | 'subtype' | 'name' | 'x' | 'y'>} fields
 * @returns {Body}
 */
function body(fields) {
    return {
        radius: 0,
        gravityRadius: 0,
        gravityStrength: 0,
        heatRadius: 0,
        heatDmgMult: 0,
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
 * @param {Rng} rng
 * @param {Omit<BlackHole, 'rotation' | 'inflow'>} fields
 * @returns {BlackHole}
 */
function blackHole(rng, fields) {
    const inflow = inflowRing(rng, 48, () => ({
        speed: 0.006 + rng() * 0.01,
        size: 1.2 + rng() * 2,
        color: rng() > 0.4 ? '#38bdf8' : rng() > 0.5 ? '#f59e0b' : '#c084fc',
    }));
    return {...fields, rotation: 0, inflow};
}

/**
 * One mouth of a wormhole pair, with a view of distant stars inside its throat.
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
    const inflow = inflowRing(rng, 24, () => ({
        speed: 0.007 + rng() * 0.012,
        size: 1 + rng() * 1.6,
        color: rng() > 0.3 ? '#e0f2fe' : '#bae6fd',
    }));
    return {
        id,
        targetId,
        name,
        x,
        y,
        targetX,
        targetY,
        throatRadius: 36,
        shadowRadius: 36,
        lensRadius: 220,
        pullRadius: 140,
        rotation: 0,
        throatStars,
        inflow,
    };
}

/**
 * @param {Rng} rng
 * @param {number} count
 * @param {() => {speed: number, size: number, color: string}} look
 * @returns {Inflow[]}
 */
function inflowRing(rng, count, look) {
    const list = [];
    for (let i = 0; i < count; i++) {
        list.push({distRatio: rng(), angle: rng() * Math.PI * 2, ...look()});
    }
    return list;
}
