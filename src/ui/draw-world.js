// Drawing one frame of the game world onto the main canvas, as a camera would see it: one light, black shadows,
// exposure set by the brightest star in view, and a bloom pass that lets only the bright things glow.

import {aberration, skyExposure} from '../core/camera.js';
import {lensesOf, lensImages} from '../core/lensing.js';
import {starlight} from '../core/light.js';
import {drawFireControl} from './draw-aim.js';
import {drawBlackHole, drawBlackHoleGlow, drawBody, drawBodyGlow, drawWormhole} from './draw-bodies.js';
import {drawLabels, drawNavigation, drawOrbits, drawSensations, SKY_MARGIN} from './draw-nav.js';
import {drawAsteroid, drawCrate, drawParticle, drawParticleGlow, drawProjectile, drawProjectileGlow, drawText} from './draw-objects.js';
import {drawShip, drawShipGlow} from './draw-ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Speck} Speck
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Targeting} Targeting
 * @typedef {import('../types.js').HudView} HudView
 * @typedef {import('./sprites.js').Sprites} Sprites
 * @typedef {import('./sprites.js').Surface} Surface
 * @typedef {{sky: CanvasImageSource | null, bloom: Surface | null, sprites: Sprites}} Surfaces
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", monospace';
const SPACE_COLOR = '#020203';
const CULL_MARGIN = 120;
const ENEMY_DRAW_RANGE = 1400;
const DEEP_PARALLAX = 0.08;
const MID_PARALLAX = 0.28;
const MIN_PARALLAX_WRAP = 2500;
const SMEAR_VISIBLE = 1.15;
const MAX_SMEAR = 40;
/** The bloom buffer is this many times smaller than the screen; scaling it back up blurs it. */
export const BLOOM_DOWNSCALE = 4;
const BLOOM_STRENGTH = 0.55;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {Nav} nav
 * @param {Targeting} aim
 * @param {HudView} hud
 * @param {number} timeMs
 * @param {Surfaces} surfaces the distant sky for this screen size, the bloom buffer and the sprite cache
 */
export function drawWorld(ctx, game, nav, aim, hud, timeMs, surfaces) {
    const {width, height, scale} = game.view;
    const exposure = skyExposure(game);
    ctx.fillStyle = SPACE_COLOR;
    ctx.fillRect(0, 0, width, height);
    if (surfaces.sky) {
        const shift = aberration(game);
        ctx.globalAlpha = exposure;
        ctx.drawImage(surfaces.sky, -SKY_MARGIN + shift.x, -SKY_MARGIN + shift.y);
        ctx.globalAlpha = 1;
        drawDoppler(ctx, shift, width, height);
    }

    const lenses = lensesOf(game);
    ctx.save();
    ctx.scale(scale, scale);
    drawParallax(ctx, game, lenses, game.parallaxDeep, DEEP_PARALLAX, exposure);
    drawParallax(ctx, game, lenses, game.parallaxMid, MID_PARALLAX, exposure);
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-game.camera.x + game.shakeOffset.x, -game.camera.y + game.shakeOffset.y);
    const view = visibleArea(game);
    const sprites = surfaces.sprites;

    for (const star of game.stars) {
        if (inView(view, star.x, star.y, 0)) {
            drawLensedStar(ctx, lenses, star, exposure);
        }
    }
    drawOrbits(ctx, game);
    for (const body of game.bodies) {
        if (inView(view, body.x, body.y, Math.max(body.radius * 3.8, body.heatRadius, body.ringOuter))) {
            drawBody(ctx, body, starlight(game, body.x, body.y, body), sprites);
        }
    }
    for (const wh of game.wormholes) {
        if (inView(view, wh.x, wh.y, wh.throatRadius * 7)) {
            drawWormhole(ctx, wh);
        }
    }
    for (const bh of game.blackHoles) {
        if (inView(view, bh.x, bh.y, bh.diskOuter * 2)) {
            drawBlackHole(ctx, bh);
        }
    }
    const player = game.ships[0];
    const center = {x: player.x + player.w / 2, y: player.y + player.h / 2};
    drawLabels(ctx, game, center);
    for (const ast of game.asteroids) {
        if (!ast.dead && inView(view, ast.x, ast.y, ast.radius * 1.4)) {
            drawAsteroid(ctx, ast, starlight(game, ast.x, ast.y), sprites);
        }
    }
    ctx.globalAlpha = 0.6;
    for (const d of game.debris) {
        if (inView(view, d.x, d.y, 0)) {
            ctx.fillStyle = d.tint ?? d.color;
            ctx.fillRect(d.x - d.size / 4, d.y - d.size / 4, d.size / 2, d.size / 2);
        }
    }
    ctx.globalAlpha = 1;
    for (const crate of game.crates) {
        if (inView(view, crate.x, crate.y, crate.w)) {
            drawCrate(ctx, crate, starlight(game, crate.x, crate.y), timeMs);
        }
    }
    for (const projectile of game.projectiles) {
        drawProjectile(ctx, projectile, {x: player.vx, y: player.vy});
    }
    for (const particle of game.particles) {
        drawParticle(ctx, particle);
    }
    if (player.hp > 0) {
        drawNavigation(ctx, nav, center);
    }

    for (const ship of game.ships) {
        if (ship.isPlayer || Math.hypot(ship.x - player.x, ship.y - player.y) < ENEMY_DRAW_RANGE) {
            drawShip(ctx, ship, starlight(game, ship.x + ship.w / 2, ship.y + ship.h / 2), sprites, timeMs);
        }
    }
    if (player.hp > 0) {
        drawFireControl(ctx, player, aim, hud.target);
    }
    for (const text of game.texts) {
        drawText(ctx, text);
    }
    if (player.hp > 0) {
        drawVignette(ctx, game);
    }
    ctx.restore();

    if (surfaces.bloom) {
        drawBloom(ctx, surfaces.bloom, game, view);
    }

    if (player.hp > 0) {
        const hole = nav.blackHole;
        const dist = hole ? Math.hypot(hole.x - center.x, hole.y - center.y) : 0;
        drawSensations(ctx, nav, game.view, hole && dist > 0 ? {x: (hole.x - center.x) / dist, y: (hole.y - center.y) / dist} : null);
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{width: number, height: number}} size
 * @param {{score: number, highScore: number}} result
 */
