// Drawing stars, planets, wormholes and black holes, with surface detail seeded from each object's name.

import {blackbodyColor} from '../core/blackbody.js';
import {TRANSITION_FACTOR} from '../core/wormholes.js';

/**
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {() => number} Random
 */

const TAU = Math.PI * 2;
const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const HEAT_HAZE_ALPHA = 0.35;
const PULSAR_BEAM_LENGTH = 1400;
/** Matches the half-width of the beam that does damage in core/hazards.js. */
const PULSAR_BEAM_HALF_ANGLE = 0.12;
const RING_ASPECT = 0.38;
const EMBEDDING_RINGS = 6;
const GRANULES = 90;
const STREAMERS = 9;
const DISK_OPACITY = 0.75;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {number} light direction towards the light source, in radians
 */
export function drawBody(ctx, body, light) {
    ctx.save();
    if (body.type === 'star') {
        drawStar(ctx, body);
    } else {
        drawPlanet(ctx, body, light);
    }
    ctx.restore();
}

/**
 * A wormhole mouth: the faint rings of its embedding geometry, the other side's sky in the throat and a bright
 * Einstein ring at the throat's edge.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Wormhole} wh
 */
export function drawWormhole(ctx, wh) {
    const r0 = wh.throatRadius;
    const outer = r0 * TRANSITION_FACTOR;
    ctx.save();
    fillGlow(ctx, wh.x, wh.y, r0, outer, [
        [0, 'rgba(200, 225, 255, 0.18)'],
        [0.35, 'rgba(160, 200, 255, 0.05)'],
        [1, TRANSPARENT],
    ]);

    // Rings at equal proper distance l from the throat sit at r = sqrt(b0^2 + l^2), crowding towards the throat.
    const reach = Math.sqrt(outer * outer - r0 * r0);
    ctx.lineWidth = 1;
    for (let i = 1; i <= EMBEDDING_RINGS; i++) {
        const l = (i / EMBEDDING_RINGS) * reach;
        ctx.strokeStyle = `rgba(190, 220, 255, ${(0.2 * (1 - l / reach) + 0.03).toFixed(3)})`;
        circle(ctx, wh.x, wh.y, Math.hypot(r0, l));
        ctx.stroke();
    }

    drawThroat(ctx, wh);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = '#bfdbfe';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
    ctx.lineWidth = 4;
    circle(ctx, wh.x, wh.y, r0 + 1.5);
    ctx.stroke();
    ctx.shadowBlur = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    circle(ctx, wh.x, wh.y, r0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/**
 * The accretion disk shaded by its temperature profile with gas streaking along its orbits, the black shadow at its
 * apparent size, and the photon ring with its fainter inner subring.
 * @param {CanvasRenderingContext2D} ctx
 * @param {BlackHole} bh
 */
export function drawBlackHole(ctx, bh) {
    const {x, y} = bh;
    ctx.save();
    fillGlow(ctx, x, y, bh.isco, bh.diskOuter * 1.5, [
        [0, blackbodyColor(bh.diskPeak, 0.22)],
        [0.4, blackbodyColor(bh.diskPeak, 0.06)],
        [1, TRANSPARENT],
    ]);

    const disk = ctx.createRadialGradient(x, y, bh.isco, x, y, bh.diskOuter);
    for (const [at, color] of bh.diskProfile) {
        disk.addColorStop(at, color);
    }
    ctx.save();
    ctx.globalAlpha = DISK_OPACITY;
    ctx.fillStyle = disk;
    ctx.beginPath();
    ctx.arc(x, y, bh.diskOuter, 0, TAU);
    ctx.arc(x, y, bh.isco, 0, TAU, true);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8, 10, 28, 0.3)';
    const direction = Math.sign(bh.spin) || 1;
    for (let i = 0; i < bh.disk.length; i += 3) {
        const p = bh.disk[i];
        const arc = Math.min(1.6, 0.9 * (bh.isco / Math.max(p.radius, bh.rs)) ** 1.5);
        ctx.lineWidth = p.size * 2.2;
        ctx.beginPath();
        ctx.arc(x, y, p.radius + p.size * 3, p.angle + Math.PI - arc * direction, p.angle + Math.PI, direction < 0);
        ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of bh.disk) {
        // Keplerian shear: inner gas moves faster, so it smears into longer arcs.
        const arc = Math.min(1.2, 0.5 * (bh.isco / Math.max(p.radius, bh.rs)) ** 1.5);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.8;
        ctx.beginPath();
        ctx.arc(x, y, p.radius, p.angle - arc * direction, p.angle, direction < 0);
        ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#000000';
    circle(ctx, x, y, bh.shadowRadius);
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = blackbodyColor(bh.diskPeak);
    ctx.shadowBlur = 12;
    ctx.strokeStyle = blackbodyColor(bh.diskPeak, 0.95);
    ctx.lineWidth = 1.6;
    circle(ctx, x, y, bh.shadowRadius + 0.6);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = blackbodyColor(bh.diskPeak, 0.45);
    ctx.lineWidth = 0.6;
    circle(ctx, x, y, bh.shadowRadius * 0.975);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/**
 * A star: heat haze, corona and streamers, a limb-darkened photosphere with granulation and prominences. Compact
 * remnants are a hard point of light with diffraction spikes instead.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawStar(ctx, body) {
    const {x, y, radius: r} = body;
    const glow = (/** @type {number} */ alpha) => blackbodyColor(body.temperature, alpha);
    const compact = body.subtype === 'white_dwarf' || body.subtype === 'pulsar';
    const random = visualRandom(body.name);

    if (body.heatRadius > r * 3.5) {
        ctx.save();
        ctx.globalAlpha = HEAT_HAZE_ALPHA;
        fillGlow(ctx, x, y, r, body.heatRadius, [
            [0, body.coronaColor],
            [1, TRANSPARENT],
        ]);
        ctx.restore();
    }
    if (body.subtype === 'pulsar') {
        drawPulsarBeams(ctx, body);
        drawMagnetosphere(ctx, body);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    fillGlow(ctx, x, y, r * 0.8, r * (compact ? 6 : 3.4), [
        [0, glow(0.55)],
        [0.25, glow(0.16)],
        [1, TRANSPARENT],
    ]);
    if (!compact) {
        drawStreamers(ctx, body, random, glow);
    }
    ctx.restore();

    const pulse = 1 + Math.sin(body.pulse) * 0.015;
    const photosphere = ctx.createRadialGradient(x, y, 0, x, y, r * pulse);
    photosphere.addColorStop(0, '#ffffff');
    photosphere.addColorStop(0.5, glow(1));
    photosphere.addColorStop(0.88, blackbodyColor(body.temperature * 0.85));
    photosphere.addColorStop(1, blackbodyColor(body.temperature * 0.7));
    ctx.fillStyle = photosphere;
    circle(ctx, x, y, r * pulse);
    ctx.fill();

    if (compact) {
        drawSpikes(ctx, body, glow);
    } else {
        drawGranulation(ctx, body, random);
        drawProminences(ctx, body, random, glow);
    }
}

/**
 * Faint tapered rays of the outer corona, drifting slowly.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 * @param {(alpha: number) => string} glow
 */
function drawStreamers(ctx, body, random, glow) {
    const {x, y, radius: r} = body;
    for (let i = 0; i < STREAMERS; i++) {
        const angle = random() * TAU + body.pulse * 0.004 * (random() - 0.5);
        const length = r * (1.5 + random() * 1.4);
        const spread = 0.2 + random() * 0.22;
        const tipX = x + Math.cos(angle) * length;
        const tipY = y + Math.sin(angle) * length;
        const grad = ctx.createLinearGradient(x, y, tipX, tipY);
        grad.addColorStop(0, glow(0.14));
        grad.addColorStop(1, TRANSPARENT);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle - spread) * r, y + Math.sin(angle - spread) * r);
        ctx.quadraticCurveTo(x + Math.cos(angle) * r * 1.3, y + Math.sin(angle) * r * 1.3, tipX, tipY);
        ctx.quadraticCurveTo(
            x + Math.cos(angle) * r * 1.3,
            y + Math.sin(angle) * r * 1.3,
            x + Math.cos(angle + spread) * r,
            y + Math.sin(angle + spread) * r,
        );
        ctx.closePath();
        ctx.fill();
    }
}

