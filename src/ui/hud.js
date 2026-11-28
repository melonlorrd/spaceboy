// Writing the HUD bar and showing or hiding the overlays.

/** @typedef {import('../types.js').HudView} HudView */

/** HUD element ids and the HudView field each one shows. */
/** @type {[string, Exclude<keyof HudView, 'status'>][]} */
const FIELDS = [
    ['health-val', 'health'],
    ['fuel-val', 'fuel'],
    ['speed-val', 'speed'],
    ['weapon-name', 'weapons'],
    ['bomb-count', 'bombs'],
    ['score', 'score'],
    ['high-score', 'highScore'],
];

/**
 * @param {Document} doc
 * @param {HudView} view
 */
export function renderHud(doc, view) {
    for (const [id, field] of FIELDS) {
        setText(doc, id, view[field]);
    }
    const status = element(doc, 'status-effect');
    status.style.display = view.status === null ? 'none' : 'block';
    if (view.status !== null) {
        status.textContent = view.status;
    }
}

/**
 * @param {Document} doc
 * @param {'loader-screen' | 'pause-overlay' | 'restart-btn'} id
 * @param {boolean} visible
 */
export function setOverlay(doc, id, visible) {
    const display = id === 'pause-overlay' ? 'flex' : 'block';
    element(doc, id).style.display = visible ? display : 'none';
}

/**
 * @param {Document} doc
 * @param {'loader-screen' | 'pause-overlay' | 'restart-btn'} id
 */
export function isOverlayVisible(doc, id) {
    return element(doc, id).style.display !== 'none';
}

/**
 * @param {Document} doc
 * @param {boolean} enabled
 */
export function renderSoundButton(doc, enabled) {
    setText(doc, 'sound-toggle', enabled ? 'AUDIO: ON' : 'AUDIO: MUTED');
}

/**
 * @param {Document} doc
 * @param {string} id
 * @param {string} text
 */
function setText(doc, id, text) {
    const el = element(doc, id);
    if (el.textContent !== text) {
        el.textContent = text;
    }
}

/**
 * @param {Document} doc
 * @param {string} id
 */
function element(doc, id) {
    const el = doc.getElementById(id);
    if (!el) {
        throw new Error(`missing element "#${id}"`);
    }
    return el;
}
