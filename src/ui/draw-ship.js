// Drawing Spaceboy and the enemy spacemen as suited astronauts seen from above: helmet and visor, suit, arms
// holding the gun, and a jetpack with its thrusters and fold-out radiator fins, lit by the nearest star, with the
// jetpack's glow and plume, scorch marks from damage, and the gun.

import {blackbodyColor} from '../core/blackbody.js';
import {exposureFor} from '../core/surfaces.js';

/**
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Light} Light
 * @typedef {import('./sprites.js').Sprites} Sprites
 * @typedef {import('./sprites.js').Surface} Surface
 * @typedef {'player' | import('../types.js').AiClass} Design
 * @typedef {{suit: string, fold: string, pack: string, visor: [string, string], helmet: string, glove: string, bulk: number}} Suit
 */

const TAU = Math.PI * 2;
const SPRITE = 84;
const LIGHT_STEPS = 16;
const STRETCH_VISIBLE = 1.05;
/** However dark the place, the camera's exposure keeps a suited figure readable against black space. */
const MAX_DARKNESS = 0.55;
const DARK_METAL = '#3d4147';
const RADIATOR = '#2f343a';
const RADIATOR_RIB = 'rgba(150, 160, 170, 0.25)';
/**
 * Each suit: fabric, fold shadows, jetpack, visor (two gradient stops), helmet shell, gloves, and how broad in the
 * shoulders. Spaceboy wears a white EVA suit with a gold sun visor; the mercenaries wear worn or armoured suits.
 * @type {Record<Design, Suit>}
 */
const SUITS = {
    player: {
        suit: '#e6e8ea',
        fold: 'rgba(120, 128, 138, 0.35)',
        pack: '#cfd3d7',
        visor: ['#8a6a1e', '#f2d77c'],
        helmet: '#f1f2f3',
        glove: '#9aa0a6',
        bulk: 1,
    },
    grunt: {
        suit: '#b3ab92',
        fold: 'rgba(80, 72, 52, 0.4)',
        pack: '#8f8a78',
        visor: ['#1b1f24', '#5d6670'],
        helmet: '#c4bda6',
        glove: '#5c5a52',
        bulk: 0.9,
    },
    assault: {
        suit: '#5a5e64',
        fold: 'rgba(20, 22, 26, 0.45)',
        pack: '#45494f',
        visor: ['#3a0e0c', '#b4483a'],
        helmet: '#6b7078',
        glove: '#2c2f33',
        bulk: 1.2,
    },
    sniper: {
        suit: '#8e98a2',
        fold: 'rgba(40, 46, 54, 0.4)',
        pack: '#6e7780',
        visor: ['#0f2a2c', '#4fa7a0'],
        helmet: '#a2abb4',
        glove: '#3d4147',
        bulk: 0.85,
    },
};
/** Where each jetpack's nozzles sit, in px behind the centre, and how far apart. */
/** @type {Record<Design, {x: number, width: number}>} */
const ENGINES = {player: {x: -23, width: 4}, grunt: {x: -20, width: 3.5}, assault: {x: -24, width: 5}, sniper: {x: -21, width: 3.5}};
/** Scorch marks appear one by one as the suit takes damage. */
const SCORCH = [
    [-4, -9, 2.5],
    [-14, 6, 3],
    [-6, 8, 2.5],
    [-16, -5, 2.5],
    [6, 12, 2],
    [-2, 0, 2],
];

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {Light} light starlight where the ship is
 * @param {Sprites} sprites
 * @param {number} timeMs drives the engine flicker
 */
