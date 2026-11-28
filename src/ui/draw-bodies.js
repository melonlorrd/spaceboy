// Drawing stars, planets, wormholes and black holes. Star and planet surfaces are worked out per pixel in core from
// noise seeded by each object's name, baked into sprites, and only redrawn when they turn or the light moves.

import {blackbodyColor} from '../core/blackbody.js';
import {WORLD_SCALE} from '../core/gravity.js';
import {ATMOSPHERE_REACH, planetSurface, renderPlanet, renderRings, renderStar} from '../core/surfaces.js';
import {TRANSITION_FACTOR} from '../core/wormholes.js';
import {paintPixels, snapLights} from './sprites.js';

/**
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {import('../types.js').Light} Light
 * @typedef {import('./sprites.js').Sprites} Sprites
 * @typedef {() => number} Random
 */

const TAU = Math.PI * 2;
const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const HEAT_HAZE_ALPHA = 0.35;
const PULSAR_BEAM_LENGTH = 1400 * WORLD_SCALE;
/** Matches the half-width of the beam that does damage in core/hazards.js. */
const PULSAR_BEAM_HALF_ANGLE = 0.12;
const EMBEDDING_RINGS = 6;
const STREAMERS = 9;
const DISK_OPACITY = 0.75;
/** Planet sprites are redrawn when the planet turns by a texel or its light moves by this many radians. */
const ROTATION_STEP = (Math.PI * 2) / 256;
const LIGHT_STEP = 0.02;
/** The longest a star's photosphere sprite gets; bigger stars are drawn scaled up. */
const MAX_STAR_SPRITE = 256;
/** Planet and ring sprites are rendered no larger than this and drawn scaled up, to keep big worlds cheap. */
const MAX_PLANET_SPRITE = 240;
const MAX_RING_SPRITE = 420;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Light} light starlight falling on the body; stars ignore it
 * @param {Sprites} sprites
 */
export function drawBody(ctx, body, light, sprites) {
    ctx.save();
    if (body.type === 'star') {
        drawStar(ctx, body, sprites);
    } else {
        drawPlanet(ctx, body, light, sprites);
    }
    ctx.restore();
}

/**
 * The bright parts of bodies for the bloom pass: star discs and remnant points.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 */
export function drawBodyGlow(ctx, body) {
    if (body.type !== 'star') {
        return;
    }
    const compact = body.subtype === 'white_dwarf' || body.subtype === 'pulsar';
    ctx.fillStyle = blackbodyColor(Math.min(body.temperature, 30000), 0.9);
    circle(ctx, body.x, body.y, body.radius * (compact ? 1.6 : 1.05));
    ctx.fill();
}

/**
 * The bright parts of a black hole for the bloom pass: its photon ring and the hot inner disk.
 * @param {CanvasRenderingContext2D} ctx
 * @param {BlackHole} bh
 */
export function drawBlackHoleGlow(ctx, bh) {
    ctx.strokeStyle = blackbodyColor(bh.diskPeak, 0.8);
    ctx.lineWidth = (bh.isco - bh.shadowRadius) * 0.8;
    circle(ctx, bh.x, bh.y, (bh.isco + bh.shadowRadius) / 2);
    ctx.stroke();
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
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
    ctx.lineWidth = 4;
    circle(ctx, wh.x, wh.y, r0 + 1.5);
    ctx.stroke();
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
    ctx.strokeStyle = blackbodyColor(bh.diskPeak, 0.95);
    ctx.lineWidth = 1.6;
    circle(ctx, x, y, bh.shadowRadius + 0.6);
    ctx.stroke();
    ctx.strokeStyle = blackbodyColor(bh.diskPeak, 0.45);
    ctx.lineWidth = 0.6;
    circle(ctx, x, y, bh.shadowRadius * 0.975);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/**
 * A star: heat haze, corona and streamers, and a photosphere overexposed to white at the centre with its colour at
 * the limb, as a camera sees it. Compact remnants are a hard point of light. Every bright point carries the same
 * four diffraction spikes from the camera's optics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Sprites} sprites
 */
function drawStar(ctx, body, sprites) {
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
        [0, glow(0.5)],
        [0.25, glow(0.14)],
        [1, TRANSPARENT],
    ]);
    if (!compact) {
        drawStreamers(ctx, body, random, glow);
    }
    ctx.restore();

    if (compact) {
        ctx.fillStyle = '#ffffff';
        circle(ctx, x, y, r);
        ctx.fill();
    } else {
        const pulse = 1 + Math.sin(body.pulse) * 0.015;
        const size = Math.min(MAX_STAR_SPRITE, Math.ceil(r * 2));
        const disc = sprites.get(`star:${body.name}`, '', size, size, (s) => paintPixels(s, (pixels) => renderStar(pixels, body)));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(body.pulse * 0.01);
        ctx.drawImage(disc.canvas, -r * pulse, -r * pulse, r * 2 * pulse, r * 2 * pulse);
        ctx.restore();
        drawProminences(ctx, body, random);
    }
    drawSpikes(ctx, body, glow);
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
 * Loops of hot gas rising from the limb along magnetic field lines.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Random} random
 */