/**
 * Convection cells and a few cooler spots on the photosphere, turning with the star.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawGranulation(ctx, body, random) {
    const {x, y, radius: r} = body;
    ctx.save();
    circle(ctx, x, y, r);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(body.pulse * 0.01);
    for (let i = 0; i < GRANULES; i++) {
        const dist = Math.sqrt(random()) * r * 0.95;
        const angle = random() * TAU;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(90, 40, 0, 0.04)';
        circle(ctx, Math.cos(angle) * dist, Math.sin(angle) * dist, r * (0.03 + random() * 0.04));
        ctx.fill();
    }
    for (let i = 0; i < 2; i++) {
        const dist = random() * r * 0.6;
        const angle = random() * TAU;
        const size = r * (0.025 + random() * 0.03);
        ctx.fillStyle = 'rgba(70, 25, 5, 0.25)';
        circle(ctx, Math.cos(angle) * dist, Math.sin(angle) * dist, size);
        ctx.fill();
        ctx.fillStyle = 'rgba(40, 10, 0, 0.35)';
        circle(ctx, Math.cos(angle) * dist, Math.sin(angle) * dist, size * 0.5);
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Loops of hot gas rising from the limb along magnetic field lines.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 * @param {(alpha: number) => string} glow
 */
function drawProminences(ctx, body, random, glow) {
    const {x, y, radius: r} = body;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = blackbodyColor(body.temperature * 0.6, 0.8);
    ctx.shadowBlur = 4;
    for (let i = 0; i < 3; i++) {
        const angle = random() * TAU + body.pulse * 0.01;
        const foot = 0.1 + random() * 0.1;
        const height = r * (1.25 + 0.12 * Math.sin(body.pulse * 0.7 + i * 2));
        ctx.strokeStyle = blackbodyColor(body.temperature * 0.6, 0.55);
        ctx.lineWidth = 1 + random() * 1.5;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle - foot) * r * 0.98, y + Math.sin(angle - foot) * r * 0.98);
        ctx.quadraticCurveTo(
            x + Math.cos(angle) * height,
            y + Math.sin(angle) * height,
            x + Math.cos(angle + foot) * r * 0.98,
            y + Math.sin(angle + foot) * r * 0.98,
        );
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * The four-pointed glare a bright point source leaves in a camera.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {(alpha: number) => string} glow
 */
