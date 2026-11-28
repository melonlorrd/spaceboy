// Renders every screen and overlay in happy-dom, empty and with a full game, and checks nothing broken reaches the page.

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {Window} from 'happy-dom';

import {hudView} from '../core/hud.js';
import {navigation} from '../core/navigation.js';
import {radarBlips} from '../core/radar.js';
import {createSky} from '../core/sky.js';
import {touchLayout} from '../core/touch.js';
import {idleControls, recordingContext, runFrames, testGame} from '../testing.js';
import {drawSky} from './draw-nav.js';
import {drawRadar} from './draw-radar.js';
import {drawDeathScreen, drawWorld} from './draw-world.js';
import {isOverlayVisible, renderHud, renderSoundButton, setOverlay} from './hud.js';
import {renderTouchLayout} from './touch.js';

const PAGE = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8');
const BAD_TEXT = /\b(null|undefined|NaN)\b|\[object Object\]/;

/** A full game: far from home, with enemies, every weapon, crates, projectiles, particles and text in flight. */
function fullGame() {
    const game = testGame({seed: 21, difficulty: 'hard', highScore: 123456});
    const p = game.ships[0];
    p.hp = 1e6;
    p.weapons = ['laser', 'torpedo'];
    p.deflector = true;
    p.deflectorTimer = 1234;
    runFrames(game, 400, (i) =>
        idleControls({
            move: {x: Math.sin(i / 30), y: Math.cos(i / 45)},
            moveHeld: true,
            fire: i % 3 === 0,
            boost: i % 50 < 10,
            swap: i % 90 === 0,
        }),
    );
    p.hp = 37;
    for (const kind of /** @type {const} */ (['durability', 'deflector', 'bomb', 'smg', 'laser', 'torpedo'])) {
        game.crates.push({x: p.x + 50, y: p.y, w: 20, h: 20, kind, bob: 1, dead: false});
    }
    return game;
}

function loadPage() {
    const window = new Window({url: 'http://localhost:8085/'});
    window.document.write(PAGE);
    return window;
}

/** @param {Document} doc */
function assertCleanText(doc) {
    const text = doc.body.textContent ?? '';
    assert.doesNotMatch(text, BAD_TEXT);
}

test('every screen renders clean text', async (t) => {
    const screens = [
        ['start screen', () => {}],
        ['playing, fresh game', (/** @type {Document} */ doc) => renderHud(doc, hudView(testGame()))],
        ['playing, full game', (/** @type {Document} */ doc) => renderHud(doc, hudView(fullGame()))],
        [
            'paused',
            (/** @type {Document} */ doc) => {
                setOverlay(doc, 'loader-screen', false);
                setOverlay(doc, 'pause-overlay', true);
                renderHud(doc, hudView(fullGame()));
            },
        ],
        [
            'game over',
            (/** @type {Document} */ doc) => {
                setOverlay(doc, 'loader-screen', false);
                setOverlay(doc, 'restart-btn', true);
                const game = fullGame();
                game.ships[0].hp = -20;
                renderHud(doc, hudView(game));
            },
        ],
        ['audio muted', (/** @type {Document} */ doc) => renderSoundButton(doc, false)],
        ...[
            [false, true, false],
            [false, true, true],
            [true, false, false],
            [true, false, true],
        ].map(([hasTouch, wide, floating]) => [
            `touch controls ${JSON.stringify({hasTouch, wide, floating})}`,
            (/** @type {Document} */ doc) => renderTouchLayout(doc, touchLayout({hasTouch, wide, floating})),
        ]),
    ];
    for (const [name, render] of screens) {
        await t.test(String(name), () => {
            const window = loadPage();
            const doc = /** @type {Document} */ (/** @type {unknown} */ (window.document));
            render(doc);
            assertCleanText(doc);
            window.close();
        });
    }
});

test('overlays show and hide', () => {
    const window = loadPage();
    const doc = /** @type {Document} */ (/** @type {unknown} */ (window.document));
    for (const id of /** @type {const} */ (['loader-screen', 'pause-overlay', 'restart-btn'])) {
        setOverlay(doc, id, true);
        assert.ok(isOverlayVisible(doc, id), `${id} shown`);
        setOverlay(doc, id, false);
        assert.ok(!isOverlayVisible(doc, id), `${id} hidden`);
    }
    window.close();
});

test('the HUD shows the deflector only while it lasts', () => {
    const window = loadPage();
    const doc = /** @type {Document} */ (/** @type {unknown} */ (window.document));
    const game = testGame();
    renderHud(doc, hudView(game));
    assert.equal(doc.getElementById('status-effect')?.style.display, 'none');
    Object.assign(game.ships[0], {deflector: true, deflectorTimer: 600});
    renderHud(doc, hudView(game));
    assert.equal(doc.getElementById('status-effect')?.textContent, 'DEFLECTOR: 10S');
    window.close();
});

test('canvas drawing never receives NaN, Infinity or bad text', async (t) => {
    const frames = [
        ['fresh game', () => testGame()],
        ['full game', fullGame],
        [
            'near a black hole',
            () => {
                const game = testGame();
                const p = game.ships[0];
                Object.assign(p, {x: 2400 * 1.5 - 300, y: 2400 * 1.5, hp: 1e6});
                game.camera = {x: p.x - 640, y: p.y - 400};
                runFrames(game, 30);
                return game;
            },
        ],
        [
            'game over',
            () => {
                const game = fullGame();
                game.ships[0].hp = 0;
                return game;
            },
        ],
    ];
    for (const [name, make] of frames) {
        await t.test(String(name), () => {
            const game = /** @type {() => import('../types.js').Game} */ (make)();
            const world = recordingContext();
            drawSky(world.ctx, createSky(), 1280, 800);
            drawWorld(world.ctx, game, navigation(game), 12345, null);
            drawDeathScreen(world.ctx, game.view, game);
            const radar = recordingContext();
            drawRadar(radar.ctx, {width: 160, height: 120}, radarBlips(game), {
                alive: true,
                aimAngle: 1,
                sweep: game.radarSweep,
                timeMs: 12345,
            });
            for (const {calls, badNumbers} of [world, radar]) {
                assert.deepEqual(badNumbers, [], 'non-finite canvas arguments');
                const texts = calls.filter((c) => c.method === 'fillText').map((c) => String(c.args[0]));
                assert.deepEqual(
                    texts.filter((s) => BAD_TEXT.test(s)),
                    [],
                );
                const colors = calls.filter((c) => c.method.startsWith('set ') && /Style|Color/.test(c.method)).map((c) => c.args[0]);
                assert.ok(
                    colors.every((c) => typeof c !== 'string' || !BAD_TEXT.test(c)),
                    'bad colour',
                );
            }
            assert.ok(world.calls.length > 100, 'drew something');
        });
    }
});
