// Entry point: connects the browser (platform), the game rules (core) and the screen (ui), and runs the frame loop.

import {alarmList, updateAlarms} from './core/alarms.js';
import {viewScale} from './core/camera.js';
import {createInputState, readControls} from './core/controls.js';
import {createGame, frameStep, isOver, stepGame} from './core/game.js';
import {formatHighScore, hudView, parseHighScore} from './core/hud.js';
import {navigation} from './core/navigation.js';
import {radarBlips, sensorView} from './core/radar.js';
import {createSky} from './core/sky.js';
import {targeting} from './core/targeting.js';
import {touchLayout} from './core/touch.js';
import {bindInput} from './input.js';
import {createAudio} from './platform/audio.js';
import {hasTouchScreen, isWideScreen} from './platform/device.js';
import {requestFrame} from './platform/frames.js';
import {browserStorage, createStorage} from './platform/storage.js';
import {drawSky, SKY_MARGIN} from './ui/draw-nav.js';
import {drawRadar} from './ui/draw-radar.js';
import {BLOOM_DOWNSCALE, drawDeathScreen, drawWorld} from './ui/draw-world.js';
import {renderHud, renderSoundButton, setOverlay} from './ui/hud.js';
import {createSprites} from './ui/sprites.js';
import {renderTouchLayout} from './ui/touch.js';

/**
 * @typedef {import('./types.js').Game} Game
 * @typedef {import('./types.js').DifficultyName} DifficultyName
 */

const HIGH_SCORE_KEY = 'spaceboy_highscore';
const FLOATING_STICKS_KEY = 'spaceboy_touchClean';
const SKY_REPAINT_DELAY_MS = 200;

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('gameCanvas'));
const radarCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('minimapCanvas'));
const ctx = context(canvas);
const radarCtx = context(radarCanvas);
const storage = createStorage(browserStorage());
const audio = createAudio();
const input = createInputState();
const view = {width: 0, height: 0, scale: 1};
const sky = createSky();
const skyCanvas = document.createElement('canvas');
const skyCtx = context(skyCanvas);
skyCanvas.width = 0;
let skyRepaint = 0;
const bloom = makeSurface(1, 1);
const sprites = createSprites(makeSurface);

/** @type {{game: Game | null, paused: boolean, lastFrame: number, floating: boolean, soundOn: boolean}} */
const session = {game: null, paused: false, lastFrame: 0, floating: false, soundOn: true};

resize();
window.addEventListener('resize', resize);
const savedFloating = storage.get(FLOATING_STICKS_KEY);
// Floating sticks by default only on big screens without touch, where fixed sticks would be in the way.
session.floating = savedFloating !== null ? savedFloating === 'true' : !(hasTouchScreen(window) || !isWideScreen(window));
showTouchLayout();

bindInput(window, document, input, {
    start,
    restart: () => location.reload(),
    togglePause,
    toggleSound,
    toggleTouchMode,
    isPlaying: () => session.game !== null,
    isFloating: () => session.floating,
    hasTouch: () => hasTouchScreen(window),
    unlockAudio: () => audio.init(),
    now: () => performance.now(),
});

/** @param {DifficultyName} difficulty */
function start(difficulty) {
    setOverlay(document, 'loader-screen', false);
    if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
    }
    window.focus();
    audio.init();
    session.game = createGame({difficulty, rng: Math.random, view, highScore: parseHighScore(storage.get(HIGH_SCORE_KEY))});
    session.paused = false;
    session.lastFrame = 0;
    renderHud(document, hudView(session.game));
    requestFrame(frame);
}

function togglePause() {
    if (!session.game || isOver(session.game)) {
        return;
    }
    session.paused = !session.paused;
    setOverlay(document, 'pause-overlay', session.paused);
}

function toggleSound() {
    audio.init();
    session.soundOn = audio.toggle();
    renderSoundButton(document, session.soundOn);
}

function toggleTouchMode() {
    session.floating = !session.floating;
    storage.set(FLOATING_STICKS_KEY, String(session.floating));
    showTouchLayout();
}

function showTouchLayout() {
    renderTouchLayout(document, touchLayout({hasTouch: hasTouchScreen(window), wide: isWideScreen(window), floating: session.floating}));
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    Object.assign(view, {width: canvas.width, height: canvas.height, scale: viewScale(window.innerWidth)});
    bloom.canvas.width = Math.ceil(canvas.width / BLOOM_DOWNSCALE);
    bloom.canvas.height = Math.ceil(canvas.height / BLOOM_DOWNSCALE);
    // Painting the sky takes a moment, so while a window is being dragged it waits until the size settles.
    window.clearTimeout(skyRepaint);
    skyRepaint = window.setTimeout(paintSky, skyCanvas.width === 0 ? 0 : SKY_REPAINT_DELAY_MS);
}

function paintSky() {
    skyCanvas.width = canvas.width + SKY_MARGIN * 2;
    skyCanvas.height = canvas.height + SKY_MARGIN * 2;
    drawSky(skyCtx, sky, skyCanvas.width, skyCanvas.height, makeSurface);
}

/** @param {number} timestamp */
function frame(timestamp) {
    const game = session.game;
    if (!game) {
        return;
    }
    const deltaMs = session.lastFrame ? timestamp - session.lastFrame : 0;
    session.lastFrame = timestamp;
    if (session.paused) {
        requestFrame(frame);
        return;
    }

    const now = performance.now();
    const controls = readControls(input, now);
    input.pressed.clear();
    const best = game.highScore;
    const dt = frameStep(deltaMs);
    stepGame(game, controls, dt);
    const nav = navigation(game);
    const aim = targeting(game);
    const alarms = alarmList(game, nav);
    updateAlarms(game, alarms, controls.ack, dt);
    for (const cue of game.sounds.splice(0)) {
        audio.play(cue.name, cue.variant);
    }
    if (game.highScore > best) {
        storage.set(HIGH_SCORE_KEY, formatHighScore(game.highScore));
    }

    const hud = hudView(game, nav, aim, alarms);
    renderHud(document, hud);
    drawWorld(ctx, game, nav, aim, hud, now, {sky: skyCanvas.width > 0 ? skyCanvas : null, bloom, sprites});
    const player = game.ships[0];
    drawRadar(radarCtx, radarCanvas, radarBlips(game), sensorView(game), {
        alive: player.hp > 0,
        aimAngle: player.aimAngle,
        sweep: game.radarSweep,
        timeMs: now,
    });

    if (isOver(game)) {
        drawDeathScreen(ctx, view, game);
        setOverlay(document, 'restart-btn', true);
        return;
    }
    requestFrame(frame);
}

/**
 * An offscreen canvas for the renderer's sprites and bloom buffer.
 * @param {number} width
 * @param {number} height
 */
function makeSurface(width, height) {
    const target = document.createElement('canvas');
    target.width = width;
    target.height = height;
    return {canvas: target, ctx: context(target)};
}

/** @param {HTMLCanvasElement} target */
function context(target) {
    const c = target.getContext('2d');
    if (!c) {
        throw new Error(`no 2d context for canvas "#${target.id}"`);
    }
    return c;
}