function drawSpikes(ctx, body, glow) {
    const {x, y, radius: r} = body;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const endX = x + Math.cos(angle) * r * 7;
        const endY = y + Math.sin(angle) * r * 7;
        const grad = ctx.createLinearGradient(x, y, endX, endY);
        grad.addColorStop(0, glow(0.9));
        grad.addColorStop(1, TRANSPARENT);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Two opposite cones as wide as the beams that do damage: a soft outer glow around a bright core.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawPulsarBeams(ctx, body) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [halfAngle, inner, outer] of /** @type {const} */ ([
        [PULSAR_BEAM_HALF_ANGLE, 'rgba(34, 211, 238, 0.32)', 'rgba(14, 116, 144, 0)'],
        [PULSAR_BEAM_HALF_ANGLE * 0.25, 'rgba(236, 254, 255, 0.75)', 'rgba(103, 232, 249, 0)'],
    ])) {
        const grad = ctx.createRadialGradient(body.x, body.y, 0, body.x, body.y, PULSAR_BEAM_LENGTH);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.15, inner);
        grad.addColorStop(1, outer);
        ctx.fillStyle = grad;
        for (const angle of [body.beamAngle, body.beamAngle + Math.PI]) {
            ctx.beginPath();
            ctx.moveTo(body.x, body.y);
            ctx.arc(body.x, body.y, PULSAR_BEAM_LENGTH, angle - halfAngle, angle + halfAngle);
            ctx.closePath();
            ctx.fill();
        }
    }
    ctx.restore();
}

/**
 * Dipole field lines r = L sin^2(theta) around the beam axis.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
function drawMagnetosphere(ctx, body) {
    ctx.save();
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.16)';
    ctx.lineWidth = 1;
    for (const shell of [4, 7, 11]) {
        for (const side of [1, -1]) {
            ctx.beginPath();
            for (let step = 0; step <= 40; step++) {
                const theta = (step / 40) * Math.PI;
                const r = body.radius * shell * Math.sin(theta) ** 2;
                const angle = body.beamAngle + side * theta;
                const px = body.x + Math.cos(angle) * r;
                const py = body.y + Math.sin(angle) * r;
                if (step === 0) {
                    ctx.moveTo(px, py);
                } else {
                    ctx.lineTo(px, py);
                }
            }
            ctx.stroke();
        }
    }
    ctx.restore();
}

/**
 * A planet lit from the direction of its star, with a surface for its kind, an atmosphere and rings.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {number} light
 */