function drawProminences(ctx, body, random) {
    const {x, y, radius: r} = body;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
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
 * The four-pointed glare a bright point leaves in a camera, the same angle on every star. Compact remnants are
 * points, so their spikes are long against their size; big stars spread their light and their spikes are faint.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {(alpha: number) => string} glow
 */
function drawSpikes(ctx, body, glow) {
    const {x, y, radius: r} = body;
    const compact = body.subtype === 'white_dwarf' || body.subtype === 'pulsar';
    const reach = compact ? r * 7 : r * 3.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = compact ? 1.2 : 1.6;
    for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const endX = x + Math.cos(angle) * reach;
        const endY = y + Math.sin(angle) * reach;
        const grad = ctx.createLinearGradient(x, y, endX, endY);
        grad.addColorStop(0, glow(compact ? 0.9 : 0.35));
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
 * A planet as a lit sphere, worked out per pixel in core and redrawn only when it turns by a texel or its light
 * moves, with its rings in front and behind.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Body} body
 * @param {Light} light
 * @param {Sprites} sprites
 */
function drawPlanet(ctx, body, light, sprites) {
    const surface = sprites.remember(`surface:${body.name}`, () => planetSurface(body));
    const turn = Math.round(body.rotation / ROTATION_STEP);
    const lit = snapLights(light.sources, LIGHT_STEP, 0);
    const brightest = lit.lights[0] ?? {angle: light.angle, intensity: 0, kelvin: 5772};
    const ringed = body.ringOuter > 0;
    const ringScale = Math.min(1, MAX_RING_SPRITE / (Math.ceil(body.ringOuter) * 2));
    const ringBody = scaledBody(body, ringScale);
    const ringSize = Math.ceil(ringBody.ringOuter) * 2;
    const ringDrawn = ringSize / ringScale;
    const ringKey = lit.key;
    const ringOptions = {light: brightest.angle, intensity: light.intensity};
    if (ringed) {
        const back = sprites.get(`rings-back:${body.name}`, ringKey, ringSize, ringSize, (s) =>
            paintPixels(s, (pixels) => renderRings(pixels, blank(ringSize), ringBody, ringOptions)),
        );
        ctx.drawImage(back.canvas, body.x - ringDrawn / 2, body.y - ringDrawn / 2, ringDrawn, ringDrawn);
    }
    const planetScale = Math.min(1, MAX_PLANET_SPRITE / (Math.ceil(body.radius * ATMOSPHERE_REACH) * 2));
    const planetBody = scaledBody(body, planetScale);
    const size = Math.ceil(planetBody.radius * ATMOSPHERE_REACH) * 2;
    const drawn = size / planetScale;
    const disc = sprites.get(`planet:${body.name}`, `${turn}:${ringKey}`, size, size, (s) =>
        paintPixels(s, (pixels) => renderPlanet(pixels, surface, planetBody, {rotation: turn * ROTATION_STEP, lights: lit.lights})),
    );
    ctx.drawImage(disc.canvas, body.x - drawn / 2, body.y - drawn / 2, drawn, drawn);
    if (ringed) {
        const front = sprites.get(`rings-front:${body.name}`, ringKey, ringSize, ringSize, (s) =>
            paintPixels(s, (pixels) => renderRings(blank(ringSize), pixels, ringBody, ringOptions)),
        );
        ctx.drawImage(front.canvas, body.x - ringDrawn / 2, body.y - ringDrawn / 2, ringDrawn, ringDrawn);
    }
}

/**
 * A copy of a planet with its radius and rings shrunk by scale, for rendering a smaller sprite.
 * @param {Body} body
 * @param {number} scale
 * @returns {Body}
 */
function scaledBody(body, scale) {
    return {...body, radius: body.radius * scale, ringInner: body.ringInner * scale, ringOuter: body.ringOuter * scale};
}

/**
 * A throwaway pixel buffer for the half of the rings not being drawn.
 * @param {number} size
 */
function blank(size) {
    return {width: size, height: size, data: new Uint8ClampedArray(size * size * 4)};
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
