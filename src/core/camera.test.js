import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {aberration, followPlayer, MAX_SKY_SHIFT, screenToWorld, skyExposure, updateShake, viewScale} from './camera.js';
import {C} from './gravity.js';

test('viewScale', async (t) => {
    const cases = [
        ['desktop', 1920, 1],
        ['reference width', 1280, 1],
        ['tablet', 960, 0.75],
        ['phone', 390, 0.4],
        ['tiny window', 100, 0.4],
        ['zero width', 0, 0.4],
    ];
    for (const [name, width, want] of cases) {
        await t.test(name, () => {
            assert.equal(viewScale(width), want);
        });
    }
});

test('screenToWorld', async (t) => {
    const cases = [
        ['top left at scale 1', {x: 100, y: 50}, 1, 0, 0, {x: 100, y: 50}],
        ['screen centre at half scale', {x: 10, y: 20}, 0.5, 640, 400, {x: 1290, y: 820}],
        ['negative camera', {x: -300, y: -300}, 1, 10, 10, {x: -290, y: -290}],
    ];
    for (const [name, camera, scale, sx, sy, want] of cases) {
        await t.test(name, () => {
            const game = testGame();
            game.camera = camera;
            game.view.scale = scale;
            assert.deepEqual(screenToWorld(game, sx, sy), want);
        });
    }
});

test('the camera settles on the player', () => {
    const game = testGame();
    const p = Object.assign(game.ships[0], {vx: 0, vy: 0});
    for (let i = 0; i < 200; i++) {
        followPlayer(game, 1);
    }
    assert.ok(Math.abs(game.camera.x - (p.x + p.w / 2 - 640)) < 0.01);
    assert.ok(Math.abs(game.camera.y - (p.y + p.h / 2 - 400)) < 0.01);
});

test('shake decays to exactly zero and never goes negative', () => {
    const game = testGame();
    game.shake = 1.2;
    for (let i = 0; i < 5; i++) {
        updateShake(game, 1);
        assert.ok(game.shake >= 0);
    }
    assert.equal(game.shake, 0);
    updateShake(game, 1);
    assert.equal(Math.abs(game.shakeOffset.x) + Math.abs(game.shakeOffset.y), 0);
});

test('skyExposure dims the background as bright stars fill the view', () => {
    const game = testGame();
    const home = skyExposure(game);
    assert.ok(home < 0.9 && home > 0.2, `${home}`);
    game.bodies = [];
    assert.equal(skyExposure(game), 1);
    const close = testGame();
    const sun = close.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    close.camera = {x: sun.x - 640, y: sun.y - 400};
    assert.ok(skyExposure(close) < home);
});

test('aberration tips the sky towards the direction of travel by asin(v / c), capped', async (t) => {
    const cases = [
        ['at rest', 0, 0, 0, 0],
        ['0.05 c to the right', 0.05 * C, 0, Math.asin(0.05) * 1500, 0],
        ['0.1 c downwards', 0, 0.1 * C, 0, Math.asin(0.1) * 1500],
        ['near light speed is capped', 0.9 * C, 0, MAX_SKY_SHIFT, 0],
    ];
    for (const [name, vx, vy, wantX, wantY] of cases) {
        await t.test(name, () => {
            const game = testGame();
            Object.assign(game.ships[0], {vx, vy});
            const shift = aberration(game);
            assert.ok(Math.abs(shift.x - wantX) < 1e-9 && Math.abs(shift.y - wantY) < 1e-9, `${shift.x}, ${shift.y}`);
        });
    }
});
