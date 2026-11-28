// The heads-up symbols drawn in the world around the player's ship: the hull ring with prograde and retrograde
// markers, the thrust vector and the directions of recent hits; the predicted shot path, the lead pip and the
// bracket around the locked target.

import {HIT_ARC_FRAMES} from '../core/ship.js';

/**
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Targeting} Targeting
 * @typedef {import('../types.js').HudView} HudView
 * @typedef {import('../types.js').Vec} Vec
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", monospace';
const INK = 'rgba(207, 227, 216, 0.75)';
const DIM = 'rgba(207, 227, 216, 0.3)';
const CAUTION = 'rgba(245, 190, 90, 0.8)';
const WARNING = 'rgba(255, 105, 90, 0.85)';
const RING = 36;
const MARKER = 46;
const HIT_ARC_HALF = 0.35;
/** @type {Record<Targeting['shotEnd'], string>} */
const SHOT_COLORS = {clear: DIM, impact: CAUTION, horizon: WARNING};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {Targeting} aim
 * @param {HudView['target']} target
 */
export function drawFireControl(ctx, ship, aim, target) {
    const c = {x: ship.x + ship.w / 2, y: ship.y + ship.h / 2};
    ctx.save();
    drawShotPath(ctx, aim);
    drawRing(ctx, c, ship, aim);
    if (aim.target) {
        drawBracket(ctx, aim.target, target);
    }
    if (aim.lead && aim.target) {
        drawLead(ctx, aim.lead, {x: aim.target.x + aim.target.w / 2, y: aim.target.y + aim.target.h / 2});
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Vec} c
 * @param {Ship} ship
 * @param {Targeting} aim
 */
function drawRing(ctx, c, ship, aim) {
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c.x, c.y, RING, 0, TAU);
    ctx.stroke();
    for (const arc of ship.hitArcs) {
        ctx.strokeStyle = `rgba(255, 105, 90, ${(Math.min(1, arc.life / HIT_ARC_FRAMES) * 0.9).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(c.x, c.y, RING, arc.angle - HIT_ARC_HALF, arc.angle + HIT_ARC_HALF);
        ctx.stroke();
    }
    if (aim.thrust !== null) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x + Math.cos(aim.thrust) * RING, c.y + Math.sin(aim.thrust) * RING);
        ctx.lineTo(c.x + Math.cos(aim.thrust) * (RING + 7), c.y + Math.sin(aim.thrust) * (RING + 7));
        ctx.stroke();
    }
    if (aim.prograde !== null) {
        prograde(ctx, c.x + Math.cos(aim.prograde) * MARKER, c.y + Math.sin(aim.prograde) * MARKER, aim.prograde);
        retrograde(ctx, c.x - Math.cos(aim.prograde) * MARKER, c.y - Math.sin(aim.prograde) * MARKER);
    }
}

/**
 * The prograde marker: a small circle with three ticks, the way spacecraft displays show the velocity vector.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} angle
 */
function prograde(ctx, x, y, angle) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, TAU);
    for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
        const a = angle + turn;
        ctx.moveTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5);
        ctx.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
    }
    ctx.stroke();
}

/**
 * The retrograde marker: a circle with a cross through it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 */
function retrograde(ctx, x, y) {
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, TAU);
    ctx.moveTo(x - 2.5, y - 2.5);
    ctx.lineTo(x + 2.5, y + 2.5);
    ctx.moveTo(x + 2.5, y - 2.5);
    ctx.lineTo(x - 2.5, y + 2.5);
    ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Targeting} aim
 */
function drawShotPath(ctx, aim) {
    const path = aim.shotPath;
    if (path.length < 2) {
        return;
    }
    ctx.strokeStyle = SHOT_COLORS[aim.shotEnd];
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 5]);
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (const point of path) {
        ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const end = path[path.length - 1];
    ctx.beginPath();
    ctx.moveTo(end.x - 3, end.y);
    ctx.lineTo(end.x + 3, end.y);
    ctx.moveTo(end.x, end.y - 3);
    ctx.lineTo(end.x, end.y + 3);
    ctx.stroke();
}

/**
 * Corner brackets around the locked target, with its range.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} target
 * @param {HudView['target']} label
 */
function drawBracket(ctx, target, label) {
    const x = target.x + target.w / 2;
    const y = target.y + target.h / 2;
    const h = 24;
    const l = 7;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]) {
        ctx.moveTo(x + sx * h, y + sy * (h - l));
        ctx.lineTo(x + sx * h, y + sy * h);
        ctx.lineTo(x + sx * (h - l), y + sy * h);
    }
    ctx.stroke();
    if (label) {
        ctx.fillStyle = INK;
        ctx.font = `9px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(`${label.name} ${label.range}`, x + h + 4, y - h + 8);
    }
}

/**
 * The lead pip: where to aim so the shot meets the target, tied to the target by a faint line.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Vec} lead
 * @param {Vec} target
 */
function drawLead(ctx, lead, target) {
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(target.x, target.y);
    ctx.lineTo(lead.x, lead.y);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(lead.x, lead.y, 6, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(lead.x, lead.y, 1.2, 0, TAU);
    ctx.fill();
}
