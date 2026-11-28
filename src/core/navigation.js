// Where the ship is and what it is doing: location, orbit, engine margin, hull temperature, clocks and the coast path.

import {advance, clocks, gravityAt, tidalGradient, WORLD_SCALE} from './gravity.js';
import {orbitState, sectorOf} from './sectors.js';
import {centerOf, engineLimit} from './ship.js';
import {environmentKelvin, equilibriumKelvin, radiatingArea} from './thermal.js';
import {mouthAt, TRANSITION_FACTOR} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Conic} Conic
 * @typedef {import('../types.js').Vec} Vec
 * @typedef {import('../types.js').Flyby} Flyby
 */

/** One astronomical unit: the home planet's orbit. */
export const AU = 583 * WORLD_SCALE;

/** Below this pull, in px per frame^2, nothing dominates and the ship is in interstellar space. */
const INTERSTELLAR_PULL = 0.002 * WORLD_SCALE;
const PREDICTION_STEPS = 240;
const PREDICTION_STEP = 4;
const PLANET_VICINITY = 4;
/** A pass within this many radii of a moving planet or star counts as a flyby. */
const ASSIST_RADII = 6;
/** Within this fraction of periapsis distance the ship counts as at periapsis, for the Oberth hint. */
const AT_PERIAPSIS = 0.08;
/** Orbits rounder than this gain too little from a periapsis burn to mention. */
const OBERTH_ECCENTRICITY = 0.15;

/** Spectral classes by the lowest surface temperature in kelvin, hottest first. */
const SPECTRAL_CLASSES = /** @type {const} */ ([
    ['O', 30000, 50000],
    ['B', 10000, 30000],
    ['A', 7500, 10000],
    ['F', 6000, 7500],
    ['G', 5200, 6000],
    ['K', 3700, 5200],
    ['M', 2400, 3700],
]);

/**
 * The Morgan–Keenan spectral type for a surface temperature, such as "G2" for the Sun's 5772 K.
 * @param {number} kelvin
 */
export function spectralType(kelvin) {
    const [letter, low, high] = SPECTRAL_CLASSES.find(([, from]) => kelvin >= from) ?? SPECTRAL_CLASSES[SPECTRAL_CLASSES.length - 1];
    const step = Math.floor(((high - Math.min(kelvin, high)) / (high - low)) * 10);
    return `${letter}${Math.max(0, Math.min(9, step))}`;
}

/**
 * What kind of object this is, as an astronomer would label it, such as "G2V MAIN-SEQUENCE STAR".
 * @param {Body} body
 */
export function bodyLabel(body) {
    switch (body.subtype) {
        case 'red_dwarf':
            return `${spectralType(body.temperature)}V RED DWARF`;
        case 'yellow_main_sequence':
            return `${spectralType(body.temperature)}V MAIN-SEQUENCE STAR`;
        case 'red_supergiant':
            return `${spectralType(body.temperature)}Ia RED SUPERGIANT`;
        case 'blue_supergiant':
            return `${spectralType(body.temperature)}Ia BLUE SUPERGIANT`;
        case 'white_dwarf':
            return `DA${Math.round(50400 / body.temperature)} WHITE DWARF`;
        case 'pulsar':
            return 'PULSAR / NEUTRON STAR';
        case 'gas_giant':
            return 'GAS GIANT';
        case 'terrestrial':
            return 'TERRESTRIAL PLANET';
        case 'ice':
            return 'ICE WORLD';
        default:
            return 'LAVA WORLD';
    }
}

/**
 * @param {BlackHole} bh
 */
export function blackHoleLabel(bh) {
    return `${Math.round(bh.mass)} SOLAR MASS BLACK HOLE, SPIN ${Math.abs(bh.spin).toFixed(2)}`;
}

/**
 * Everything the pilot needs to know about the player's situation.
 * @param {Game} game
 * @returns {Nav}
 */
export function navigation(game) {
    const ship = game.ships[0];
    const c = centerOf(ship);
    const g = gravityAt(game, c.x, c.y, ship.vx, ship.vy);
    const pull = Math.hypot(g.x, g.y);
    const reference = dominantMass(game, c);
    const blackHole = reference && 'rs' in reference ? reference : null;
    const time = clocks(game, c.x, c.y, ship.vx, ship.vy);
    const place = locate(game, c, reference, pull);
    const prediction = ship.throat ? {path: [], end: /** @type {const} */ ('wormhole'), flyby: null} : coastPath(game, c, ship);
    const orbit = reference && pull >= INTERSTELLAR_PULL ? orbitAround(reference, c, ship) : null;
    return {
        location: place.name,
        kind: place.kind,
        sector: {x: sectorOf(c.x), y: sectorOf(c.y)},
        distance: place.distance,
        unit: blackHole ? 'rs' : 'AU',
        unitSize: blackHole ? blackHole.rs : AU,
        pull,
        twr: pull > 0 ? engineLimit(ship, false) / pull : Infinity,
        orbit,
        hullKelvin: ship.temp,
        equilibriumKelvin: equilibriumKelvin(environmentKelvin(game, c.x, c.y), radiatingArea(ship)),
        oberth: reference && orbit ? oberthGain(reference, orbit, Math.hypot(reference.x - c.x, reference.y - c.y)) : 0,
        tidalStress: tidalGradient(game, c.x, c.y).gradient * ship.w,
        clockRate: time.rate,
        blueshift: time.blueshift,
        shipTime: game.shipTime,
        universeTime: game.time,
        blackHole,
        trajectory: prediction.path,
        trajectoryEnd: prediction.end,
        trajectoryFrames: (prediction.path.length - 1) * PREDICTION_STEP,
        flyby: prediction.flyby,
    };
}

