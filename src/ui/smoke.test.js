// Renders every screen and overlay in happy-dom, empty and with a full game, and checks nothing broken reaches the page.

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {Window} from 'happy-dom';

import {alarmList} from '../core/alarms.js';
import {hudView} from '../core/hud.js';
import {navigation} from '../core/navigation.js';
import {radarBlips, sensorView} from '../core/radar.js';
import {createShip} from '../core/ship.js';
import {createSky} from '../core/sky.js';
import {targeting} from '../core/targeting.js';
import {touchLayout} from '../core/touch.js';
import {fakeSurface, idleControls, recordingContext, runFrames, testGame} from '../testing.js';
import {drawSky} from './draw-nav.js';
import {drawRadar} from './draw-radar.js';
import {drawDeathScreen, drawWorld} from './draw-world.js';
import {isOverlayVisible, renderHud, renderSoundButton, setOverlay} from './hud.js';
import {createSprites} from './sprites.js';
import {renderTouchLayout} from './touch.js';

const PAGE = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8');
const BAD_TEXT = /\b(null|undefined|NaN)\b|\[object Object\]/;

/**
 * A full game: enemies of every class, every weapon, crates, projectiles, explosions and text in flight, a contract
 * running, alarms sounding, damaged systems and deployed radiators.
 */
function fullGame() {
    const game = testGame({seed: 21, difficulty: 'hard', highScore: 123456});
    const p = game.ships[0];
    p.hp = 1e6;
    p.weapons = ['laser', 'torpedo'];
    p.deflector = true;
    p.deflectorTimer = 1234;
    p.radiators = true;
    for (const aiClass of /** @type {const} */ (['grunt', 'assault', 'sniper'])) {
        const enemy = createShip(p.x + 200, p.y + 100, false, aiClass);
        enemy.radiators = aiClass === 'sniper';
        game.ships.push(enemy);
    }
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
    p.temp = 1900;
    p.systems = {engine: 0.5, sensors: 0.2, radiators: 0.8, reactor: 0.1, weapons: 1};
    p.hitArcs = [{angle: 1, life: 20}];
    for (const kind of /** @type {const} */ (['durability', 'deflector', 'torpedo'])) {
        game.crates.push({x: p.x + 50, y: p.y, vx: 0, vy: 0, w: 20, h: 20, kind, spin: 1, dead: false, throat: null});
    }
    return game;
}

/**
 * The whole HUD view for a game, the way the entry point builds it.
 * @param {import('../types.js').Game} game
 */
function viewOf(game) {
    const nav = navigation(game);
    return hudView(game, nav, targeting(game), alarmList(game, nav));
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
        ['playing, fresh game', (/** @type {Document} */ doc) => renderHud(doc, viewOf(testGame()))],
        ['playing, full game', (/** @type {Document} */ doc) => renderHud(doc, viewOf(fullGame()))],
        [
            'paused',
            (/** @type {Document} */ doc) => {
                setOverlay(doc, 'loader-screen', false);
                setOverlay(doc, 'pause-overlay', true);
                renderHud(doc, viewOf(fullGame()));
            },
        ],
        [
            'game over',
            (/** @type {Document} */ doc) => {
                setOverlay(doc, 'loader-screen', false);
                setOverlay(doc, 'restart-btn', true);
                const game = fullGame();
                game.ships[0].hp = -20;
                renderHud(doc, viewOf(game));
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

test('touch controls mark the page so panels move out of the thumbs way', () => {
    const window = loadPage();
    const doc = /** @type {Document} */ (/** @type {unknown} */ (window.document));
    renderTouchLayout(doc, touchLayout({hasTouch: false, wide: true, floating: true}));
    assert.ok(doc.body.classList.contains('touch'));
    renderTouchLayout(doc, touchLayout({hasTouch: false, wide: true, floating: false}));
    assert.ok(!doc.body.classList.contains('touch'));
    window.close();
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
    assert.equal(doc.getElementById('status-effect')?.textContent, 'DEFLECTOR 10 s');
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
            drawSky(world.ctx, createSky(), 1280, 800, fakeSurface, null);
            drawSky(world.ctx, createSky(), 1280, 800, fakeSurface, /** @type {any} */ ({width: 2000, height: 800}));
            const nav = navigation(game);
            const aim = targeting(game);
            const surfaces = {sky: null, bloom: fakeSurface(320, 200), sprites: createSprites(fakeSurface)};
            drawWorld(world.ctx, game, nav, aim, hudView(game, nav, aim, alarmList(game, nav)), 12345, surfaces);
            drawDeathScreen(world.ctx, game.view, game);
            const radar = recordingContext();
            drawRadar(radar.ctx, {width: 200, height: 200}, radarBlips(game), sensorView(game), {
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
