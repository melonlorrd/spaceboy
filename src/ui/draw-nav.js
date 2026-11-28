// The sense of place: the distant galaxy, orbit lines and labels, the coast path, black hole radii and what the pilot sees and feels.

import {WORLD_SCALE} from '../core/gravity.js';
import {bodyLabel} from '../core/navigation.js';
import {HULL_MELTING_K} from '../core/sectors.js';
import {skyGlow} from '../core/sky.js';
import {paintPixels} from './sprites.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Sky} Sky
 * @typedef {import('../types.js').Vec} Vec
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", sans-serif';
const SPACE_COLOR = '#020203';
/** The band's glow is worked out at this fraction of the screen's resolution; it is smooth, so nothing is lost. */
const SKY_DOWNSCALE = 4;
/** The photograph is a long exposure; shown a little dimmer it reads as distant sky rather than the scene itself. */
const PHOTO_BRIGHTNESS = 0.8;
const ORBIT_COLOR = 'rgba(148, 197, 255, 0.14)';
const LABEL_COLOR = 'rgba(200, 225, 255, 0.6)';
const CLASS_COLOR = 'rgba(125, 211, 252, 0.45)';
const MARKER_COLOR = 'rgba(251, 191, 36, 0.7)';
const LABEL_RANGE = 900 * WORLD_SCALE;
/** The edges start to glow once the hull passes this fraction of its melting point. */
const HEAT_GLOW_START = 0.8;
const MARKER_RANGE = 3000 * WORLD_SCALE;
/** What the coast path's end is labelled with; a path that just runs on is not labelled. */
/** @type {Record<Nav['trajectoryEnd'], string>} */
const PATH_ENDINGS = {coast: '', horizon: 'HORIZON', impact: 'IMPACT', wormhole: 'WORMHOLE'};
/** @type {Record<Nav['trajectoryEnd'], string>} */
const PATH_COLORS = {
    coast: 'rgba(134, 239, 172, 0.55)',
    horizon: 'rgba(248, 113, 113, 0.75)',
    impact: 'rgba(248, 113, 113, 0.75)',
    wormhole: 'rgba(165, 180, 252, 0.65)',
};

/**
 * Paints the distant sky once for a screen size. With the photograph loaded it is the real Milky Way, turned to the
 * band's angle and scaled to cover the screen; until then, the band's faint glow from core, its stars and a few far
 * galaxies. It never moves, because it is effectively at infinity.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Sky} sky
 * @param {number} width
 * @param {number} height
 * @param {import('./sprites.js').MakeSurface} make
 * @param {(CanvasImageSource & {width: number, height: number}) | null} photo the Milky Way panorama, once loaded
 */
export function drawSky(ctx, sky, width, height, make, photo) {
    ctx.save();
    ctx.fillStyle = SPACE_COLOR;
    ctx.fillRect(0, 0, width, height);
    if (photo) {
        drawPhoto(ctx, photo, sky.angle, width, height);
        ctx.restore();
        return;
    }
    const glow = make(Math.max(1, Math.ceil(width / SKY_DOWNSCALE)), Math.max(1, Math.ceil(height / SKY_DOWNSCALE)));
    paintPixels(glow, (pixels) => skyGlow(pixels, sky, width, height));
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow.canvas, 0, 0, width, height);

    const span = Math.hypot(width, height);
    ctx.translate(width / 2, height / 2);
    ctx.rotate(sky.angle);
    for (const star of sky.stars) {
        ctx.fillStyle = star.color;
        ctx.fillRect((star.along - 0.5) * span, star.across * span, star.size, star.size);
    }
    ctx.restore();

    for (const galaxy of sky.galaxies) {
        ctx.save();
        ctx.translate(galaxy.x * width, galaxy.y * height);
        ctx.rotate(galaxy.tilt);
        ctx.scale(1, galaxy.flatten);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, galaxy.size);
        grad.addColorStop(0, 'rgba(255, 248, 236, 0.45)');
        grad.addColorStop(0.3, galaxy.color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, galaxy.size, 0, TAU);
        ctx.fill();
        ctx.restore();
    }
}

