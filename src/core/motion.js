// Moving anything in free fall: along the wormhole geodesic inside a throat, otherwise under gravity.

import {advance} from './gravity.js';
import {enterThroat, mouthAt, partnerOf, stepThroat} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Vec} Vec
 * @typedef {import('./wormholes.js').Traveller} Traveller
 */

/**
 * Moves a traveller by dt frames with an optional thrust. transited is true when it passed through a throat this frame,
 * and captured is the black hole whose horizon it crossed.
 * @param {Game} game
 * @param {Traveller} t
 * @param {number} dt
 * @param {Vec} [thrust]
 * @param {boolean} [ghost] a spectator feels no gravity, but still goes through wormholes
 * @returns {{captured: BlackHole | null, transited: boolean}}
 */
export function moveFreely(game, t, dt, thrust, ghost = false) {
    if (!t.throat) {
        const wh = mouthAt(game, t.x, t.y);
        if (wh) {
            t.throat = enterThroat(t, wh, partnerOf(game, wh));
        }
    }
    if (t.throat) {
        const before = t.throat.crossed;
        const inThroat = /** @type {Traveller & {throat: import('../types.js').Throat}} */ (t);
        const left = stepThroat(inThroat, dt, thrust);
        const transited = inThroat.throat.crossed !== before;
        if (left) {
            t.throat = null;
        }
        return {captured: null, transited};
    }
    if (ghost) {
        t.vx += (thrust?.x ?? 0) * dt;
        t.vy += (thrust?.y ?? 0) * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        return {captured: null, transited: false};
    }
    return {captured: advance(game, t, dt, thrust), transited: false};
}

/**
 * The same for something whose x and y are the top-left corner of a w by h box, such as a ship or a crate.
 * @param {Game} game
 * @param {Traveller & {w: number, h: number}} box
 * @param {number} dt
 * @param {Vec} [thrust]
 * @param {boolean} [ghost]
 */
export function moveBox(game, box, dt, thrust, ghost = false) {
    const t = {x: box.x + box.w / 2, y: box.y + box.h / 2, vx: box.vx, vy: box.vy, throat: box.throat};
    const result = moveFreely(game, t, dt, thrust, ghost);
    box.x = t.x - box.w / 2;
    box.y = t.y - box.h / 2;
    box.vx = t.vx;
    box.vy = t.vy;
    box.throat = t.throat;
    return result;
}