export function drawDeathScreen(ctx, size, result) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe3d8';
    ctx.font = `26px ${FONT}`;
    ctx.fillText('SIGNAL LOST', cx, cy - 20);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = 'rgba(207, 227, 216, 0.6)';
    ctx.fillText("DON'T GIVE UP, SPACEBOY", cx, cy + 15);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = '#e8d9a8';
    ctx.fillText(`FINAL BOUNTY W$ ${result.score}  ·  BEST W$ ${result.highScore}`, cx, cy + 55);
}

/**
 * Draws only the bright things, small, into the bloom buffer, then lays it over the frame scaled up: the smoothing
 * spreads each bright point into a soft glow, as light scatters in a camera lens.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Surface} bloom
 * @param {Game} game
 * @param {{left: number, right: number, top: number, bottom: number}} view
 */
function drawBloom(ctx, bloom, game, view) {
    const b = bloom.ctx;
    const {width, height, scale} = game.view;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, bloom.canvas.width, bloom.canvas.height);
    b.setTransform(scale / BLOOM_DOWNSCALE, 0, 0, scale / BLOOM_DOWNSCALE, 0, 0);
    b.translate(-game.camera.x + game.shakeOffset.x, -game.camera.y + game.shakeOffset.y);
    for (const body of game.bodies) {
        if (inView(view, body.x, body.y, body.radius * 2)) {
            drawBodyGlow(b, body);
        }
    }
    for (const bh of game.blackHoles) {
        if (inView(view, bh.x, bh.y, bh.diskOuter)) {
            drawBlackHoleGlow(b, bh);
        }
    }
    for (const ship of game.ships) {
        drawShipGlow(b, ship);
    }
    for (const p of game.projectiles) {
        drawProjectileGlow(b, p);
    }
    for (const p of game.particles) {
        drawParticleGlow(b, p);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = BLOOM_STRENGTH;
    ctx.drawImage(bloom.canvas, 0, 0, width, height);
    ctx.globalAlpha = BLOOM_STRENGTH * 0.5;
    ctx.drawImage(bloom.canvas, -width * 0.02, -height * 0.02, width * 1.04, height * 1.04);
    ctx.restore();
}

