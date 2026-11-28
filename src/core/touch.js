// Which on-screen touch controls to show.

/** @typedef {import('../types.js').TouchLayout} TouchLayout */

/**
 * On a wide screen without touch the sticks are off unless switched on; on touch devices
 * the toggle chooses between fixed sticks and floating sticks that appear under the thumbs.
 * @param {{hasTouch: boolean, wide: boolean, floating: boolean}} device
 * @returns {TouchLayout}
 */
export function touchLayout({hasTouch, wide, floating}) {
    if (!hasTouch && wide) {
        return floating ? {sticks: true, actions: true, label: 'TOUCH: ON'} : {sticks: false, actions: false, label: 'DESKTOP'};
    }
    return floating ? {sticks: false, actions: true, label: 'TOUCH: FLOAT'} : {sticks: true, actions: true, label: 'TOUCH: ON'};
}