export function drawShip(ctx, ship, light, sprites, timeMs) {
    if (ship.hp <= 0) {
        return;
    }
    const design = ship.isPlayer ? 'player' : ship.aiClass;
    ctx.save();
    ctx.translate(ship.x + ship.w / 2, ship.y + ship.h / 2);
    if (ship.stretch && ship.stretch.ratio > STRETCH_VISIBLE) {
        ctx.rotate(ship.stretch.angle);
        ctx.scale(ship.stretch.ratio, 1 / Math.sqrt(ship.stretch.ratio));
        ctx.rotate(-ship.stretch.angle);
    }
    ctx.rotate(ship.aimAngle);

    drawPlume(ctx, ship, design, timeMs);
    const step = Math.round(((light.angle - ship.aimAngle) / TAU) * LIGHT_STEPS);
    const bin = ((step % LIGHT_STEPS) + LIGHT_STEPS) % LIGHT_STEPS;
    const hull = sprites.get(`ship:${design}:${ship.color}:${ship.radiators}`, String(bin), SPRITE, SPRITE, (s) =>
        paintHull(s, design, ship.color, ship.radiators, (bin / LIGHT_STEPS) * TAU),
    );
    ctx.drawImage(hull.canvas, -SPRITE / 2, -SPRITE / 2);
    const darkness = Math.max(0, Math.min(MAX_DARKNESS, 1 - exposureFor(light.intensity)));
    if (darkness > 0.02) {
        overlay(ctx, sprites, design, ship.radiators, '#000000', darkness);
    }
    drawEngineGlow(ctx, ship, design);
    drawScorch(ctx, ship);
    drawGun(ctx, ship);
    if (ship.flashTimer > 0) {
        overlay(ctx, sprites, design, ship.radiators, '#ffffff', 0.3);
    }
    if (ship.deflector && ship.deflectorTimer > 0) {
        ctx.strokeStyle = 'rgba(170, 205, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, TAU);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * The emissive parts of a ship for the bloom pass: a hot engine bell and the afterburner torch.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 */
export function drawShipGlow(ctx, ship) {
    if (ship.hp <= 0 || (ship.engineHeat < 0.2 && !ship.boosting)) {
        return;
    }
    const engine = ENGINES[ship.isPlayer ? 'player' : ship.aiClass];
    const x = ship.x + ship.w / 2 + Math.cos(ship.aimAngle) * engine.x;
    const y = ship.y + ship.h / 2 + Math.sin(ship.aimAngle) * engine.x;
    ctx.fillStyle = ship.boosting ? 'rgba(255, 236, 200, 0.9)' : blackbodyColor(900 + ship.engineHeat * 1500, ship.engineHeat * 0.6);
    ctx.beginPath();
    ctx.arc(x, y, ship.boosting ? 9 : engine.width, 0, TAU);
    ctx.fill();
}

/**
 * Bakes a design's hull lit from local angle light: parts first, then the shading laid over the hull only.
 * @param {Surface} s
 * @param {Design} design
 * @param {string} stripe
 * @param {boolean} radiators
 * @param {number} light
 */
function paintHull(s, design, stripe, radiators, light) {
    const ctx = s.ctx;
    ctx.save();
    ctx.translate(SPRITE / 2, SPRITE / 2);
    paintParts(ctx, design, stripe, radiators);
    ctx.globalCompositeOperation = 'source-atop';
    const lx = Math.cos(light) * 26;
    const ly = Math.sin(light) * 26;
    const shade = ctx.createLinearGradient(lx, ly, -lx, -ly);
    shade.addColorStop(0, 'rgba(255, 250, 240, 0.16)');
    shade.addColorStop(0.42, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(0.58, 'rgba(0, 0, 0, 0.5)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
    ctx.fillStyle = shade;
    ctx.fillRect(-SPRITE / 2, -SPRITE / 2, SPRITE, SPRITE);
    ctx.restore();
}

/**
 * Lays a one-colour copy of the hull over it: black to darken a ship little light reaches, white for a hit flash.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Sprites} sprites
 * @param {Design} design
 * @param {boolean} radiators
 * @param {string} color
 * @param {number} alpha
 */
function overlay(ctx, sprites, design, radiators, color, alpha) {
    const shape = sprites.get(`ship:${design}:${radiators}:${color}`, '', SPRITE, SPRITE, (s) => {
        s.ctx.save();
        s.ctx.translate(SPRITE / 2, SPRITE / 2);
        paintParts(s.ctx, design, color, radiators);
        s.ctx.globalCompositeOperation = 'source-atop';
        s.ctx.fillStyle = color;
        s.ctx.fillRect(-SPRITE / 2, -SPRITE / 2, SPRITE, SPRITE);
        s.ctx.restore();
    });
    ctx.globalAlpha = alpha;
    ctx.drawImage(shape.canvas, -SPRITE / 2, -SPRITE / 2);
    ctx.globalAlpha = 1;
}

/**
 * An astronaut seen from above, facing +x: jetpack behind, shoulders and arms reaching forward to the gun, and the
 * helmet with its visor. Radiator fins fold out from the jetpack's sides when deployed.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Design} design
 * @param {string} stripe
 * @param {boolean} radiators
 */
function paintParts(ctx, design, stripe, radiators) {
    const look = SUITS[design];
    const b = look.bulk;
    const engine = ENGINES[design];
    radiatorFins(ctx, -19, 9, 11 * b, radiators ? 13 : 0);
    jetpack(ctx, look, engine, b, design === 'sniper');
    arm(ctx, look, -1, -14 * b, -9 * b);
    arm(ctx, look, -1, 9 * b, 14 * b);
    ctx.fillStyle = look.suit;
    roundRect(ctx, -11, -15 * b, 15, 30 * b, 6);
    ctx.fill();
    ctx.strokeStyle = look.fold;
    ctx.lineWidth = 0.8;
    for (const y of [-9, -3, 3, 9]) {
        ctx.beginPath();
        ctx.moveTo(-9, y * b);
        ctx.quadraticCurveTo(-4, y * b + 1.5, 2, y * b);
        ctx.stroke();
    }
    if (design === 'assault') {
        ctx.fillStyle = 'rgba(30, 32, 36, 0.6)';
        roundRect(ctx, -9, -17 * b, 10, 6, 2);
        ctx.fill();
        roundRect(ctx, -9, 11 * b, 10, 6, 2);
        ctx.fill();
    }
    ctx.fillStyle = stripe;
    ctx.fillRect(-7, -15 * b, 3, 4);
    helmet(ctx, look, design === 'sniper');
}

/**
 * The life support pack and maneuvering unit on the back, with its thruster blocks at the corners.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Suit} look
 * @param {{x: number, width: number}} engine
 * @param {number} b
 * @param {boolean} antenna
 */
function jetpack(ctx, look, engine, b, antenna) {
    ctx.fillStyle = look.pack;
    roundRect(ctx, engine.x + 3, -12 * b, 12, 24 * b, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 44, 50, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(engine.x + 5, -9 * b, 8, 18 * b);
    ctx.fillStyle = DARK_METAL;
    for (const side of [-1, 1]) {
        ctx.fillRect(engine.x + 1, side * engine.width * 2 - 1.5, 3, 3);
        ctx.fillRect(engine.x + 12, side * 13 * b - 1.2, 2.4, 2.4);
    }
    if (antenna) {
        ctx.strokeStyle = DARK_METAL;
        ctx.beginPath();
        ctx.moveTo(engine.x + 6, -10);
        ctx.lineTo(engine.x - 4, -16);
        ctx.stroke();
    }
}

/**
 * An arm from the shoulder forward to a gloved hand on the gun.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Suit} look
 * @param {number} x
 * @param {number} y0
 * @param {number} y1
 */
function arm(ctx, look, x, y0, y1) {
    const width = Math.abs(y1 - y0);
    const top = Math.min(y0, y1);
    ctx.fillStyle = look.suit;
    roundRect(ctx, x, top, 15, width, width / 2);
    ctx.fill();
    ctx.strokeStyle = look.fold;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + 7, top + 0.5);
    ctx.lineTo(x + 7, top + width - 0.5);
    ctx.stroke();
    ctx.fillStyle = look.glove;
    roundRect(ctx, x + 12, top + 0.5, 5, width - 1, 2);
    ctx.fill();
}

/**
 * The helmet shell and its visor: a sun visor that reflects like gold leaf for Spaceboy, tinted glass for the rest.
 * The sniper's is a narrow slit.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Suit} look
 * @param {boolean} slit
 */
function helmet(ctx, look, slit) {
    ctx.fillStyle = look.helmet;
    ctx.beginPath();
    ctx.arc(1, 0, 9.5, 0, TAU);
    ctx.fill();
    const visor = ctx.createLinearGradient(2, -7, 9, 6);
    visor.addColorStop(0, look.visor[0]);
    visor.addColorStop(0.55, look.visor[1]);
    visor.addColorStop(1, look.visor[0]);
    ctx.fillStyle = visor;
    ctx.beginPath();
    if (slit) {
        ctx.ellipse(6, 0, 3, 6, 0, -Math.PI / 2, Math.PI / 2);
    } else {
        ctx.arc(2, 0, 7.5, -Math.PI / 2 + 0.25, Math.PI / 2 - 0.25);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(6.5, -3, 1.6, 0.8, -0.6, 0, TAU);
    ctx.fill();
}

/**
 * Radiator fins folding out from both sides of the jetpack, reach px long; nothing shows while stowed.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} length
 * @param {number} from
 * @param {number} reach
 */
function radiatorFins(ctx, x, length, from, reach) {
    if (reach <= 0) {
        return;
    }
    for (const side of [-1, 1]) {
        const y0 = side * from;
        const y1 = side * (from + reach);
        ctx.fillStyle = RADIATOR;
        ctx.fillRect(x, Math.min(y0, y1), length, Math.abs(y1 - y0));
        ctx.strokeStyle = RADIATOR_RIB;
        ctx.lineWidth = 0.5;
        for (let px = x + 1.5; px < x + length; px += 2) {
            ctx.beginPath();
            ctx.moveTo(px, y0);
            ctx.lineTo(px, y1);
            ctx.stroke();
        }
    }
}

/**
 * The exhaust behind the jetpack: a faint violet glow on the cruise drive, a bright torch on the afterburner.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {Design} design
 * @param {number} timeMs
 */
function drawPlume(ctx, ship, design, timeMs) {
    const main = Math.min(1.7, ship.burn.main);
    if (main < 0.05) {
        return;
    }
    const engine = ENGINES[design];
    const flicker = 0.92 + 0.08 * Math.sin(timeMs * 0.05);
    const length = (ship.boosting ? 46 : 22 * main) * flicker;
    const width = engine.width * (ship.boosting ? 1.3 : 1);
    const plume = ctx.createLinearGradient(engine.x, 0, engine.x - length, 0);
    if (ship.boosting) {
        plume.addColorStop(0, 'rgba(255, 248, 230, 0.95)');
        plume.addColorStop(0.3, 'rgba(255, 214, 160, 0.55)');
        plume.addColorStop(1, 'rgba(255, 170, 90, 0)');
    } else {
        plume.addColorStop(0, `rgba(190, 180, 255, ${(0.45 * Math.min(1, main)).toFixed(3)})`);
        plume.addColorStop(1, 'rgba(120, 110, 255, 0)');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(engine.x, -width);
    ctx.lineTo(engine.x - length, -width * 0.3);
    ctx.lineTo(engine.x - length, width * 0.3);
    ctx.lineTo(engine.x, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

/**
 * The jetpack nozzles glowing at the temperature they have reached.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {Design} design
 */
function drawEngineGlow(ctx, ship, design) {
    if (ship.engineHeat < 0.05) {
        return;
    }
    const engine = ENGINES[design];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = blackbodyColor(800 + ship.engineHeat * 1600, Math.min(1, ship.engineHeat * 1.2));
    ctx.fillRect(engine.x - 0.8, -engine.width + 0.8, 1.8, engine.width * 2 - 1.6);
    ctx.restore();
}

/**
 * Burn marks on the hull, more of them the more damaged it is.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 */
function drawScorch(ctx, ship) {
    const marks = Math.floor((1 - Math.max(0, ship.hp / ship.maxHp)) * SCORCH.length);
    ctx.fillStyle = 'rgba(18, 14, 12, 0.6)';
    for (const [x, y, r] of SCORCH.slice(0, marks)) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
    }
}

/**
 * The weapon on its nose mount; the laser's lens glows while it fires.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 */
function drawGun(ctx, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    ctx.fillStyle = DARK_METAL;
    if (weapon === 'pistol') {
        ctx.fillRect(16, -1.5, 9, 3);
    } else if (weapon === 'smg') {
        ctx.fillRect(16, -2.5, 8, 2);
        ctx.fillRect(16, 0.5, 8, 2);
    } else if (weapon === 'laser') {
        ctx.fillRect(16, -2, 10, 4);
        ctx.fillStyle = ship.beam ? '#fff4f0' : '#4a1d1d';
        ctx.fillRect(25, -1.2, 1.6, 2.4);
    } else if (weapon === 'torpedo') {
        ctx.fillRect(14, -4, 10, 8);
        ctx.fillStyle = '#9aa0a8';
        ctx.fillRect(22, -2, 3, 4);
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}
