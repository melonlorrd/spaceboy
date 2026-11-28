// Drawing asteroids, cargo containers, shots, particles and floating text.

import {ABLATION_K} from '../core/asteroids.js';
import {FRAGMENT_GLOW_K} from '../core/effects.js';
import {ENEMY_BOLT, PLAYER_BOLT} from '../core/projectiles.js';
import {asteroidRelief, exposureFor, shadeAsteroid} from '../core/surfaces.js';
import {paintPixels, snapLights} from './sprites.js';

/**
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').Crate} Crate
 * @typedef {import('../types.js').CrateKind} CrateKind
 * @typedef {import('../types.js').Projectile} Projectile
 * @typedef {import('../types.js').Particle} Particle
 * @typedef {import('../types.js').FloatingText} FloatingText
 * @typedef {import('../types.js').Light} Light
 * @typedef {import('./sprites.js').Sprites} Sprites
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", monospace';
const LIGHT_STEPS = 32;
const MOLTEN_STRETCH = 1.15;
/** A blaster bolt is drawn as a streak this long behind its head. */
const BOLT_LENGTH = 16;
/** Rock starts to glow dull red about here, and is white hot by the time it boils. */
const MELT_K = 1100;
/** Stencilled markings on each cargo container. */
/** @type {Record<CrateKind, string>} */
const STENCILS = {durability: 'REPAIR', deflector: 'DEFL', bomb: 'ORD', smg: 'RPT', laser: 'LSR', torpedo: 'TORP', pistol: ''};

/**
 * A rock lit from the nearest star, with black shadows and craters lit on their far walls, glowing through cracks
 * when tides melt it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Asteroid} ast
 * @param {Light} light
 * @param {Sprites} sprites
 */
export function drawAsteroid(ctx, ast, light, sprites) {
    const relief = sprites.remember(`relief:${ast.id}:${Math.round(ast.radius)}`, () => asteroidRelief(ast));
    const stretch = ast.stretch?.ratio ?? 1;
    const tidal = stretch > MOLTEN_STRETCH ? Math.min(1, (stretch - MOLTEN_STRETCH) / 1.5) : 0;
    const molten = Math.max(tidal, Math.min(1, (ast.temp - MELT_K) / (ABLATION_K - MELT_K)));
    const meltLevel = Math.round(molten * 4);
    const lit = snapLights(light.sources, TAU / LIGHT_STEPS, ast.angle);
    const sprite = sprites.get(`ast:${ast.id}`, `${lit.key}:${meltLevel}`, relief.size, relief.size, (s) =>
        paintPixels(s, (pixels) => shadeAsteroid(pixels, relief, {lights: lit.lights, molten: meltLevel / 4, metal: ast.kind === 'M'})),
    );
    ctx.save();
    ctx.translate(ast.x, ast.y);
    if (ast.stretch) {
        ctx.rotate(ast.stretch.angle);
        ctx.scale(ast.stretch.ratio, 1 / Math.sqrt(ast.stretch.ratio));
        ctx.rotate(-ast.stretch.angle);
    }
    ctx.rotate(ast.angle);
    ctx.drawImage(sprite.canvas, -relief.size / 2, -relief.size / 2);
    ctx.restore();
}

/**
 * A tumbling cargo container: ribbed metal lit from the nearest star, stencilled with what it holds, and a navigation
 * light blinking once a second.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Crate} crate
 * @param {Light} light
 * @param {number} timeMs
 */