function drawPlanet(ctx, body, light) {
    const {x, y, radius: r} = body;
    const random = visualRandom(body.name);
    const hasRings = body.ringOuter > 0;
    if (hasRings) {
        drawRings(ctx, body, Math.PI, TAU);
    }

    ctx.save();
    circle(ctx, x, y, r);
    ctx.clip();
    ctx.fillStyle = body.color;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.save();
    ctx.translate(x, y);
    if (body.subtype === 'gas_giant') {
        drawGasGiant(ctx, body, random);
    } else if (body.subtype === 'terrestrial') {
        drawTerrestrial(ctx, body, random);
    } else if (body.subtype === 'ice') {
        drawIce(ctx, body, random);
    } else {
        drawLava(ctx, body, random);
    }
    ctx.restore();
    shadeSphere(ctx, x, y, r, light);
    ctx.restore();

    drawAtmosphere(ctx, body, light);
    if (hasRings) {
        drawRings(ctx, body, 0, Math.PI);
    }
}

/**
 * Oceans, continents, a polar cap in the middle (we look down the spin axis) and clouds that turn a little faster.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawTerrestrial(ctx, body, random) {
    const r = body.radius;
    const ocean = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    ocean.addColorStop(0, body.color);
    ocean.addColorStop(1, '#0c2d48');
    ctx.fillStyle = ocean;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    ctx.rotate(body.rotation);
    for (let i = 0; i < 4; i++) {
        const dist = r * (0.3 + random() * 0.5);
        const angle = random() * TAU;
        const size = r * (0.25 + random() * 0.25);
        const cx = Math.cos(angle) * dist;
        const cy = Math.sin(angle) * dist;
        ctx.fillStyle = 'rgba(125, 211, 252, 0.3)';
        blob(ctx, cx, cy, size * 1.25, random);
        ctx.fill();
        ctx.fillStyle = body.landColor ?? '#16a34a';
        blob(ctx, cx, cy, size, random);
        ctx.fill();
        ctx.fillStyle = 'rgba(20, 83, 45, 0.55)';
        blob(ctx, cx, cy, size * 0.55, random);
        ctx.fill();
        ctx.fillStyle = 'rgba(180, 140, 70, 0.45)';
        blob(ctx, cx + size * 0.3, cy - size * 0.2, size * 0.3, random);
        ctx.fill();
    }
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    blob(ctx, 0, 0, r * 0.2, random);
    ctx.fill();

    ctx.rotate(body.rotation * 0.6);
    ctx.fillStyle = body.cloudColor ?? 'rgba(255, 255, 255, 0.5)';
    for (let i = 0; i < 6; i++) {
        const dist = r * (0.35 + random() * 0.55);
        const start = random() * TAU;
        for (let puff = 0; puff < 4; puff++) {
            const angle = start + puff * 0.22;
            ctx.globalAlpha = 0.55 - puff * 0.1;
            blob(ctx, Math.cos(angle) * dist, Math.sin(angle) * dist, r * (0.12 - puff * 0.018), random);
            ctx.fill();
        }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = body.cloudColor ?? 'rgba(255, 255, 255, 0.5)';
    ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.04;
    ctx.beginPath();
    const eye = {x: r * 0.45, y: -r * 0.2};
    for (let t = 0; t < 14; t++) {
        const a = t * 0.55;
        ctx.lineTo(eye.x + Math.cos(a) * t * r * 0.012, eye.y + Math.sin(a) * t * r * 0.012);
    }
    ctx.stroke();
}

/**
 * Banded clouds along the ring plane that drift at different speeds, with a long-lived storm.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawGasGiant(ctx, body, random) {
    const r = body.radius;
    ctx.rotate(body.tilt);
    const bands = 11;
    const height = (r * 2) / bands;
    for (let i = 0; i < bands; i++) {
        const top = -r + i * height;
        const speed = 2 + (i % 3) * 1.5;
        ctx.fillStyle = i % 2 === 0 ? (body.bandColor ?? '#b45309') : 'rgba(255, 237, 213, 0.28)';
        ctx.globalAlpha = 0.55 + random() * 0.45;
        ctx.beginPath();
        for (let step = 0; step <= 12; step++) {
            const px = -r + (step / 12) * r * 2;
            ctx.lineTo(px, top + Math.sin(px * 0.09 + body.rotation * speed + i) * height * 0.2);
        }
        for (let step = 12; step >= 0; step--) {
            const px = -r + (step / 12) * r * 2;
            ctx.lineTo(px, top + height + Math.sin(px * 0.11 + body.rotation * speed * 1.3 + i * 2) * height * 0.2);
        }
        ctx.closePath();
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    const span = r * 2.6;
    const stormX = ((((random() * span + body.rotation * r * 6) % span) + span) % span) - span / 2;
    const stormY = r * 0.32;
    ctx.fillStyle = 'rgba(185, 28, 28, 0.7)';
    ctx.beginPath();
    ctx.ellipse(stormX, stormY, r * 0.2, r * 0.1, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(254, 202, 202, 0.35)';
    ctx.beginPath();
    ctx.ellipse(stormX, stormY, r * 0.11, r * 0.05, 0, 0, TAU);
    ctx.fill();
}

/**
 * A frozen crust with frost fields and long dark fractures.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawIce(ctx, body, random) {
    const r = body.radius;
    ctx.rotate(body.rotation);
    for (let i = 0; i < 6; i++) {
        ctx.fillStyle = 'rgba(240, 249, 255, 0.35)';
        blob(ctx, (random() - 0.5) * r * 1.6, (random() - 0.5) * r * 1.6, r * (0.15 + random() * 0.3), random);
        ctx.fill();
    }
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.6)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
        let px = (random() - 0.5) * r * 1.8;
        let py = (random() - 0.5) * r * 1.8;
        let heading = random() * TAU;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let step = 0; step < 6; step++) {
            heading += (random() - 0.5) * 0.9;
            px += Math.cos(heading) * r * 0.18;
            py += Math.sin(heading) * r * 0.18;
            ctx.lineTo(px, py);
        }
        ctx.stroke();
    }
}

/**
 * Dark basalt crust split by glowing fissures and lava lakes.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawLava(ctx, body, random) {
    const r = body.radius;
    ctx.rotate(body.rotation);
    ctx.fillStyle = 'rgba(28, 25, 23, 0.82)';
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
        const px = (random() - 0.5) * r * 1.4;
        const py = (random() - 0.5) * r * 1.4;
        const size = r * (0.12 + random() * 0.15);
        const pool = ctx.createRadialGradient(px, py, 0, px, py, size);
        pool.addColorStop(0, 'rgba(254, 215, 170, 0.9)');
        pool.addColorStop(0.5, 'rgba(249, 115, 22, 0.6)');
        pool.addColorStop(1, 'rgba(194, 65, 12, 0)');
        ctx.fillStyle = pool;
        circle(ctx, px, py, size);
        ctx.fill();
    }
    ctx.lineCap = 'round';
    ctx.shadowColor = '#fb923c';
    ctx.shadowBlur = 6;
    for (let i = 0; i < 9; i++) {
        let px = (random() - 0.5) * r * 1.8;
        let py = (random() - 0.5) * r * 1.8;
        let heading = random() * TAU;
        const points = [{x: px, y: py}];
        for (let step = 0; step < 5; step++) {
            heading += (random() - 0.5) * 1.2;
            px += Math.cos(heading) * r * 0.2;
            py += Math.sin(heading) * r * 0.2;
            points.push({x: px, y: py});
        }
        for (const [color, width] of /** @type {const} */ ([
            ['rgba(249, 115, 22, 0.85)', 2.2],
            ['rgba(254, 240, 138, 0.9)', 0.8],
        ])) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            for (const point of points) {
                ctx.lineTo(point.x, point.y);
            }
            ctx.stroke();
        }
    }
    ctx.restore();
}

