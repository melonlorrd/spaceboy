import assert from 'node:assert/strict';
import {test} from 'node:test';

import {accelerateTowards, BLACK_HOLE_PULL, BLACK_HOLE_SWIRL, pullStrength, swirlStrength, WORMHOLE_PULL} from './gravity.js';

test('pullStrength', async (t) => {
    const ship = BLACK_HOLE_PULL.ship;
    const cases = [
        ['outside reach', ship, 1100, 1100, 0],
        ['far outside reach', ship, 5000, 1100, 0],
        ['at the centre', ship, 0, 1100, 0],
        ['within one unit of the centre', ship, 1, 1100, 0],
        ['negative distance', ship, -5, 1100, 0],
        ['half way, linear and inverse terms', ship, 550, 1100, (0.5 * 0.75 + 0.12 / (0.25 + 0.18)) * 0.95],
        ['clamped close in', ship, 2, 1100, (0.94 * 0.75 + 0.12 / (0.06 * 0.06 + 0.18)) * 0.95],
        ['linear only', WORMHOLE_PULL.ship, 70, 140, 0.5 * 0.45],
        ['no clamp for debris', WORMHOLE_PULL.debris, 14, 140, 0.9 * 0.8],
    ];
    for (const [name, profile, dist, radius, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(pullStrength(profile, dist, radius) - want) < 1e-12);
        });
    }
});

test('pullStrength grows towards the centre', () => {
    let previous = 0;
    for (let dist = 1100; dist > 70; dist -= 10) {
        const pull = pullStrength(BLACK_HOLE_PULL.ship, dist, 1100);
        assert.ok(pull >= previous, `pull at ${dist} fell to ${pull}`);
        previous = pull;
    }
});

test('swirlStrength', async (t) => {
    const cases = [
        ['outside reach', 1200, 1100, 0],
        ['at the centre', 0, 1100, 0],
        ['half way', 550, 1100, (0.55 / (0.5 + 0.35)) * 0.85],
        ['clamped close in', 3, 1100, (0.55 / (0.06 + 0.35)) * 0.85],
    ];
    for (const [name, dist, radius, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(swirlStrength(BLACK_HOLE_SWIRL.ship, BLACK_HOLE_PULL.ship, dist, radius) - want) < 1e-12);
        });
    }
});

test('accelerateTowards', async (t) => {
    const cases = [
        ['pull along +x', {x: 0, y: 0}, {x: 10, y: 0}, 2, 0, {vx: 2, vy: 0}],
        ['pull along -y', {x: 0, y: 0}, {x: 0, y: -10}, 1, 0, {vx: 0, vy: -1}],
        ['positive swirl turns counter-clockwise in screen space', {x: 0, y: 0}, {x: 10, y: 0}, 0, 1, {vx: 0, vy: 1}],
        ['negative swirl turns the other way', {x: 0, y: 0}, {x: 10, y: 0}, 0, -1, {vx: 0, vy: -1}],
        ['same point does nothing', {x: 5, y: 5}, {x: 5, y: 5}, 3, 3, {vx: 0, vy: 0}],
    ];
    for (const [name, from, to, pull, swirl, want] of cases) {
        await t.test(name, () => {
            const mover = {vx: 0, vy: 0};
            accelerateTowards(mover, from, to, pull, swirl);
            assert.ok(Math.abs(mover.vx - want.vx) < 1e-12 && Math.abs(mover.vy - want.vy) < 1e-12, JSON.stringify(mover));
        });
    }
});