export function drawCrate(ctx, crate, light, timeMs) {
    const {w, h} = crate;
    ctx.save();
    ctx.translate(crate.x + w / 2, crate.y + h / 2);
    ctx.rotate(crate.spin);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#8a8f94';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = 'rgba(40, 44, 48, 0.55)';
    for (let x = -w / 2 + 2; x < w / 2; x += 3) {
        ctx.fillRect(x, -h / 2, 1, h);
    }
    ctx.fillStyle = '#b5652e';
    ctx.fillRect(-w / 2, -h / 2, w, 3);
    ctx.fillStyle = 'rgba(20, 20, 22, 0.85)';
    ctx.font = `bold 5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(STENCILS[crate.kind], 0, 2);
    const local = light.angle - crate.spin;
    const lx = Math.cos(local) * w;
    const ly = Math.sin(local) * h;
    const shade = ctx.createLinearGradient(lx, ly, -lx, -ly);
    const dark = Math.min(0.9, 1.05 - exposureFor(light.intensity) * 0.5);
    shade.addColorStop(0, 'rgba(255, 250, 240, 0.12)');
    shade.addColorStop(0.5, 'rgba(0, 0, 0, 0.2)');
    shade.addColorStop(1, `rgba(0, 0, 0, ${dark.toFixed(3)})`);
    ctx.fillStyle = shade;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    if (timeMs % 1000 < 120) {
        ctx.fillStyle = '#ff6b4a';
        ctx.beginPath();
        ctx.arc(w / 2 - 2, -h / 2 + 2, 1.5, 0, TAU);
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Shots: blaster bolts as glowing streaks, blue for Spaceboy and red for the spacemen, torpedoes as a small body with a bright motor, bombs with a red
 * navigation light, and the laser as a faint line, bright only where it burns.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Projectile} p
 * @param {boolean} fromPlayer
 * @param {import('../types.js').Vec} viewer the velocity of the camera's subject: streaks show motion as it sees it
 */
export function drawProjectile(ctx, p, fromPlayer, viewer) {
    if (p.kind === 'laser') {
        drawBeam(ctx, p.paths, p.own);
        ctx.fillStyle = '#fff4ea';
        for (const hit of p.hits) {
            ctx.beginPath();
            ctx.arc(hit.x, hit.y, 1.8, 0, TAU);
            ctx.fill();
        }
        return;
    }
    if (p.kind === 'torpedo') {
        const angle = Math.atan2(p.vy - viewer.y, p.vx - viewer.x);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.fillStyle = '#9aa0a8';
        ctx.fillRect(-5, -1.5, 9, 3);
        if (p.fuel > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = 'rgba(255, 236, 200, 0.9)';
            ctx.beginPath();
            ctx.arc(-6, 0, 2, 0, TAU);
            ctx.fill();
        }
        ctx.restore();
        return;
    }
    if (p.kind === 'bomb') {
        ctx.fillStyle = '#3d4147';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.7, 0, TAU);
        ctx.fill();
        if (Math.floor(p.timer) % 30 < 4) {
            ctx.fillStyle = '#ff4a3a';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.6, 0, TAU);
            ctx.fill();
        }
        return;
    }
    const rx = p.vx - viewer.x;
    const ry = p.vy - viewer.y;
    const speed = Math.hypot(rx, ry) || 1;
    const length = Math.min(BOLT_LENGTH, speed * 1.5);
    const tail = {x: p.x - (rx / speed) * length, y: p.y - (ry / speed) * length};
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [color, width, alpha] of /** @type {const} */ ([
        [fromPlayer ? PLAYER_BOLT : ENEMY_BOLT, 5, 0.45],
        [fromPlayer ? PLAYER_BOLT : ENEMY_BOLT, 2.6, 0.9],
        ['#ffffff', 1.2, 1],
    ])) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Hot points for the bloom pass: blaster bolts, torpedo motors and laser burn spots.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Projectile} p
 */
export function drawProjectileGlow(ctx, p) {
    ctx.fillStyle = 'rgba(255, 236, 210, 0.9)';
    if (p.kind === 'laser') {
        for (const hit of p.hits) {
            ctx.beginPath();
            ctx.arc(hit.x, hit.y, 6, 0, TAU);
            ctx.fill();
        }
    } else if (p.kind === 'torpedo' && p.fuel > 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, TAU);
        ctx.fill();
    } else if (p.kind === 'normal') {
        ctx.fillStyle = p.owner.isPlayer ? PLAYER_BOLT : ENEMY_BOLT;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, TAU);
        ctx.fill();
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Particle} p
 */
export function drawParticle(ctx, p) {
    const fade = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'exhaust' || p.kind === 'tracer') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = p.kind === 'tracer' ? fade : fade * 0.5;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
        return;
    }
    if (p.kind === 'flash') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const radius = p.size * (1.2 - fade * 0.6);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        grad.addColorStop(0, `rgba(255, 255, 255, ${fade.toFixed(3)})`);
        grad.addColorStop(0.3, `rgba(255, 244, 225, ${(fade * 0.5).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 220, 180, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, TAU);
        ctx.fill();
        ctx.restore();
        return;
    }
    if (p.kind === 'gas') {
        ctx.save();
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * (2 - fade));
        grad.addColorStop(0, `rgba(200, 208, 216, ${(fade * 0.12).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(200, 208, 216, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (2 - fade), 0, TAU);
        ctx.fill();
        ctx.restore();
        return;
    }
    if (p.kind === 'fragment') {
        const hot = p.temperature > FRAGMENT_GLOW_K;
        ctx.save();
        if (hot) {
            ctx.globalCompositeOperation = 'lighter';
        }
        ctx.fillStyle = hot ? p.color : '#3a3632';
        ctx.globalAlpha = hot ? Math.min(1, (p.temperature - FRAGMENT_GLOW_K) / 1200 + 0.2) : Math.min(1, fade * 2);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
        return;
    }
    ctx.globalAlpha = p.kind === 'puff' ? fade * 0.5 : fade;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.kind === 'puff' ? p.size * (1.6 - fade * 0.6) : p.size * 0.6, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
}

/**
 * Hot fragments and explosion flashes for the bloom pass.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Particle} p
 */
export function drawParticleGlow(ctx, p) {
    if (p.kind === 'flash') {
        const fade = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = `rgba(255, 248, 236, ${fade.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, TAU);
        ctx.fill();
    } else if (p.kind === 'fragment' && p.temperature > 1800) {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
}

/**
 * A small annotation in the HUD's own type, without glow.
 * @param {CanvasRenderingContext2D} ctx
 * @param {FloatingText} t
 */
export function drawText(ctx, t) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
    ctx.fillStyle = t.color;
    ctx.font = `${t.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
}

/**
 * A laser beam is invisible in vacuum. The pilot's own fire control shows its beam as a thin line; anyone else's
 * shows only faintly, as light scattered off dust.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types.js').Vec[][]} paths
 * @param {boolean} own
 */
function drawBeam(ctx, paths, own) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = own ? 'rgba(255, 120, 110, 0.45)' : 'rgba(255, 120, 110, 0.16)';
    ctx.lineWidth = own ? 1 : 0.8;
    for (const path of paths) {
        if (path.length < 2) {
            continue;
        }
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (const point of path) {
            ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
    }
    ctx.restore();
}