/**
 * The osculating Kepler orbit of a point at c with velocity v around a mass: periapsis and apoapsis distances and
 * points, period in frames, and for an escape the speed left at infinity. Black holes get the Newtonian estimate.
 * The velocity counts relative to the mass, which may itself be moving, like a planet or a black hole in a binary.
 * @param {{x: number, y: number, mu: number, vx?: number, vy?: number}} mass
 * @param {Vec} c
 * @param {{vx: number, vy: number}} velocity
 * @returns {Conic}
 */
export function orbitAround(mass, c, velocity) {
    const v = {vx: velocity.vx - (mass.vx ?? 0), vy: velocity.vy - (mass.vy ?? 0)};
    const rx = c.x - mass.x;
    const ry = c.y - mass.y;
    const r = Math.hypot(rx, ry);
    const speed2 = v.vx * v.vx + v.vy * v.vy;
    const energy = speed2 / 2 - mass.mu / r;
    const radial = rx * v.vx + ry * v.vy;
    const ex = ((speed2 - mass.mu / r) * rx - radial * v.vx) / mass.mu;
    const ey = ((speed2 - mass.mu / r) * ry - radial * v.vy) / mass.mu;
    const e = Math.hypot(ex, ey);
    const ux = e > 1e-9 ? ex / e : rx / r;
    const uy = e > 1e-9 ? ey / e : ry / r;
    const h = rx * v.vy - ry * v.vx;
    const periapsis = (h * h) / (mass.mu * (1 + e));
    const periapsisPoint = {x: mass.x + ux * periapsis, y: mass.y + uy * periapsis};
    if (energy < 0) {
        const a = -mass.mu / (2 * energy);
        const apoapsis = a * (1 + e);
        return {
            bound: true,
            eccentricity: e,
            periapsis,
            apoapsis,
            period: 2 * Math.PI * Math.sqrt(a ** 3 / mass.mu),
            excessSpeed: 0,
            periapsisPoint,
            apoapsisPoint: {x: mass.x - ux * apoapsis, y: mass.y - uy * apoapsis},
        };
    }
    return {
        bound: false,
        eccentricity: e,
        periapsis,
        apoapsis: Infinity,
        period: Infinity,
        excessSpeed: Math.sqrt(2 * energy),
        periapsisPoint,
        apoapsisPoint: null,
    };
}

/**
 * The Oberth effect: a burn adds kinetic energy at the rate v per unit of delta-v, so it pays most where the ship is
 * fastest. At periapsis of an eccentric orbit this is how many times more energy a burn gains than at the far end:
 * (1 + e) / (1 - e) for a bound orbit, v_periapsis / v_infinity for an escape. 0 away from periapsis.
 * @param {{mu: number}} mass
 * @param {Conic} orbit
 * @param {number} dist the ship's distance from the mass
 */
export function oberthGain(mass, orbit, dist) {
    if (
        orbit.eccentricity < OBERTH_ECCENTRICITY ||
        orbit.periapsis <= 0 ||
        Math.abs(dist - orbit.periapsis) > orbit.periapsis * AT_PERIAPSIS
    ) {
        return 0;
    }
    if (orbit.bound) {
        return (1 + orbit.eccentricity) / Math.max(1e-6, 1 - orbit.eccentricity);
    }
    if (orbit.excessSpeed <= 0) {
        return 0;
    }
    return Math.sqrt(1 + (2 * mass.mu) / (orbit.periapsis * orbit.excessSpeed ** 2));
}

/**
 * The star or black hole pulling hardest at c.
 * @param {Game} game
 * @param {Vec} c
 * @returns {Body | BlackHole | null}
 */
function dominantMass(game, c) {
    /** @type {Body | BlackHole | null} */
    let best = null;
    let bestPull = 0;
    for (const mass of [...game.bodies, ...game.blackHoles]) {
        const pull = mass.mu / Math.max(1, Math.hypot(mass.x - c.x, mass.y - c.y)) ** 2;
        if (pull > bestPull) {
            bestPull = pull;
            best = mass;
        }
    }
    return best;
}

