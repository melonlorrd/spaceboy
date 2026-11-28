// Drawing one frame of the game world onto the main canvas.

import {lensesOf, lensImages} from '../core/lensing.js';
import {drawBlackHole, drawBody, drawWormhole} from './draw-bodies.js';
import {drawLabels, drawNavigation, drawOrbits, drawSensations} from './draw-nav.js';
import {drawAsteroid, drawCrate, drawParticle, drawProjectile, drawText} from './draw-objects.js';
import {drawShip} from './draw-ship.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Speck} Speck
 * @typedef {import('../types.js').Nav} Nav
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
const MAX_SMEAR = 40;
const DEFAULT_LIGHT = (-3 * Math.PI) / 4;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {Nav} nav
 * @param {number} timeMs
 * @param {CanvasImageSource | null} sky the distant sky painted for this screen size, or null for plain black
 */
export function drawWorld(ctx, game, nav, timeMs, sky) {
    const {width, height, scale} = game.view;
    if (sky) {
        ctx.drawImage(sky, 0, 0, width, height);
    } else {
        ctx.fillStyle = SPACE_COLOR;
        ctx.fillRect(0, 0, width, height);
    }

    const lenses = lensesOf(game);
    ctx.save();
    ctx.scale(scale, scale);
    drawParallax(ctx, game, lenses, game.parallaxDeep, DEEP_PARALLAX);
    drawParallax(ctx, game, lenses, game.parallaxMid, MID_PARALLAX);
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-game.camera.x + game.shakeOffset.x, -game.camera.y + game.shakeOffset.y);
    const view = visibleArea(game);

    for (const star of game.stars) {
        if (inView(view, star.x, star.y, 0)) {
            drawLensedStar(ctx, lenses, star);
        }
    }
    drawOrbits(ctx, game);
    const suns = game.bodies.filter((b) => b.type === 'star');
    for (const body of game.bodies) {
        if (inView(view, body.x, body.y, Math.max(body.radius * 3.8, body.heatRadius))) {
            const light = body.orbit ? Math.atan2(body.orbit.cy - body.y, body.orbit.cx - body.x) : lightFrom(suns, body.x, body.y);
            drawBody(ctx, body, light);
        }
    }
    for (const wh of game.wormholes) {
        if (inView(view, wh.x, wh.y, 250)) {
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
        if (!ast.dead && inView(view, ast.x, ast.y, ast.radius)) {
            drawAsteroid(ctx, ast, lightFrom(suns, ast.x, ast.y));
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
    if (player.hp > 0) {
        drawNavigation(ctx, nav, center);
    }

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
 * A layer of distant stars that scrolls slower than the camera and wraps around. They are the far background, so
 * masses and wormholes in the scene lens them where they appear on the sky.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {import('../core/lensing.js').Lens[]} lenses
 * @param {Speck[]} layer
 * @param {number} factor
 */
function drawParallax(ctx, game, lenses, layer, factor) {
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
            drawLensedStar(ctx, lenses, {...s, x: x + game.camera.x, y: y + game.camera.y});
            ctx.restore();
        }
    }
}

/**
 * Draws each lensed image of a background star, smeared along its arc and keeping the star's surface brightness.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../core/lensing.js').Lens[]} lenses
 * @param {Speck} star
 */
function drawLensedStar(ctx, lenses, star) {
    ctx.save();
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = star.color;
    for (const image of lensImages(lenses, star.x, star.y, star.size)) {
        ctx.beginPath();
        if (image.tangential > SMEAR_VISIBLE) {
            const along = Math.min(MAX_SMEAR, star.size * image.tangential);
            ctx.ellipse(image.x, image.y, along, Math.max(0.5, star.size * image.radial), image.angle, 0, TAU);
        } else {
            ctx.arc(image.x, image.y, Math.max(0.5, star.size * Math.sqrt(image.tangential * image.radial)), 0, TAU);
        }
        ctx.fill();
    }
    ctx.restore();
}

/**
 * The direction towards the nearest star, or from the upper left when no star is loaded.
 * @param {import('../types.js').Body[]} suns
 * @param {number} x
 * @param {number} y
 */
function lightFrom(suns, x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const sun of suns) {
        const dist = Math.hypot(sun.x - x, sun.y - y);
        if (dist < bestDist) {
            bestDist = dist;
            best = sun;
        }
    }
    return best ? Math.atan2(best.y - y, best.x - x) : DEFAULT_LIGHT;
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