/**
 * The Milky Way photograph, turned by angle about the screen's centre and scaled so it covers the whole screen.
 * @param {CanvasRenderingContext2D} ctx
 * @param {CanvasImageSource & {width: number, height: number}} photo
 * @param {number} angle
 * @param {number} width
 * @param {number} height
 */
function drawPhoto(ctx, photo, angle, width, height) {
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const scale = Math.max((width * cos + height * sin) / photo.width, (width * sin + height * cos) / photo.height);
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    ctx.globalAlpha = PHOTO_BRIGHTNESS;
    ctx.drawImage(photo, (-photo.width * scale) / 2, (-photo.height * scale) / 2, photo.width * scale, photo.height * scale);
    ctx.globalAlpha = 1;
}

/**
 * Faint dashed orbit lines of the planets.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 */
export function drawOrbits(ctx, game) {
    ctx.save();
    ctx.strokeStyle = ORBIT_COLOR;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 10]);
    for (const body of game.bodies) {
        if (body.orbit) {
            ctx.beginPath();
            ctx.arc(body.orbit.cx, body.orbit.cy, body.orbit.radius, 0, TAU);
            ctx.stroke();
        }
    }
    ctx.restore();
}

/**
 * Names and classes under the stars, planets, black holes and wormhole mouths near the player.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Game} game
 * @param {Vec} near
 */
export function drawLabels(ctx, game, near) {
    ctx.save();
    ctx.textAlign = 'center';
    const close = (/** @type {Vec} */ at, /** @type {number} */ reach) => Math.hypot(at.x - near.x, at.y - near.y) < LABEL_RANGE + reach;
    for (const body of game.bodies) {
        if (close(body, body.radius)) {
            label(ctx, body.x, body.y + body.radius * (body.type === 'star' ? 1.5 : 1.2) + 16, body.name, bodyLabel(body));
        }
    }
    for (const bh of game.blackHoles) {
        if (close(bh, bh.diskOuter)) {
            label(ctx, bh.x, bh.y + bh.diskOuter + 16, bh.name, `${Math.round(bh.mass)} SOLAR MASSES`);
        }
    }
    for (const wh of game.wormholes) {
        if (close(wh, wh.throatRadius)) {
            label(ctx, wh.x, wh.y + wh.throatRadius * 2.2 + 16, wh.name, 'ELLIS WORMHOLE');
        }
    }
    ctx.restore();
}

/**
 * The path the ship would follow with its engines off, a thin solid line coloured by how it ends and labelled at its
 * end if it ends badly (shot paths, by contrast, are fine dots), with its periapsis and apoapsis, and
 * the horizon, photon sphere and innermost stable orbit of a black hole that dominates.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Nav} nav
 * @param {Vec} ship
 */
