// Drawing the sensor plot: contacts where their light or echo says they were, with velocity leaders, the ring out to
// which the player's own heat or radar gives them away, and noise from damaged sensors.

/**
 * @typedef {import('../types.js').Blip} Blip
 * @typedef {import('../types.js').SensorView} SensorView
 */

const TAU = Math.PI * 2;
/** Rings at a third, two thirds and the whole of the sensor range. */
const RANGE_FRACTIONS = [1 / 3, 2 / 3, 1];
const INK = 'rgba(207, 227, 216, 0.8)';
const GRID = 'rgba(207, 227, 216, 0.12)';
const HOSTILE = 'rgba(255, 120, 100, 0.95)';
/** A leader line shows where a contact will be this many frames on. */
const LEADER_FRAMES = 60;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{width: number, height: number}} size
 * @param {Blip[]} blips
 * @param {SensorView} sensors
 * @param {{alive: boolean, aimAngle: number, sweep: number, timeMs: number}} state
 */
export function drawRadar(ctx, size, blips, sensors, state) {
    ctx.clearRect(0, 0, size.width, size.height);
    const cx = size.width / 2;
    const cy = size.height / 2;
    const radius = Math.min(cx, cy) - 4;
    const scale = radius / sensors.range;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 7, 10, 0.86)';
    dot(ctx, cx, cy, radius);
    ctx.strokeStyle = 'rgba(207, 227, 216, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.clip();

    ctx.strokeStyle = GRID;
    for (const fraction of RANGE_FRACTIONS) {
        ctx.beginPath();
        ctx.arc(cx, cy, fraction * radius, 0, TAU);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    ctx.strokeStyle = sensors.active ? 'rgba(245, 190, 90, 0.5)' : 'rgba(207, 227, 216, 0.35)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(radius, sensors.signature * scale), 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const blip of blips) {
        drawBlip(ctx, blip, cx + blip.dx * scale, cy + blip.dy * scale, scale);
    }
    if (sensors.noise > 0) {
        drawNoise(ctx, cx, cy, radius, sensors.noise, state.timeMs);
    }

    if (state.alive) {
        ctx.fillStyle = INK;
        dot(ctx, cx, cy, 2);
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(state.aimAngle) * 10, cy + Math.sin(state.aimAngle) * 10);
        ctx.stroke();
    }

    if (sensors.active) {
        ctx.strokeStyle = 'rgba(207, 227, 216, 0.25)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(state.sweep) * radius, cy + Math.sin(state.sweep) * radius);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Blip} blip
 * @param {number} x
 * @param {number} y
 * @param {number} scale
 */
function drawBlip(ctx, blip, x, y, scale) {
    switch (blip.kind) {
        case 'blackHole':
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, TAU);
            ctx.stroke();
            ctx.fillStyle = '#000000';
            dot(ctx, x, y, 2.5);
            return;
        case 'star':
            ctx.fillStyle = blip.color;
            dot(ctx, x, y, 3.5);
            return;
        case 'planet':
            ctx.strokeStyle = blip.color;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, 2.5, 0, TAU);
            ctx.stroke();
            return;
        case 'wormhole':
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, TAU);
            ctx.moveTo(x + 1.2, y);
            ctx.arc(x, y, 1.2, 0, TAU);
            ctx.stroke();
            return;
        case 'asteroid':
            ctx.fillStyle = 'rgba(207, 227, 216, 0.35)';
            ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
            return;
        case 'crate':
            ctx.strokeStyle = 'rgba(232, 217, 168, 0.8)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 1.5, y - 1.5, 3, 3);
            return;
        case 'enemy':
            ctx.strokeStyle = HOSTILE;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + blip.vx * LEADER_FRAMES * scale, y + blip.vy * LEADER_FRAMES * scale);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x, y - 3);
            ctx.lineTo(x + 3, y);
            ctx.lineTo(x, y + 3);
            ctx.lineTo(x - 3, y);
            ctx.closePath();
            ctx.stroke();
            return;
    }
}

/**
 * Speckle across the plot from a failing sensor set, changing a few times a second.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number} noise
 * @param {number} timeMs
 */
function drawNoise(ctx, cx, cy, radius, noise, timeMs) {
    let h = Math.floor(timeMs / 120) * 2654435761;
    const next = () => {
        h = Math.imul(h ^ (h >>> 15), 2246822519);
        h ^= h >>> 13;
        return (h >>> 0) / 4294967296;
    };
    ctx.fillStyle = 'rgba(207, 227, 216, 0.3)';
    const count = Math.round(noise * 60);
    for (let i = 0; i < count; i++) {
        ctx.fillRect(cx + (next() * 2 - 1) * radius, cy + (next() * 2 - 1) * radius, 1, 1);
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 */
function dot(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
}
