// Showing the on-screen joysticks and action buttons, and moving the stick knobs.

/** @typedef {import('../types.js').TouchLayout} TouchLayout */

/**
 * @param {Document} doc
 * @param {TouchLayout} layout
 */
export function renderTouchLayout(doc, layout) {
    for (const id of ['touch-joystick', 'touch-aim-joystick']) {
        byId(doc, id).style.display = layout.sticks ? 'block' : 'none';
    }
    byId(doc, 'mobile-actions').style.display = layout.actions ? 'flex' : 'none';
    byId(doc, 'touch-toggle').textContent = layout.label;
    // The thumbs own the bottom corners while touch controls show, so the stylesheet moves panels out of their way.
    doc.body.classList.toggle('touch', layout.sticks || layout.actions);
}

/**
 * Moves a stick's base so it sits under the thumb at (x, y).
 * @param {HTMLElement} base
 * @param {number} x
 * @param {number} y
 */
export function placeStick(base, x, y) {
    const rect = base.getBoundingClientRect();
    const w = rect.width || 90;
    const h = rect.height || 90;
    Object.assign(base.style, {
        left: `${x - w / 2}px`,
        top: `${y - h / 2}px`,
        bottom: 'auto',
        right: 'auto',
        opacity: '0.9',
        display: 'block',
    });
}

/**
 * Puts a released stick back in its corner, or hides it when sticks float.
 * @param {HTMLElement} base
 * @param {HTMLElement} knob
 * @param {boolean} floating
 */
export function resetStick(base, knob, floating) {
    moveKnob(knob, 0, 0);
    if (floating) {
        base.style.display = 'none';
    } else {
        Object.assign(base.style, {left: '', top: '', bottom: '', right: '', opacity: '1'});
    }
}

/**
 * @param {HTMLElement} knob
 * @param {number} dx
 * @param {number} dy
 */
export function moveKnob(knob, dx, dy) {
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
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