/**
 * Day and night sides split by a soft terminator facing the light, a highlight and darkening towards the limb.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} light
 */
function shadeSphere(ctx, x, y, r, light) {
    const lx = Math.cos(light);
    const ly = Math.sin(light);
    const night = ctx.createLinearGradient(x + lx * r, y + ly * r, x - lx * r, y - ly * r);
    night.addColorStop(0, TRANSPARENT);
    night.addColorStop(0.4, 'rgba(2, 4, 12, 0.05)');
    night.addColorStop(0.56, 'rgba(2, 4, 12, 0.8)');
    night.addColorStop(1, 'rgba(2, 4, 12, 0.96)');
    ctx.fillStyle = night;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const sheen = ctx.createRadialGradient(x + lx * r * 0.4, y + ly * r * 0.4, 0, x, y, r * 1.05);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.85, 'rgba(0, 0, 0, 0.12)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * A thin haze around the planet, brightest as a crescent on the day side.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {number} light
 */
function drawAtmosphere(ctx, body, light) {
    if (!body.atmosphereColor) {
        return;
    }
    const {x, y, radius: r} = body;
    const haze = ctx.createRadialGradient(x, y, r * 0.95, x, y, r * 1.14);
    haze.addColorStop(0, body.atmosphereColor);
    haze.addColorStop(1, TRANSPARENT);
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.14, 0, TAU);
    ctx.arc(x, y, r * 0.95, 0, TAU, true);
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = body.atmosphereColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(x, y, r + 1, light - 1.3, light + 1.3);
    ctx.stroke();
    ctx.restore();
}