/**
 * A layer of distant stars that scrolls slower than the camera and wraps around. They are the far background, so
 * masses and wormholes in the scene lens them where they appear on the sky.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {import('../core/lensing.js').Lens[]} lenses
 * @param {Speck[]} layer
 * @param {number} factor
 * @param {number} exposure
 */
function drawParallax(ctx, game, lenses, layer, factor, exposure) {
    const viewW = game.view.width / game.view.scale;
    const viewH = game.view.height / game.view.scale;
    const wrapW = Math.max(MIN_PARALLAX_WRAP, viewW * 1.5);
    const wrapH = Math.max(MIN_PARALLAX_WRAP, viewH * 1.5);
    for (const s of layer) {
        const x = wrap(s.x - game.camera.x * factor, wrapW);
        const y = wrap(s.y - game.camera.y * factor, wrapH);
        if (x < viewW && y < viewH) {
            ctx.save();
            ctx.translate(-game.camera.x, -game.camera.y);
            drawLensedStar(ctx, lenses, {...s, x: x + game.camera.x, y: y + game.camera.y}, exposure);
            ctx.restore();
        }
    }
}

/**
 * Draws each lensed image of a background star, smeared along its arc, dimmed by the camera's exposure.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/lensing.js').Lens[]} lenses
 * @param {Speck} star
 * @param {number} exposure
 */
function drawLensedStar(ctx, lenses, star, exposure) {
    ctx.save();
    ctx.globalAlpha = star.alpha * exposure;
    ctx.fillStyle = star.color;
    for (const image of lensImages(lenses, star.x, star.y, star.size)) {
        ctx.beginPath();
        if (image.tangential > SMEAR_VISIBLE) {
            const along = Math.min(MAX_SMEAR, star.size * image.tangential);
            ctx.ellipse(image.x, image.y, along, Math.max(0.5, star.size * image.radial), image.angle, 0, TAU);
        } else {
            ctx.arc(image.x, image.y, Math.max(0.4, star.size * 0.7 * Math.sqrt(image.tangential * image.radial)), 0, TAU);
        }
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Doppler shift and relativistic beaming of the distant sky: ahead of the direction of travel it is bluer and
 * brighter, behind redder and dimmer, more so the faster the ship goes.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{beta: number, angle: number}} shift
 * @param {number} width
 * @param {number} height
 */
function drawDoppler(ctx, shift, width, height) {
    if (shift.beta < 0.005) {
        return;
    }
    const reach = Math.hypot(width, height) / 2;
    const ux = Math.cos(shift.angle) * reach;
    const uy = Math.sin(shift.angle) * reach;
    const grad = ctx.createLinearGradient(width / 2 - ux, height / 2 - uy, width / 2 + ux, height / 2 + uy);
    grad.addColorStop(0, `rgba(30, 0, 0, ${Math.min(0.5, shift.beta * 3).toFixed(3)})`);
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(150, 185, 255, ${Math.min(0.2, shift.beta * 1.2).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
}

/**
 * Darkens the edges of the screen around the player, as a lens does.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 */
function drawVignette(ctx, game) {
    const p = game.ships[0];
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 260, cx, cy, 1000);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(game.camera.x, game.camera.y, game.view.width / game.view.scale, game.view.height / game.view.scale);
}

/** @param {Game} game */
function visibleArea(game) {
    return {
        left: game.camera.x - CULL_MARGIN,
        right: game.camera.x + game.view.width / game.view.scale + CULL_MARGIN,
        top: game.camera.y - CULL_MARGIN,
        bottom: game.camera.y + game.view.height / game.view.scale + CULL_MARGIN,
    };
}

/**
 * @param {{left: number, right: number, top: number, bottom: number}} view
 * @param {number} x
 * @param {number} y
 * @param {number} reach
 */
function inView(view, x, y, reach) {
    return x + reach > view.left && x - reach < view.right && y + reach > view.top && y - reach < view.bottom;
}

/**
 * @param {number} value
 * @param {number} size
 */
function wrap(value, size) {
    const r = value % size;
    return r < 0 ? r + size : r;
}
