// Writing the ship panel, gauges, master alarm, target and nav panels, and showing or hiding the overlays.

/** @typedef {import('../types.js').HudView} HudView */

/** HUD element ids and the always-present HudView text each one shows. */
/** @type {[string, 'hull' | 'heat' | 'deltaV' | 'speed' | 'weapons' | 'torpedoes' | 'radiators' | 'sensors' | 'flight' | 'score' | 'highScore' | 'location' | 'kind' | 'sector' | 'range' | 'navSummary'][]} */
const FIELDS = [
    ['hull-val', 'hull'],
    ['heat-val', 'heat'],
    ['dv-val', 'deltaV'],
    ['speed-val', 'speed'],
    ['weapon-name', 'weapons'],
    ['torpedo-count', 'torpedoes'],
    ['radiator-state', 'radiators'],
    ['sensor-state', 'sensors'],
    ['flight-state', 'flight'],
    ['score', 'score'],
    ['high-score', 'highScore'],
    ['nav-location', 'location'],
    ['nav-kind', 'kind'],
    ['nav-sector', 'sector'],
    ['nav-range', 'range'],
    ['nav-summary', 'navSummary'],
];
/** Rows that only show while their readout matters. */
/** @type {[string, 'twr' | 'orbit' | 'oberth' | 'flyby' | 'status' | 'shipClock' | 'universeClock' | 'clockRate' | 'contract' | 'contractStatus'][]} */
const OPTIONAL = [
    ['nav-twr', 'twr'],
    ['nav-orbit', 'orbit'],
    ['nav-oberth', 'oberth'],
    ['nav-flyby', 'flyby'],
    ['status-effect', 'status'],
    ['nav-ship-clock', 'shipClock'],
    ['nav-universe-clock', 'universeClock'],
    ['nav-clock-rate', 'clockRate'],
    ['contract', 'contract'],
    ['contract-status', 'contractStatus'],
];

/**
 * @param {Document} doc
 * @param {HudView} view
 */
export function renderHud(doc, view) {
    for (const [id, field] of FIELDS) {
        setText(doc, id, view[field]);
    }
    for (const [id, field] of OPTIONAL) {
        const value = view[field];
        show(doc, id, value !== null);
        if (value !== null) {
            setText(doc, id, value);
        }
    }
    show(doc, 'nav-clocks', view.shipClock !== null);
    show(doc, 'contract-box', view.contract !== null);
    setGauge(doc, 'hull-bar', view.hullFraction, view.hullLevel);
    setGauge(doc, 'heat-bar', view.heatFraction, view.heatLevel);
    setGauge(doc, 'dv-bar', view.deltaVFraction, '');
    const marker = element(doc, 'heat-target');
    marker.style.left = `${(view.heatTarget * 100).toFixed(1)}%`;
    view.systems.forEach((cell, i) => {
        const el = element(doc, `sys-${i}`);
        setText(doc, `sys-${i}`, cell.name);
        el.className = cell.state === 'ok' ? 'sys' : `sys ${cell.state}`;
    });
    renderMaster(doc, view);
    renderTarget(doc, view.target);
    const hud = element(doc, 'hud');
    hud.classList.toggle('glitch', view.glitch > 0.05);
    hud.style.setProperty('--glitch', view.glitch.toFixed(2));
    hud.style.transform = view.jitter.x === 0 && view.jitter.y === 0 ? '' : `translate(${view.jitter.x}px, ${view.jitter.y}px)`;
}

/**
 * @param {Document} doc
 * @param {'loader-screen' | 'pause-overlay' | 'restart-btn'} id
 * @param {boolean} visible
 */
export function setOverlay(doc, id, visible) {
    const display = id === 'restart-btn' ? 'block' : 'flex';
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
 * @param {HudView} view
 */
function renderMaster(doc, view) {
    const box = element(doc, 'master');
    const alarm = view.alarm;
    box.style.display = alarm ? 'flex' : 'none';
    if (!alarm) {
        return;
    }
    box.className = `master ${alarm.level}${view.acknowledged ? ' quiet' : ''}`;
    setText(doc, 'master-level', alarm.level === 'warning' ? 'MASTER WARNING' : 'MASTER CAUTION');
    setText(doc, 'master-text', alarm.text);
    setText(doc, 'master-count', view.alarmCount ?? '');
}

/**
 * @param {Document} doc
 * @param {HudView['target']} target
 */
function renderTarget(doc, target) {
    show(doc, 'target-panel', target !== null);
    if (!target) {
        return;
    }
    setText(doc, 'target-name', target.name);
    setText(doc, 'target-range', target.range);
    setText(doc, 'target-closing', target.closing);
    setText(doc, 'target-closest', target.closest);
    setText(doc, 'target-signature', target.signature);
    setGauge(doc, 'target-bar', target.hull, target.hullLevel);
}

/**
 * @param {Document} doc
 * @param {string} id
 * @param {boolean} visible
 */
function show(doc, id, visible) {
    const el = element(doc, id);
    const display = visible ? '' : 'none';
    if (el.style.display !== display) {
        el.style.display = display;
    }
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
 * @param {import('../types.js').GaugeLevel} level
 */
function setGauge(doc, id, fraction, level) {
    const el = element(doc, id);
    const width = `${(fraction * 100).toFixed(1)}%`;
    if (el.style.width !== width) {
        el.style.width = width;
    }
    el.className = level ? `gauge-fill ${level}` : 'gauge-fill';
}