/**
 * Half of a tilted ring system, seen in perspective: the back half goes before the planet and the front half after.
 * Several ringlets with a gap between them, like Saturn's Cassini division.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {number} from
 * @param {number} to
 */
function drawRings(ctx, body, from, to) {
    const width = body.ringOuter - body.ringInner;
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.tilt);
    ctx.scale(1, RING_ASPECT);
    ctx.strokeStyle = body.ringColor ?? TRANSPARENT;
    for (const [inner, outer, alpha] of /** @type {const} */ ([
        [0, 0.16, 0.35],
        [0.18, 0.55, 0.85],
        [0.62, 0.92, 0.7],
        [0.94, 1, 0.35],
    ])) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = (outer - inner) * width;
        ctx.beginPath();
        ctx.arc(0, 0, body.ringInner + ((inner + outer) / 2) * width, from, to);
        ctx.stroke();
    }
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, body.ringInner + width * 0.4, from, to);
    ctx.stroke();
    ctx.restore();
}

/**
 * The distant sky seen through a wormhole's throat, with a tinted glow from the other side.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Wormhole} wh
 */
function drawThroat(ctx, wh) {
    const r0 = wh.throatRadius;
    ctx.save();
    circle(ctx, wh.x, wh.y, r0);
    ctx.clip();
    const sky = ctx.createRadialGradient(wh.x, wh.y, 0, wh.x, wh.y, r0);
    sky.addColorStop(0, '#0b1026');
    sky.addColorStop(0.6, '#0a1631');
    sky.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = sky;
    ctx.fillRect(wh.x - r0, wh.y - r0, r0 * 2, r0 * 2);

    const nebula = ctx.createRadialGradient(wh.x - r0 * 0.3, wh.y + r0 * 0.2, 0, wh.x, wh.y, r0);
    nebula.addColorStop(0, 'rgba(129, 140, 248, 0.28)');
    nebula.addColorStop(0.5, 'rgba(56, 189, 248, 0.1)');
    nebula.addColorStop(1, TRANSPARENT);
    ctx.fillStyle = nebula;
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
 * An irregular rounded blob around (cx, cy).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} size
 * @param {Random} random
 */
function blob(ctx, cx, cy, size, random) {
    const points = [];
    for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * TAU;
        const reach = size * (0.65 + random() * 0.5);
        points.push({x: cx + Math.cos(angle) * reach, y: cy + Math.sin(angle) * reach});
    }
    ctx.beginPath();
    const last = points[points.length - 1];
    ctx.moveTo((last.x + points[0].x) / 2, (last.y + points[0].y) / 2);
    for (let i = 0; i < points.length; i++) {
        const next = points[(i + 1) % points.length];
        ctx.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + next.x) / 2, (points[i].y + next.y) / 2);
    }
    ctx.closePath();
}

/**
 * A repeatable stream of numbers in [0, 1) for an object's name, so its surface looks the same every frame.
 * @param {string} name
 * @returns {Random}
 */
function visualRandom(name) {
    let a = 2166136261;
    for (let i = 0; i < name.length; i++) {
        a = Math.imul(a ^ name.charCodeAt(i), 16777619);
    }
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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
