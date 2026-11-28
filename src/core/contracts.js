// Contracts: paid jobs at named places, with deadlines kept by the universe's clock, not the pilot's.

import {floatText, playSound, TEXT_ALERT, TEXT_GAIN} from './effects.js';
import {gravityAt, WORLD_SCALE} from './gravity.js';
import {orbitAround} from './navigation.js';
import {centerOf} from './ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Contract} Contract
 * @typedef {import('../types.js').ContractBoard} ContractBoard
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
 */

const FRAMES_PER_SECOND = 60;
/** Frames before the first job is offered, and between one job ending and the next. */
export const FIRST_OFFER = 300;
const BETWEEN_OFFERS = 600;
const RESULT_FRAMES = 240;
/** Places further than this are not offered. */
const OFFER_REACH = 3000 * WORLD_SCALE;
/** Kills count towards a hunt only this close to its target. */
export const HUNT_RADIUS = 1000 * WORLD_SCALE;
const ORBIT_SECONDS = 20;
const TRANSIT_RADIUS = 900;
/** Universe frames allowed: a minute to spare plus the trip at a third of cruise speed. */
const BASE_DEADLINE = 3600;
const TRIP_SPEED = 2.3;

/** @returns {ContractBoard} */
export function createBoard() {
    return {current: null, nextIn: FIRST_OFFER, result: null, resultTimer: 0};
}

/**
 * Offers a job when none is running, and checks the running one: progress, completion and the deadline.
 * dt is the pilot's own time, used for how long an orbit has been held; deadlines run on game.time.
 * @param {Game} game
 * @param {number} dt
 */
export function updateContracts(game, dt) {
    const board = game.contracts;
    if (board.resultTimer > 0) {
        board.resultTimer -= dt;
        if (board.resultTimer <= 0) {
            board.result = null;
        }
    }
    const job = board.current;
    if (!job) {
        board.nextIn -= dt;
        if (board.nextIn <= 0) {
            board.current = offer(game);
            board.nextIn = BETWEEN_OFFERS;
        }
        return;
    }
    advanceJob(game, job, dt);
    if (job.progress >= job.count) {
        game.score += job.reward;
        finish(game, `CONTRACT COMPLETE +${job.reward} W$`);
        playSound(game, 'contract', 'complete');
        const c = centerOf(game.ships[0]);
        floatText(game, c.x, c.y - 40, `CONTRACT +${job.reward} W$`, TEXT_GAIN);
    } else if (game.time > job.deadline) {
        finish(game, 'CONTRACT EXPIRED');
        playSound(game, 'contract', 'failed');
        const c = centerOf(game.ships[0]);
        floatText(game, c.x, c.y - 40, 'CONTRACT EXPIRED', TEXT_ALERT);
    }
}

/**
 * A new job at a place within reach, or null if there is nowhere to send the pilot.
 * @param {Game} game
 * @returns {Contract | null}
 */
export function offer(game) {
    const c = centerOf(game.ships[0]);
    const rng = game.rng;
    const near = (/** @type {{x: number, y: number}} */ p) => Math.hypot(p.x - c.x, p.y - c.y) < OFFER_REACH;
    /** @type {(Body | BlackHole)[]} */
    const masses = [...game.bodies.filter((b) => b.type === 'star'), ...game.blackHoles].filter(near);
    const mouths = game.wormholes.filter(near);
    const roll = rng();
    const base = {progress: 0, startKills: game.kills, startTransits: game.transits, exitX: 0, exitY: 0};
    if (mouths.length > 0 && (roll < 0.2 || masses.length === 0)) {
        const wh = mouths[Math.floor(rng() * mouths.length)];
        return {
            ...base,
            kind: 'transit',
            target: wh.name,
            x: wh.x,
            y: wh.y,
            exitX: wh.targetX,
            exitY: wh.targetY,
            count: 1,
            reward: 3000,
            limit: 0,
            deadline: deadline(game, c, wh),
        };
    }
    if (masses.length === 0) {
        return null;
    }
    const mass = masses[Math.floor(rng() * masses.length)];
    if (roll < 0.6 && game.difficulty.hostile) {
        const count = 2 + Math.floor(rng() * 3);
        return {
            ...base,
            kind: 'hunt',
            target: mass.name,
            x: mass.x,
            y: mass.y,
            count,
            reward: 1200 * count,
            limit: 0,
            deadline: deadline(game, c, mass),
        };
    }
    const hole = 'rs' in mass;
    return {
        ...base,
        kind: 'orbit',
        target: mass.name,
        x: mass.x,
        y: mass.y,
        count: ORBIT_SECONDS,
        reward: hole ? 8000 : 5000,
        limit: orbitLimit(mass),
        deadline: deadline(game, c, mass),
    };
}

/**
 * The largest apoapsis that still counts as a close orbit: inside 8 rs of a black hole, or a few heat reaches of a star.
 * @param {Body | BlackHole} mass
 */
export function orbitLimit(mass) {
    if ('rs' in mass) {
        return mass.rs * 8;
    }
    return Math.max(mass.radius * 8, mass.heatRadius * 1.8);
}

/**
 * Whether a ship at c moving at v is on a bound orbit around mass with its apoapsis inside limit, and mass is the
 * one pulling it hardest.
 * @param {Game} game
 * @param {Body | BlackHole} mass
 * @param {{x: number, y: number}} c
 * @param {{vx: number, vy: number}} v
 * @param {number} limit
 */
export function holdsOrbit(game, mass, c, v, limit) {
    const own = mass.mu / Math.max(1, Math.hypot(mass.x - c.x, mass.y - c.y)) ** 2;
    const g = gravityAt(game, c.x, c.y, v.vx, v.vy);
    if (own < Math.hypot(g.x, g.y) * 0.6) {
        return false;
    }
    const orbit = orbitAround(mass, c, v);
    return orbit.bound && orbit.apoapsis < limit && orbit.periapsis > ('rs' in mass ? mass.rs * 2 : mass.radius);
}

/**
 * @param {Game} game
 * @param {Contract} job
 * @param {number} dt
 */
function advanceJob(game, job, dt) {
    const player = game.ships[0];
    const c = centerOf(player);
    if (job.kind === 'hunt') {
        const newKills = game.kills - job.startKills;
        if (newKills > 0 && Math.hypot(job.x - c.x, job.y - c.y) < HUNT_RADIUS) {
            job.progress += newKills;
        }
        job.startKills = game.kills;
    } else if (job.kind === 'transit') {
        const transited = game.transits > job.startTransits;
        job.startTransits = game.transits;
        const atMouth =
            Math.hypot(job.x - c.x, job.y - c.y) < TRANSIT_RADIUS || Math.hypot(job.exitX - c.x, job.exitY - c.y) < TRANSIT_RADIUS;
        if (transited && atMouth) {
            job.progress = 1;
        }
    } else {
        const mass = [...game.bodies, ...game.blackHoles].find((m) => m.name === job.target);
        const holding = mass !== undefined && holdsOrbit(game, mass, c, player, job.limit);
        job.progress = holding ? job.progress + dt / FRAMES_PER_SECOND : 0;
    }
}

/**
 * @param {Game} game
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 */
function deadline(game, from, to) {
    return game.time + BASE_DEADLINE + Math.hypot(to.x - from.x, to.y - from.y) / TRIP_SPEED;
}

/**
 * @param {Game} game
 * @param {string} result
 */
function finish(game, result) {
    const board = game.contracts;
    board.current = null;
    board.nextIn = BETWEEN_OFFERS;
    board.result = result;
    board.resultTimer = RESULT_FRAMES;
}
