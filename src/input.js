// Wires keyboard, mouse, touch and button events to the input state and the app's actions.

import {actionForKey, blocksDefault, readStick, releaseAll} from './core/controls.js';
import {difficultyForKey, parseDifficulty} from './core/difficulty.js';
import {isOverlayVisible} from './ui/hud.js';
import {moveKnob, placeStick, resetStick} from './ui/touch.js';

/**
 * @typedef {import('./types.js').InputState} InputState
 * @typedef {import('./types.js').DifficultyName} DifficultyName
 * @typedef {{
 *   start(difficulty: DifficultyName): void, restart(): void, togglePause(): void, toggleSound(): void,
 *   toggleTouchMode(): void, isPlaying(): boolean, isFloating(): boolean, hasTouch(): boolean, unlockAudio(): void, now(): number,
 * }} App
 * @typedef {{base: HTMLElement, knob: HTMLElement, pointerId: number | null, center: {x: number, y: number}, deadZone: number}} StickControl
 */

const STICK_TRAVEL = 44;
const UI_SELECTORS = [
    '#controls',
    '#master',
    '#pause-overlay',
    '#loader-screen',
    '#mobile-actions',
    '#minimap-panel',
    '.ctrl-btn',
    '.mob-btn',
];

/**
 * @param {Window} win
 * @param {Document} doc
 * @param {InputState} input
 * @param {App} app
 */
export function bindInput(win, doc, input, app) {
    const canvas = byId(doc, 'gameCanvas');
    const focusGame = () => {
        if (doc.activeElement !== canvas && doc.activeElement?.tagName !== 'BUTTON') {
            canvas.focus();
        }
    };
    /** @type {{move: StickControl, aim: StickControl}} */
    const sticks = {
        move: stickControl(doc, 'touch-joystick', 'touch-knob', 3),
        aim: stickControl(doc, 'touch-aim-joystick', 'touch-aim-knob', 5),
    };
    const release = (/** @type {StickControl} */ stick) => {
        stick.pointerId = null;
        Object.assign(stick === sticks.move ? input.moveStick : input.aimStick, {x: 0, y: 0, active: false});
        resetStick(stick.base, stick.knob, app.isFloating());
    };

    bindKeyboard(win, doc, input, app);
    bindMouse(win, input, app, focusGame);
    bindTouch(win, input, app, sticks, focusGame, release);
    bindButtons(doc, input, app, focusGame);
    canvas.addEventListener('pointerdown', focusGame);
    win.addEventListener('contextmenu', (e) => e.preventDefault());
    win.addEventListener('blur', () => {
        releaseAll(input);
        release(sticks.move);
        release(sticks.aim);
    });
}

/**
 * @param {Window} win
 * @param {Document} doc
 * @param {InputState} input
 * @param {App} app
 */
function bindKeyboard(win, doc, input, app) {
    win.addEventListener('keydown', (e) => {
        const key = e.key ?? '';
        const code = e.code ?? '';
        if (isOverlayVisible(doc, 'loader-screen') && !app.isPlaying()) {
            app.start(difficultyForKey(key, code));
            e.preventDefault();
            return;
        }
        if (isOverlayVisible(doc, 'restart-btn') && (key.toLowerCase() === 'r' || key === 'Enter' || key === ' ' || code === 'Space')) {
            app.restart();
            e.preventDefault();
            return;
        }
        const action = actionForKey(key, code);
        if (!action) {
            return;
        }
        if (action === 'pause') {
            app.togglePause();
        } else if (action === 'mute') {
            app.toggleSound();
        } else {
            input.held.add(action);
            input.pressed.add(action);
        }
        if (blocksDefault(action)) {
            e.preventDefault();
        }
    });
    win.addEventListener('keyup', (e) => {
        const action = actionForKey(e.key ?? '', e.code ?? '');
        if (action) {
            input.held.delete(action);
        }
    });
}

/**
 * @param {Window} win
 * @param {InputState} input
 * @param {App} app
 * @param {() => void} focusGame
 */
function bindMouse(win, input, app, focusGame) {
    win.addEventListener('mousemove', (e) => aimMouse(input, app, e));
    win.addEventListener('mousedown', (e) => {
        if (isUiElement(e.target)) {
            return;
        }
        app.unlockAudio();
        focusGame();
        if (e.button === 0) {
            pressMouse(input);
        }
    });
    win.addEventListener('mouseup', (e) => {
        if (e.button === 0) {
            input.mouse.down = false;
        }
    });
    win.addEventListener('wheel', () => input.pressed.add('swap'), {passive: true});
}

/**
 * Touches on the left half drive the movement stick and on the right half the aim-and-fire stick.
 * @param {Window} win
 * @param {InputState} input
 * @param {App} app
 * @param {{move: StickControl, aim: StickControl}} sticks
 * @param {() => void} focusGame
 * @param {(stick: StickControl) => void} release
 */
