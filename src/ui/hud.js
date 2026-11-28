// Writing the HUD bar, gauges, nav panel and warnings, and showing or hiding the overlays.

/** @typedef {import('../types.js').HudView} HudView */

/** HUD element ids and the HudView field each one shows. */
/** @type {[string, Exclude<keyof HudView, 'status' | 'warnings' | 'healthFraction' | 'fuelFraction'>][]} */
const FIELDS = [
    ['health-val', 'health'],
    ['fuel-val', 'fuel'],
    ['speed-val', 'speed'],
    ['weapon-name', 'weapons'],
    ['bomb-count', 'bombs'],
    ['score', 'score'],
    ['high-score', 'highScore'],
    ['nav-location', 'location'],
    ['nav-kind', 'kind'],
    ['nav-sector', 'sector'],
    ['nav-range', 'range'],
    ['nav-twr', 'twr'],
    ['nav-hull', 'hull'],
    ['nav-orbit', 'orbit'],
    ['nav-ship-clock', 'shipClock'],
    ['nav-universe-clock', 'universeClock'],
    ['nav-clock-rate', 'clockRate'],
];
const LOW_GAUGE = 0.3;

/**
 * @param {Document} doc
 * @param {HudView} view
 */
export function renderHud(doc, view) {
    for (const [id, field] of FIELDS) {
        setText(doc, id, view[field]);
    }
    setGauge(doc, 'health-bar', view.healthFraction);
    setGauge(doc, 'fuel-bar', view.fuelFraction);
    renderWarnings(doc, view.warnings);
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

/**
 * @param {Document} doc
 * @param {string} id
 * @param {number} fraction
 */
function setGauge(doc, id, fraction) {
    const el = element(doc, id);
    const width = `${(fraction * 100).toFixed(1)}%`;
    if (el.style.width !== width) {
        el.style.width = width;
    }
    el.classList.toggle('low', fraction < LOW_GAUGE);
}

/**
 * @param {Document} doc
 * @param {string[]} warnings
 */
function renderWarnings(doc, warnings) {
    const box = element(doc, 'warnings');
    const text = warnings.join('\n');
    if (box.dataset.text === text) {
        return;
    }
    box.dataset.text = text;
    box.replaceChildren(
        ...warnings.map((warning) => {
            const line = doc.createElement('div');
            line.className = 'warning';
            line.textContent = warning;
            return line;
        }),
    );
}
