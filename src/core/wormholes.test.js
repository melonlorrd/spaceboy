import assert from 'node:assert/strict';
import {test} from 'node:test';

import {enterThroat, placeInWorld, stepThroat, TRANSITION_FACTOR, throatTide} from './wormholes.js';

const B0 = 36;
const MOUTH = /** @type {any} */ ({x: 0, y: 0, throatRadius: B0});
const PARTNER = {x: 10000, y: 0};

/**
 * Flies a traveller from the left edge of the mouth's region towards +x at impact parameter b until it leaves.
 * @param {number} b
 * @param {number} speed
 */
function flyThrough(b, speed) {
    const t = /** @type {any} */ ({x: -B0 * TRANSITION_FACTOR * 0.99, y: b, vx: speed, vy: 0, throat: null});
    t.throat = enterThroat(t, MOUTH, PARTNER);
    for (let i = 0; i < 10000; i++) {
        if (stepThroat(t, 1)) {
            break;
        }
    }
    return t;
}

test('a traveller passes through the throat exactly when its impact parameter is below b0, at unchanged speed', async (t) => {
    const cases = [
        ['dead centre', 0, true],
        ['half the throat', 0.5, true],
        ['just inside', 0.97, true],
        ['just outside', 1.03, false],
        ['well outside', 2, false],
    ];
    for (const [name, ratio, passes] of cases) {
        await t.test(name, () => {
            const out = flyThrough(ratio * B0, 3);
            assert.equal(out.throat.crossed, passes);
            const nearPartner = Math.hypot(out.x - PARTNER.x, out.y - PARTNER.y) < B0 * TRANSITION_FACTOR * 1.1;
            assert.equal(nearPartner, passes);
            assert.ok(Math.abs(Math.hypot(out.vx, out.vy) - 3) < 3 * 0.02, `speed ${Math.hypot(out.vx, out.vy)}`);
        });
    }
});

test('flying straight in keeps the heading out of the other mouth', () => {
    const out = flyThrough(0, 4);
    assert.ok(out.x > PARTNER.x, 'comes out on the far side');
    assert.ok(out.vx > 3.9 && Math.abs(out.vy) < 0.05, `velocity ${out.vx}, ${out.vy}`);
});

test('entering and placing back in the world round-trips position and velocity', async (t) => {
    const cases = [
        ['radially inwards', {x: 150, y: 0, vx: -2, vy: 0}],
        ['tangential', {x: 0, y: 200, vx: 3, vy: 0}],
        ['oblique', {x: -120, y: 90, vx: 1.5, vy: -2.5}],
        ['near the throat', {x: 30, y: 30, vx: 0.4, vy: 0.9}],
        ['fast and far', {x: 210, y: -40, vx: -20, vy: 7}],
    ];
    for (const [name, state] of cases) {
        await t.test(name, () => {
            const s = enterThroat({...state, throat: null}, MOUTH, PARTNER);
            const back = {x: 0, y: 0, vx: 0, vy: 0};
            placeInWorld(back, s);
            for (const key of /** @type {const} */ (['x', 'y', 'vx', 'vy'])) {
                assert.ok(Math.abs(back[key] - state[key]) < 1e-9, `${key}: ${back[key]} vs ${state[key]}`);
            }
        });
    }
});

test('throat tides grow with speed squared and peak at the throat', async (t) => {
    const at = (/** @type {number} */ l) => ({mouth: {x: 0, y: 0}, other: PARTNER, b0: B0, l, dl: 0, phi: 0, h: 0, crossed: false});
    const cases = [
        ['at rest', at(0), 0, 0],
        ['at the throat', at(0), 2, 4 / (B0 * B0)],
        ['twice as fast is four times', at(0), 4, 16 / (B0 * B0)],
        ['one throat radius out is a quarter', at(B0), 2, (4 * B0 * B0) / (2 * B0 * B0) ** 2],
    ];
    for (const [name, s, v, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(throatTide(s, v) - want) < 1e-15);
        });
    }
});
