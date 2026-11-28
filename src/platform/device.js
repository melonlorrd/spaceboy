// What kind of device the game runs on.

const WIDE_SCREEN = 1024;

/** @param {Window} win */
export function hasTouchScreen(win) {
    return 'ontouchstart' in win || win.navigator.maxTouchPoints > 0 || win.matchMedia('(pointer: coarse)').matches;
}

/** @param {Window} win */
export function isWideScreen(win) {
    return win.innerWidth > WIDE_SCREEN;
}
