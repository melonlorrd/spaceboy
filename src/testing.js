// Shared test helpers: a seeded random source, a recording 2D canvas context and ready-made games and controls.

import {createGame, stepGame} from './core/game.js';

/**
 * @typedef {import('./types.js').Controls} Controls
 * @typedef {import('./types.js').Game} Game
 * @typedef {import('./types.js').DifficultyName} DifficultyName
 * @typedef {{method: string, args: unknown[]}} Call
 */

/**
 * A deterministic random source (mulberry32), so tests replay the same game.
 * @param {number} seed
 * @returns {() => number}
 */
export function seededRng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * A new game on a 1280 by 800 screen with a seeded random source.
 * @param {{seed?: number, difficulty?: DifficultyName, highScore?: number}} [options]
 * @returns {Game}
 */
export function testGame({seed = 1, difficulty = 'medium', highScore = 0} = {}) {
    return createGame({difficulty, rng: seededRng(seed), view: {width: 1280, height: 800, scale: 1}, highScore});
}

/**
 * Controls with nothing pressed, plus any overrides.
 * @param {Partial<Controls>} [overrides]
 * @returns {Controls}
 */
export function idleControls(overrides = {}) {
    return {
        move: {x: 0, y: 0},
        moveHeld: false,
        aimStick: null,
        aimKeys: null,
        aimPointer: null,
        fire: false,
        boost: false,
        swap: false,
        weapon1: false,
        weapon2: false,
        bomb: false,
        radiators: false,
        sensors: false,
        hold: false,
        ack: false,
        ...overrides,
    };
}

/**
 * A stand-in for CanvasRenderingContext2D that records every call and property write.
 * calls lists them in order; badNumbers lists any that received NaN or Infinity.
 * @returns {{ctx: CanvasRenderingContext2D, calls: Call[], badNumbers: Call[]}}
 */
export function recordingContext() {
    /** @type {Call[]} */
    const calls = [];
    /** @type {Call[]} */
    const badNumbers = [];
    const record = (/** @type {string} */ method, /** @type {unknown[]} */ args) => {
        const call = {method, args};
        calls.push(call);
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) {
            badNumbers.push(call);
        }
    };
    const gradient = {addColorStop: (/** @type {unknown[]} */ ...args) => record('addColorStop', args)};
    /** @type {Record<string | symbol, unknown>} */
    const state = {};
    const ctx = new Proxy(state, {
        get(target, prop) {
            if (prop in target) {
                return target[prop];
            }
            return (/** @type {unknown[]} */ ...args) => {
                record(String(prop), args);
                if (prop === 'createImageData') {
                    const [width, height] = /** @type {[number, number]} */ (args);
                    return {width, height, data: new Uint8ClampedArray(width * height * 4)};
                }
                return String(prop).startsWith('create') ? gradient : undefined;
            };
        },
        set(target, prop, value) {
            record(`set ${String(prop)}`, [value]);
            target[prop] = value;
            return true;
        },
    });
    return {ctx: /** @type {CanvasRenderingContext2D} */ (/** @type {unknown} */ (ctx)), calls, badNumbers};
}

/**
 * A stand-in for an offscreen canvas and its context, for the sprite cache: the canvas has a size and the context
 * records like recordingContext.
 * @param {number} width
 * @param {number} height
 * @returns {{canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D}}
 */
export function fakeSurface(width, height) {
    const canvas = /** @type {HTMLCanvasElement} */ (/** @type {unknown} */ ({width, height}));
    return {canvas, ctx: recordingContext().ctx};
}

/**
 * Runs a game for a number of 60 Hz frames with the given controls.
 * @param {Game} game
 * @param {number} frames
 * @param {(frame: number) => Controls} [controlsAt]
 */
export function runFrames(game, frames, controlsAt = () => idleControls()) {
    for (let i = 0; i < frames && game.ships[0].hp > 0; i++) {
        stepGame(game, controlsAt(i), 1);
    }
}
