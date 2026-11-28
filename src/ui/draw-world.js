// Drawing one frame of the game world onto the main canvas.

import {lensPoint} from '../core/lensing.js';
import {drawBlackHole, drawBody, drawWormhole} from './draw-bodies.js';
import {drawAsteroid, drawCrate, drawParticle, drawProjectile, drawText} from './draw-objects.js';
import {drawShip} from './draw-ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Speck} Speck
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", sans-serif';
const SPACE_COLOR = '#030306';
const CULL_MARGIN = 120;
const ENEMY_DRAW_RANGE = 1400;
const DEEP_PARALLAX = 0.08;
const MID_PARALLAX = 0.28;
const MIN_PARALLAX_WRAP = 2500;
const SMEAR_VISIBLE = 1.15;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {number} timeMs
 */
export function drawWorld(ctx, game, timeMs) {
    const {width, height, scale} = game.view;
    ctx.fillStyle = SPACE_COLOR;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.scale(scale, scale);
    drawParallax(ctx, game, game.parallaxDeep, DEEP_PARALLAX);
    drawParallax(ctx, game, game.parallaxMid, MID_PARALLAX);
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-game.camera.x + game.shakeOffset.x, -game.camera.y + game.shakeOffset.y);
    const view = visibleArea(game);

    for (const star of game.stars) {
        if (inView(view, star.x, star.y, 0)) {
            drawLensedStar(ctx, game, star);
        }
    }
    for (const body of game.bodies) {
        if (inView(view, body.x, body.y, body.radius * 3.8)) {
            drawBody(ctx, body);
        }
    }
    for (const wh of game.wormholes) {
        if (inView(view, wh.x, wh.y, 250)) {
            drawWormhole(ctx, wh);
        }
    }
    for (const bh of game.blackHoles) {
        if (inView(view, bh.x, bh.y, bh.gravityRadius)) {
            drawBlackHole(ctx, bh);
        }
    }
    for (const ast of game.asteroids) {
        if (!ast.dead && inView(view, ast.x, ast.y, ast.radius)) {
            drawAsteroid(ctx, ast);
        }
    }
    for (const d of game.debris) {
        if (inView(view, d.x, d.y, 0)) {
            ctx.fillStyle = d.tint ?? d.color;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.size, 0, TAU);
            ctx.fill();
        }
    }
    for (const crate of game.crates) {
        drawCrate(ctx, crate);
    }
    for (const projectile of game.projectiles) {
        drawProjectile(ctx, projectile);
    }
    for (const particle of game.particles) {
        drawParticle(ctx, particle);
    }

    const player = game.ships[0];
    for (const ship of game.ships) {
        if (ship.isPlayer || Math.hypot(ship.x - player.x, ship.y - player.y) < ENEMY_DRAW_RANGE) {
            drawShip(ctx, ship, timeMs);
        }
    }
    for (const text of game.texts) {
        drawText(ctx, text);
    }
    if (player.hp > 0) {
        drawVignette(ctx, game);
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{width: number, height: number}} size
 * @param {{score: number, highScore: number}} result
 */
export function drawDeathScreen(ctx, size, result) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ecf0f1';
    ctx.font = `32px ${FONT}`;
    ctx.fillText("DON'T GIVE UP SPACEBOY...", cx, cy - 20);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = '#e74c3c';
    ctx.fillText('SYSTEM CONNECTION LOST', cx, cy + 25);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = '#f1c40f';
    ctx.fillText(`FINAL BOUNTY: W$${result.score}  |  BEST: W$${result.highScore}`, cx, cy + 65);
}

/**
 * A layer of distant stars that scrolls slower than the camera and wraps around.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {Speck[]} layer
 * @param {number} factor
 */
function drawParallax(ctx, game, layer, factor) {
    const viewW = game.view.width / game.view.scale;
    const viewH = game.view.height / game.view.scale;
    const wrapW = Math.max(MIN_PARALLAX_WRAP, viewW * 1.5);
    const wrapH = Math.max(MIN_PARALLAX_WRAP, viewH * 1.5);
    for (const s of layer) {
        const x = wrap(s.x - game.camera.x * factor, wrapW);
        const y = wrap(s.y - game.camera.y * factor, wrapH);
        if (x < viewW && y < viewH) {
            ctx.globalAlpha = s.alpha;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(x, y, s.size, 0, TAU);
            ctx.fill();
        }
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {Speck} star
 */
function drawLensedStar(ctx, game, star) {
    const lensed = lensPoint(game.wormholes, game.blackHoles, star.x, star.y);
    if (!lensed.visible) {
        return;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, star.alpha * lensed.brightness);
    ctx.fillStyle = star.color;
    ctx.beginPath();
    if (lensed.stretch > SMEAR_VISIBLE) {
        ctx.translate(lensed.x, lensed.y);
        ctx.rotate(lensed.angle);
        ctx.ellipse(0, 0, Math.max(1, star.size * lensed.stretch * 1.3), Math.max(0.6, star.size * 0.75), 0, 0, TAU);
    } else {
        ctx.arc(lensed.x, lensed.y, star.size, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
}

/**
 * Darkens the edges of the screen around the player.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 */
function drawVignette(ctx, game) {
    const p = game.ships[0];
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 160, cx, cy, 950);
    grad.addColorStop(0, 'rgba(3, 4, 8, 0)');
    grad.addColorStop(0.7, 'rgba(3, 4, 8, 0.25)');
    grad.addColorStop(1, 'rgba(3, 4, 8, 0.85)');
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