function bindTouch(win, input, app, sticks, focusGame, release) {
    const drag = (/** @type {StickControl} */ stick, /** @type {PointerEvent} */ e) => {
        const read = readStick(e.clientX - stick.center.x, e.clientY - stick.center.y, STICK_TRAVEL, stick.deadZone);
        moveKnob(stick.knob, read.knobX, read.knobY);
        Object.assign(stick === sticks.move ? input.moveStick : input.aimStick, read.stick);
    };

    win.addEventListener('pointerdown', (e) => {
        if (isUiElement(e.target)) {
            return;
        }
        app.unlockAudio();
        focusGame();
        const sticksShown = sticks.move.base.style.display !== 'none';
        const touchy = e.pointerType === 'touch' || (!app.isFloating() && app.hasTouch()) || sticksShown;
        if (!touchy) {
            aimMouse(input, app, e);
            if (e.button === 0) {
                pressMouse(input);
            }
            return;
        }
        const stick = e.clientX < win.innerWidth * 0.5 ? sticks.move : sticks.aim;
        if (stick.pointerId === null) {
            stick.pointerId = e.pointerId;
            stick.center = {x: e.clientX, y: e.clientY};
            placeStick(stick.base, e.clientX, e.clientY);
            drag(stick, e);
        }
    });
    win.addEventListener('pointermove', (e) => {
        const stick = [sticks.move, sticks.aim].find((s) => s.pointerId === e.pointerId);
        if (stick) {
            drag(stick, e);
        } else if (e.pointerType !== 'touch') {
            aimMouse(input, app, e);
        }
    });
    const end = (/** @type {PointerEvent} */ e) => {
        for (const stick of [sticks.move, sticks.aim]) {
            if (stick.pointerId === e.pointerId) {
                release(stick);
            }
        }
    };
    win.addEventListener('pointerup', (e) => {
        end(e);
        if (e.pointerType !== 'touch' && e.button === 0) {
            input.mouse.down = false;
        }
    });
    win.addEventListener('pointercancel', end);
}

/**
 * @param {Document} doc
 * @param {InputState} input
 * @param {App} app
 * @param {() => void} focusGame
 */
function bindButtons(doc, input, app, focusGame) {
    const click = (/** @type {string} */ id, /** @type {(button: HTMLElement) => void} */ run) => {
        const button = byId(doc, id);
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            run(button);
            button.blur();
        });
    };
    click('touch-toggle', () => {
        app.toggleTouchMode();
        focusGame();
    });
    click('sound-toggle', () => {
        app.toggleSound();
        focusGame();
    });
    click('pause-toggle', () => app.togglePause());
    click('resume-btn', () => {
        app.togglePause();
        focusGame();
    });
    click('abort-btn', () => app.restart());
    click('restart-btn', () => app.restart());
    click('fullscreen-toggle', () => {
        if (doc.fullscreenElement) {
            doc.exitFullscreen();
        } else {
            doc.documentElement.requestFullscreen().catch((err) => console.warn(err));
        }
        focusGame();
    });
    for (const button of doc.querySelectorAll('.start-diff-btn')) {
        button.addEventListener('click', () => app.start(parseDifficulty(button.getAttribute('data-diff'))));
    }

    // Respond on pointerdown so the action happens the moment a thumb lands, not on release.
    for (const [id, action] of /** @type {const} */ ([
        ['swp-btn', 'swap'],
        ['bmb-btn', 'bomb'],
        ['rad-btn', 'radiators'],
        ['sns-btn', 'sensors'],
        ['flt-btn', 'hold'],
        ['master', 'ack'],
    ])) {
        const button = byId(doc, id);
        const press = (/** @type {Event} */ e) => {
            e.preventDefault();
            e.stopPropagation();
            app.unlockAudio();
            input.pressed.add(action);
            focusGame();
        };
        button.addEventListener('pointerdown', press);
        button.addEventListener('click', press);
    }
}

/**
 * @param {InputState} input
 * @param {App} app
 * @param {MouseEvent} e
 */
function aimMouse(input, app, e) {
    input.mouse.x = e.clientX;
    input.mouse.y = e.clientY;
    input.mouse.movedAt = app.now();
}

/** @param {InputState} input */
function pressMouse(input) {
    input.mouse.down = true;
    input.pressed.add('fire');
}

/** @param {EventTarget | null} target */
function isUiElement(target) {
    if (!(target instanceof Element)) {
        return false;
    }
    return target.tagName === 'BUTTON' || UI_SELECTORS.some((selector) => target.closest(selector));
}

/**
 * @param {Document} doc
 * @param {string} baseId
 * @param {string} knobId
 * @param {number} deadZone
 * @returns {StickControl}
 */
function stickControl(doc, baseId, knobId, deadZone) {
    return {base: byId(doc, baseId), knob: byId(doc, knobId), pointerId: null, center: {x: 0, y: 0}, deadZone};
}

/**
 * @param {Document} doc
 * @param {string} id
 */
function byId(doc, id) {
    const el = doc.getElementById(id);
    if (!el) {
        throw new Error(`missing element "#${id}"`);
    }
    return el;
}
