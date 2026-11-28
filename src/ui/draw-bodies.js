// Drawing stars, planets, wormholes and black holes.

/**
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Inflow} Inflow
 */

const TAU = Math.PI * 2;
const PULSAR_BEAM_LENGTH = 1400;
const PULSAR_BEAM_WIDTH = 50;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
export function drawBody(ctx, body) {
    ctx.save();
    if (body.type === 'star') {
        drawStar(ctx, body);
    } else {
        drawPlanet(ctx, body);
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Wormhole} wh
 */
export function drawWormhole(ctx, wh) {
    const r0 = wh.throatRadius;
    ctx.save();

    fillGlow(ctx, wh.x, wh.y, r0, wh.lensRadius, [
        [0, 'rgba(235, 245, 255, 0.22)'],
        [0.2, 'rgba(190, 225, 255, 0.08)'],
        [1, 'rgba(0, 0, 0, 0)'],
    ]);
    ctx.strokeStyle = 'rgba(230, 245, 255, 0.3)';
    ctx.lineWidth = 1;
    circle(ctx, wh.x, wh.y, r0 * 1.1);
    ctx.stroke();

    drawThroat(ctx, wh);
    drawInflow(ctx, wh.x, wh.y, wh.inflow, (p) => r0 + p.distRatio * (wh.lensRadius - r0), 0.7, 0);

    ctx.save();
    ctx.strokeStyle = 'rgba(215, 238, 255, 0.45)';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    circle(ctx, wh.x, wh.y, r0);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 4;
    circle(ctx, wh.x, wh.y, r0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {BlackHole} bh
 */
export function drawBlackHole(ctx, bh) {
    const rs = bh.shadowRadius;
    ctx.save();

    fillGlow(ctx, bh.x, bh.y, rs, Math.min(680, bh.gravityRadius), [
        [0, 'rgba(168, 85, 247, 0.45)'],
        [0.2, 'rgba(56, 189, 248, 0.28)'],
        [0.5, 'rgba(147, 51, 234, 0.12)'],
        [0.8, 'rgba(30, 58, 138, 0.04)'],
        [1, 'rgba(0, 0, 0, 0)'],
    ]);
    fillGlow(ctx, bh.x, bh.y, rs * 0.95, rs * 3.2, [
        [0, 'rgba(255, 255, 255, 0.95)'],
        [0.18, 'rgba(56, 189, 248, 0.85)'],
        [0.45, 'rgba(168, 85, 247, 0.55)'],
        [0.75, 'rgba(59, 130, 246, 0.22)'],
        [1, 'rgba(0, 0, 0, 0)'],
    ]);
    drawInflow(ctx, bh.x, bh.y, bh.inflow, (p) => rs + p.distRatio * rs * 4.2, 0.95, 6);

    ctx.save();
    for (const [stroke, width, shadow, blur] of /** @type {const} */ ([
        ['rgba(56, 189, 248, 0.75)', 6, '#38bdf8', 28],
        ['rgba(192, 132, 252, 0.85)', 3.5, '#c084fc', 14],
        ['#ffffff', 2, '#ffffff', 6],
    ])) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.shadowColor = shadow;
        ctx.shadowBlur = blur;
        circle(ctx, bh.x, bh.y, rs * 1.08);
        ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    fillGlow(ctx, bh.x, bh.y, rs * 0.7, rs * 1.05, [
        [0, '#000000'],
        [0.9, '#000000'],
        [1, 'rgba(0, 0, 0, 0)'],
    ]);
    ctx.fillStyle = '#000000';
    circle(ctx, bh.x, bh.y, rs);
    ctx.fill();
    ctx.restore();

    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawStar(ctx, body) {
    const r = body.radius;
    const pulse = 1 + Math.sin(body.pulse) * 0.03;
    fillGlow(ctx, body.x, body.y, r * 0.6, r * 3.5, [
        [0, body.color],
        [0.35, body.coronaColor],
        [1, 'rgba(0, 0, 0, 0)'],
    ]);

    if (body.subtype !== 'pulsar' && body.subtype !== 'white_dwarf') {
        ctx.strokeStyle = body.color;
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
            const angle = body.pulse * 0.4 + (i / 4) * TAU;
            const height = r * (1.15 + Math.sin(body.pulse * 1.5 + i) * 0.15);
            ctx.beginPath();
            ctx.arc(body.x, body.y, height, angle - 0.25, angle + 0.25);
            ctx.stroke();
        }
    }
    if (body.subtype === 'pulsar') {
        drawPulsarBeams(ctx, body);
    }

    fillGlow(ctx, body.x, body.y, 0, r * pulse, [
        [0, body.coreColor],
        [0.7, body.color],
        [1, body.coronaColor],
    ]);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawPulsarBeams(ctx, body) {
    for (const angle of [body.beamAngle, body.beamAngle + Math.PI]) {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const endX = body.x + cos * PULSAR_BEAM_LENGTH;
        const endY = body.y + sin * PULSAR_BEAM_LENGTH;
        const perpX = -sin * PULSAR_BEAM_WIDTH;
        const perpY = cos * PULSAR_BEAM_WIDTH;
        const grad = ctx.createLinearGradient(body.x, body.y, endX, endY);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        grad.addColorStop(0.2, 'rgba(6, 182, 212, 0.55)');
        grad.addColorStop(0.8, 'rgba(56, 189, 248, 0.15)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(body.x, body.y);
        ctx.lineTo(endX + perpX, endY + perpY);
        ctx.lineTo(endX - perpX, endY - perpY);
        ctx.closePath();
        ctx.fill();
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawPlanet(ctx, body) {
    const r = body.radius;
    const hasRings = body.ringOuter > 0;
    if (hasRings) {
        drawRingHalf(ctx, body, Math.PI, TAU, 'rgba(255, 255, 255, 0.2)');
    }

    ctx.save();
    circle(ctx, body.x, body.y, r);
    ctx.clip();
    ctx.fillStyle = body.color;
    ctx.fillRect(body.x - r, body.y - r, r * 2, r * 2);
    drawSurface(ctx, body);
    const shade = ctx.createRadialGradient(body.x - r * 0.4, body.y - r * 0.4, r * 0.1, body.x, body.y, r * 1.05);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
    shade.addColorStop(0.7, 'rgba(0, 0, 0, 0.25)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
    ctx.fillStyle = shade;
    ctx.fillRect(body.x - r, body.y - r, r * 2, r * 2);
    ctx.restore();

    if (hasRings) {
        drawRingHalf(ctx, body, 0, Math.PI, 'rgba(255, 255, 255, 0.25)');
    }
    if (body.atmosphereColor) {
        ctx.strokeStyle = body.atmosphereColor;
        ctx.lineWidth = 3.5;
        circle(ctx, body.x, body.y, r + 1.5);
        ctx.stroke();
    }
}

/**
 * Gas giant bands, or land and clouds on an earth-like world.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawSurface(ctx, body) {
    const r = body.radius;
    if (body.subtype === 'gas_giant' && body.bandColor) {
        ctx.fillStyle = body.bandColor;
        for (let b = -4; b <= 4; b += 2) {
            ctx.fillRect(body.x - r, body.y + b * (r * 0.2), r * 2, r * 0.12);
        }
    } else if (body.subtype === 'terrestrial' && body.landColor && body.cloudColor) {
        ctx.fillStyle = body.landColor;
        ctx.beginPath();
        ctx.arc(body.x - r * 0.2, body.y - r * 0.1, r * 0.55, 0, TAU);
        ctx.arc(body.x + r * 0.35, body.y + r * 0.3, r * 0.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = body.cloudColor;
        ctx.beginPath();
        ctx.arc(body.x - r * 0.4, body.y + r * 0.2, r * 0.3, 0, TAU);
        ctx.arc(body.x + r * 0.1, body.y - r * 0.4, r * 0.45, 0, TAU);
        ctx.fill();
    }
}

/**
 * Half of a tilted ring: the back half is drawn before the planet and the front half after it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {number} from
 * @param {number} to
 * @param {string} shine
 */
function drawRingHalf(ctx, body, from, to, shine) {
    const ringColor = body.ringColor ?? 'rgba(0, 0, 0, 0)';
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.tilt);
    const grad = ctx.createRadialGradient(0, 0, body.ringInner, 0, 0, body.ringOuter);
    grad.addColorStop(0, ringColor);
    grad.addColorStop(0.5, shine);
    grad.addColorStop(1, ringColor);
    ctx.strokeStyle = grad;
    ctx.lineWidth = body.ringOuter - body.ringInner;
    const mid = (body.ringInner + body.ringOuter) / 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, mid, mid * 0.35, 0, from, to);
    ctx.stroke();
    ctx.restore();
}

/**
 * The distant starfield seen through a wormhole's throat.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Wormhole} wh
 */
function drawThroat(ctx, wh) {
    const r0 = wh.throatRadius;
    ctx.save();
    circle(ctx, wh.x, wh.y, r0);
    ctx.clip();
    const grad = ctx.createRadialGradient(wh.x, wh.y, 0, wh.x, wh.y, r0);
    grad.addColorStop(0, '#030408');
    grad.addColorStop(0.8, '#060a16');
    grad.addColorStop(1, '#0c182c');
    ctx.fillStyle = grad;
    ctx.fillRect(wh.x - r0, wh.y - r0, r0 * 2, r0 * 2);

    for (const s of wh.throatStars) {
        const r = r0 * Math.sin(s.radiusRatio * (Math.PI / 2)) * 0.93;
        const edge = r / r0;
        ctx.globalAlpha = s.brightness * (1 - edge * 0.35);
        ctx.fillStyle = s.color;
        circle(
            ctx,
            wh.x + Math.cos(s.angle + wh.rotation) * r,
            wh.y + Math.sin(s.angle + wh.rotation) * r,
            Math.max(0.6, s.size * (1 - edge * 0.3)),
        );
        ctx.fill();
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {Inflow[]} inflow
 * @param {(p: Inflow) => number} radiusOf
 * @param {number} maxAlpha
 * @param {number} blur
 */
function drawInflow(ctx, cx, cy, inflow, radiusOf, maxAlpha, blur) {
    ctx.save();
    for (const p of inflow) {
        const r = radiusOf(p);
        ctx.globalAlpha = Math.sin(p.distRatio * Math.PI) * maxAlpha;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = blur;
        ctx.fillStyle = p.color;
        circle(ctx, cx + Math.cos(p.angle) * r, cy + Math.sin(p.angle) * r, p.size);
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Fills a disc with a radial gradient from inner to outer radius.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} inner
 * @param {number} outer
 * @param {[number, string][]} stops
 */
function fillGlow(ctx, x, y, inner, outer, stops) {
    const grad = ctx.createRadialGradient(x, y, inner, x, y, outer);
    for (const [at, color] of stops) {
        grad.addColorStop(at, color);
    }
    ctx.fillStyle = grad;
    circle(ctx, x, y, outer);
    ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 */
function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
}
