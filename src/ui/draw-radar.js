// Drawing the circular radar in the corner.

import {RADAR_RANGE} from '../core/radar.js';

/**
 * @typedef {import('../types.js').Blip} Blip
 */

const TAU = Math.PI * 2;
const RANGE_RINGS = [800, 1600, 2400];

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{width: number, height: number}} size
 * @param {Blip[]} blips
 * @param {{alive: boolean, aimAngle: number, sweep: number, timeMs: number}} state
 */
export function drawRadar(ctx, size, blips, state) {
    ctx.clearRect(0, 0, size.width, size.height);
    const cx = size.width / 2;
    const cy = size.height / 2;
    const radius = Math.min(cx, cy) - 6;
    const scale = radius / RADAR_RANGE;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 20, 0.82)';
    dot(ctx, cx, cy, radius);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
    ctx.lineWidth = 1;
    for (const r of RANGE_RINGS) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * scale, 0, TAU);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    const blackHolePulse = (Math.sin(state.timeMs * 0.009) + 1) * 0.5;
    const enemyPulse = (Math.sin(state.timeMs * 0.008) + 1) * 0.5;
    for (const blip of blips) {
        drawBlip(ctx, blip, cx + blip.dx * scale, cy + blip.dy * scale, blackHolePulse, enemyPulse);
    }

    if (state.alive) {
        ctx.fillStyle = '#00ffff';
        dot(ctx, cx, cy, 3);
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(state.aimAngle) * 12, cy + Math.sin(state.aimAngle) * 12);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(state.sweep) * radius, cy + Math.sin(state.sweep) * radius);
    ctx.stroke();
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Blip} blip
 * @param {number} x
 * @param {number} y
 * @param {number} blackHolePulse
 * @param {number} enemyPulse
 */
function drawBlip(ctx, blip, x, y, blackHolePulse, enemyPulse) {
    switch (blip.kind) {
        case 'blackHole':
            ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
            dot(ctx, x, y, 7 + blackHolePulse * 3);
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, 4.5, 0, TAU);
            ctx.stroke();
            ctx.fillStyle = '#000000';
            dot(ctx, x, y, 2.5);
            return;
        case 'star':
            ctx.fillStyle = blip.color;
            dot(ctx, x, y, 4);
            return;
        case 'planet':
            ctx.fillStyle = blip.color;
            dot(ctx, x, y, 3);
            return;
        case 'wormhole':
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, 3.5, 0, TAU);
            ctx.stroke();
            ctx.fillStyle = '#38bdf8';
            dot(ctx, x, y, 1.5);
            return;
        case 'asteroid':
            ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
            ctx.fillRect(x - 1, y - 1, 2, 2);
            return;
        case 'crate':
            ctx.fillStyle = '#f1c40f';
            ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
            return;
        case 'enemy':
            ctx.fillStyle = `rgba(239, 68, 68, ${0.7 + enemyPulse * 0.3})`;
            dot(ctx, x, y, 2.5);
            return;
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