export function drawNavigation(ctx, nav, ship) {
    ctx.save();
    if (nav.blackHole) {
        const bh = nav.blackHole;
        ctx.setLineDash([3, 6]);
        ctx.lineWidth = 1;
        ctx.font = `9px ${FONT}`;
        ctx.textAlign = 'left';
        const legendX = bh.x + bh.isco + 18;
        const legendY = bh.y - bh.isco;
        [
            [bh.isco, 'ISCO 3 rs'],
            [bh.photonSphere, 'PHOTON SPHERE 1.5 rs'],
            [bh.rs, 'EVENT HORIZON rs'],
        ].forEach(([radius, name], i) => {
            ctx.strokeStyle = MARKER_COLOR;
            ctx.setLineDash([3, 6]);
            ctx.beginPath();
            ctx.arc(bh.x, bh.y, Number(radius), 0, TAU);
            ctx.stroke();
            ctx.setLineDash([]);
            const tagY = legendY + i * 12;
            ctx.beginPath();
            ctx.moveTo(bh.x + Number(radius) * Math.SQRT1_2, bh.y - Number(radius) * Math.SQRT1_2);
            ctx.lineTo(legendX - 4, tagY - 3);
            ctx.stroke();
            ctx.fillStyle = MARKER_COLOR;
            ctx.fillText(String(name), legendX, tagY);
        });
    }

    const path = nav.trajectory;
    if (path.length > 1) {
        ctx.strokeStyle = PATH_COLORS[nav.trajectoryEnd];
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (const point of path) {
            ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
        const end = path[path.length - 1];
        ctx.fillStyle = PATH_COLORS[nav.trajectoryEnd];
        ctx.beginPath();
        ctx.arc(end.x, end.y, nav.trajectoryEnd === 'coast' ? 2 : 4, 0, TAU);
        ctx.fill();
        const ending = PATH_ENDINGS[nav.trajectoryEnd];
        if (ending) {
            ctx.font = `9px ${FONT}`;
            ctx.textAlign = 'left';
            ctx.fillText(`COAST: ${ending} IN ${(nav.trajectoryFrames / 60).toFixed(1)} s`, end.x + 8, end.y + 3);
        }
    }

    if (nav.flyby) {
        const {point, name} = nav.flyby;
        ctx.strokeStyle = 'rgba(159, 216, 192, 0.9)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 6, 0, TAU);
        ctx.moveTo(point.x - 9, point.y);
        ctx.lineTo(point.x + 9, point.y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(159, 216, 192, 0.9)';
        ctx.font = `9px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(`FLYBY ${name}`, point.x + 11, point.y - 6);
    }
    if (nav.orbit) {
        apsis(ctx, nav.orbit.periapsisPoint, 'Pe', ship);
        if (nav.orbit.apoapsisPoint) {
            apsis(ctx, nav.orbit.apoapsisPoint, 'Ap', ship);
        }
    }
    ctx.restore();
}

/**
 * What the pilot sees and feels, drawn over the screen: deep in a black hole's well the hole's shadow fills more of
 * the sky on its side while the rest is blueshifted, and a hull heating towards its melting point glows at the edges.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Nav} nav
 * @param {{width: number, height: number}} size
 * @param {Vec | null} towardsHole unit vector on screen from the ship to the dominant black hole
 */
export function drawSensations(ctx, nav, size, towardsHole) {
    const {width, height} = size;
    const shift = nav.blueshift - 1;
    if (shift > 0.005 && towardsHole) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(90, 140, 255, ${Math.min(0.35, shift * 3).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();

        const reach = Math.hypot(width, height) / 2;
        const cx = width / 2;
        const cy = height / 2;
        const shadow = ctx.createLinearGradient(
            cx + towardsHole.x * reach,
            cy + towardsHole.y * reach,
            cx - towardsHole.x * reach,
            cy - towardsHole.y * reach,
        );
        shadow.addColorStop(0, `rgba(0, 0, 0, ${Math.min(0.8, shift * 6).toFixed(3)})`);
        shadow.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = shadow;
        ctx.fillRect(0, 0, width, height);
    }

    const heat = (nav.hullKelvin / HULL_MELTING_K - HEAT_GLOW_START) * 2.5;
    if (heat > 0) {
        const glow = ctx.createRadialGradient(
            width / 2,
            height / 2,
            Math.min(width, height) * 0.3,
            width / 2,
            height / 2,
            Math.hypot(width, height) / 2,
        );
        glow.addColorStop(0, 'rgba(255, 120, 40, 0)');
        glow.addColorStop(1, `rgba(255, 110, 30, ${Math.min(0.5, heat).toFixed(3)})`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Vec} at
 * @param {string} name
 * @param {Vec} ship
 */
function apsis(ctx, at, name, ship) {
    if (Math.hypot(at.x - ship.x, at.y - ship.y) > MARKER_RANGE) {
        return;
    }
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(at.x, at.y - 5);
    ctx.lineTo(at.x + 5, at.y);
    ctx.lineTo(at.x, at.y + 5);
    ctx.lineTo(at.x - 5, at.y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(134, 239, 172, 0.8)';
    ctx.font = `9px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(name, at.x + 8, at.y + 3);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {string} name
 * @param {string} kind
 */
function label(ctx, x, y, name, kind) {
    ctx.fillStyle = LABEL_COLOR;
    ctx.font = `10px ${FONT}`;
    ctx.fillText(name, x, y);
    ctx.fillStyle = CLASS_COLOR;
    ctx.font = `8px ${FONT}`;
    ctx.fillText(kind, x, y + 11);
}