/**
 * Names the place: a wormhole mouth or planet close by, otherwise the dominant mass, otherwise interstellar space.
 * @param {Game} game
 * @param {Vec} c
 * @param {Body | BlackHole | null} reference
 * @param {number} pull
 */
function locate(game, c, reference, pull) {
    const mouth = mouthAt(game, c.x, c.y);
    if (mouth) {
        return {name: mouth.name, kind: 'ELLIS WORMHOLE MOUTH', distance: Math.hypot(mouth.x - c.x, mouth.y - c.y)};
    }
    const planet = game.bodies.find((b) => b.type === 'planet' && Math.hypot(b.x - c.x, b.y - c.y) < b.radius * PLANET_VICINITY);
    if (planet) {
        return {name: planet.name, kind: bodyLabel(planet), distance: Math.hypot(planet.x - c.x, planet.y - c.y)};
    }
    if (!reference || pull < INTERSTELLAR_PULL) {
        const nearest = game.bodies
            .filter((b) => b.type === 'star')
            .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
        return {
            name: 'INTERSTELLAR SPACE',
            kind: nearest ? `NEAREST STAR ${nearest.name}` : 'NO STAR IN RANGE',
            distance: nearest ? Math.hypot(nearest.x - c.x, nearest.y - c.y) : 0,
        };
    }
    const kind = 'rs' in reference ? blackHoleLabel(reference) : bodyLabel(reference);
    return {name: reference.name, kind, distance: Math.hypot(reference.x - c.x, reference.y - c.y)};
}

/**
 * Where the ship would go with its engines off: a free fall under gravity until it crosses a horizon, hits a star or
 * planet, or reaches a wormhole mouth. Planets and binary stars and black holes move along their orbits as the path
 * goes on, so it shows a gravity assist as it will really happen: the closest pass by a moving body, and how much
 * faster or slower the ship leaves than it came.
 * @param {Game} game
 * @param {Vec} c
 * @param {{vx: number, vy: number}} v
 * @returns {{path: Vec[], end: Nav['trajectoryEnd'], flyby: Flyby | null}}
 */
function coastPath(game, c, v) {
    const bodies = game.bodies.map((b) => (b.orbit ? {...b} : b));
    const blackHoles = game.blackHoles.map((bh) => (bh.orbit ? {...bh} : bh));
    const future = {...game, bodies, blackHoles};
    /** @type {(Body | BlackHole)[]} */
    const movers = [...bodies.filter((b) => b.orbit), ...blackHoles.filter((bh) => bh.orbit)];
    const m = {x: c.x, y: c.y, vx: v.vx, vy: v.vy};
    const path = [{x: m.x, y: m.y}];
    /** @type {{mass: Body | BlackHole, distance: number, point: Vec} | null} */
    let closest = null;
    /** @type {Nav['trajectoryEnd']} */
    let end = 'coast';
    for (let i = 0; i < PREDICTION_STEPS; i++) {
        for (const mover of movers) {
            if (mover.orbit) {
                Object.assign(mover, orbitState(mover.orbit, game.time + (i + 0.5) * PREDICTION_STEP));
            }
        }
        const captured = advance(future, m, PREDICTION_STEP);
        path.push({x: m.x, y: m.y});
        for (const mover of movers) {
            const distance = Math.hypot(mover.x - m.x, mover.y - m.y);
            if (distance < assistReach(mover) && (!closest || distance < closest.distance)) {
                closest = {mass: mover, distance, point: {x: m.x, y: m.y}};
            }
        }
        if (captured) {
            end = 'horizon';
            break;
        }
        if (bodies.some((b) => Math.hypot(b.x - m.x, b.y - m.y) < b.radius)) {
            end = 'impact';
            break;
        }
        if (game.wormholes.some((w) => Math.hypot(w.x - m.x, w.y - m.y) < w.throatRadius * TRANSITION_FACTOR)) {
            end = 'wormhole';
            break;
        }
    }
    const crashed = closest && end === 'impact' && Math.hypot(closest.mass.x - m.x, closest.mass.y - m.y) < assistReach(closest.mass);
    const left = closest && !crashed && end !== 'horizon' && Math.hypot(closest.mass.x - m.x, closest.mass.y - m.y) > closest.distance * 2;
    const flyby =
        closest && left
            ? {
                  name: closest.mass.name,
                  point: closest.point,
                  distance: closest.distance,
                  radius: 'rs' in closest.mass ? closest.mass.rs : closest.mass.radius,
                  gain: Math.hypot(m.vx, m.vy) - Math.hypot(v.vx, v.vy),
              }
            : null;
    return {path, end, flyby};
}

/**
 * How close a pass by a moving body counts as a flyby: a few planet radii, or a black hole's tidal zone.
 * @param {Body | BlackHole} mass
 */
function assistReach(mass) {
    return 'rs' in mass ? mass.rs * 60 : mass.radius * ASSIST_RADII;
}
