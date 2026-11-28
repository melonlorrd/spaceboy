// Turns raw key, mouse and joystick input into what the player wants the ship to do.

/**
 * @typedef {import('../types.js').Action} Action
 * @typedef {import('../types.js').InputState} InputState
 * @typedef {import('../types.js').Controls} Controls
 * @typedef {import('../types.js').Stick} Stick
 */

const MOUSE_AIM_MS = 2500;

/**
 * Each action and the key values and codes that trigger it. Arrow keys both move and aim.
 * @type {[Action, string[], string[]][]}
 */
const BINDINGS = [
    ['up', ['w', 'z'], ['KeyW', 'KeyZ']],
    ['down', ['s'], ['KeyS']],
    ['left', ['a'], ['KeyA']],
    ['right', ['d'], ['KeyD']],
    ['aimUp', ['arrowup'], ['ArrowUp']],
    ['aimDown', ['arrowdown'], ['ArrowDown']],
    ['aimLeft', ['arrowleft'], ['ArrowLeft']],
    ['aimRight', ['arrowright'], ['ArrowRight']],
    ['boost', ['shift'], ['ShiftLeft', 'ShiftRight']],
    ['fire', [' ', 'enter', 'j', 'k'], ['Space', 'Enter', 'NumpadEnter', 'KeyJ', 'KeyK']],
    ['swap', ['q', 'x'], ['KeyQ', 'KeyX']],
    ['weapon1', ['1'], ['Digit1', 'Numpad1']],
    ['weapon2', ['2'], ['Digit2', 'Numpad2']],
    ['bomb', ['f', 'e', 'b'], ['KeyF', 'KeyE', 'KeyB']],
    ['radiators', ['r'], ['KeyR']],
    ['sensors', ['t'], ['KeyT']],
    ['hold', ['g'], ['KeyG']],
    ['ack', ['c'], ['KeyC']],
    ['pause', ['p', 'escape'], ['KeyP', 'Escape']],
    ['mute', ['m'], ['KeyM']],
];

/** Actions whose keys would otherwise scroll the page or trigger browser shortcuts. */
/** @type {Set<Action>} */
const BLOCK_DEFAULT = new Set(['up', 'down', 'left', 'right', 'aimUp', 'aimDown', 'aimLeft', 'aimRight', 'fire', 'pause', 'mute']);

/**
 * The action bound to a key, matching either the typed character or the physical key so other layouts work.
 * @param {string} key KeyboardEvent.key, such as "W" or "ArrowUp"
 * @param {string} code KeyboardEvent.code, such as "KeyW"
 * @returns {Action | null}
 */
export function actionForKey(key, code) {
    const lower = key.toLowerCase();
    const binding = BINDINGS.find(([, keys, codes]) => keys.includes(lower) || codes.includes(code));
    return binding ? binding[0] : null;
}

/** @param {Action} action */
export function blocksDefault(action) {
    return BLOCK_DEFAULT.has(action);
}

/** @returns {InputState} */
export function createInputState() {
    return {
        held: new Set(),
        pressed: new Set(),
        mouse: {x: 0, y: 0, down: false, movedAt: null},
        moveStick: {x: 0, y: 0, active: false},
        aimStick: {x: 0, y: 0, active: false},
    };
}

/**
 * Lets go of everything, for example when the window loses focus.
 * @param {InputState} input
 */
export function releaseAll(input) {
    input.held.clear();
    input.mouse.down = false;
    Object.assign(input.moveStick, {x: 0, y: 0, active: false});
    Object.assign(input.aimStick, {x: 0, y: 0, active: false});
}

/**
 * Where a joystick knob sits and what it reads when dragged (dx, dy) from its centre.
 * @param {number} dx
 * @param {number} dy
 * @param {number} radius how far the knob can travel
 * @param {number} deadZone drags shorter than this do not count
 * @returns {{knobX: number, knobY: number, stick: Stick}}
 */
export function readStick(dx, dy, radius, deadZone) {
    const dist = Math.hypot(dx, dy);
    const scale = dist > radius ? radius / dist : 1;
    const knobX = dx * scale;
    const knobY = dy * scale;
    return {knobX, knobY, stick: {x: knobX / radius, y: knobY / radius, active: dist > deadZone}};
}

/**
 * This frame's controls. The mouse only aims while it has moved in the last 2.5 seconds.
 * @param {InputState} input
 * @param {number} nowMs
 * @returns {Controls}
 */
export function readControls(input, nowMs) {
    const on = (/** @type {Action} */ a) => input.held.has(a) || input.pressed.has(a);
    const held = (/** @type {Action} */ a) => input.held.has(a);
    const up = held('up') || held('aimUp');
    const down = held('down') || held('aimDown');
    const left = held('left') || held('aimLeft');
    const right = held('right') || held('aimRight');
    const stick = input.moveStick.active ? input.moveStick : {x: 0, y: 0};
    const arrows = held('aimUp') || held('aimDown') || held('aimLeft') || held('aimRight');
    const mouseFresh = input.mouse.movedAt !== null && nowMs - input.mouse.movedAt < MOUSE_AIM_MS;

    return {
        move: {x: Number(right) - Number(left) + stick.x, y: Number(down) - Number(up) + stick.y},
        moveHeld: up || down || left || right || input.moveStick.active,
        aimStick: input.aimStick.active ? {x: input.aimStick.x, y: input.aimStick.y} : null,
        aimKeys: arrows
            ? {x: Number(held('aimRight')) - Number(held('aimLeft')), y: Number(held('aimDown')) - Number(held('aimUp'))}
            : null,
        aimPointer: mouseFresh ? {x: input.mouse.x, y: input.mouse.y} : null,
        fire: on('fire') || input.mouse.down,
        boost: held('boost'),
        swap: on('swap'),
        weapon1: on('weapon1'),
        weapon2: on('weapon2'),
        bomb: on('bomb'),
        radiators: input.pressed.has('radiators'),
        sensors: input.pressed.has('sensors'),
        hold: input.pressed.has('hold'),
        ack: input.pressed.has('ack'),
    };
}
