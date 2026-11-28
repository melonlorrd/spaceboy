// Visual and audio side effects: particles, explosions in vacuum, floating text and queued sound cues.

import {blackbodyColor} from './blackbody.js';
import {gravityAt} from './gravity.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Particle} Particle
 * @typedef {import('../types.js').SoundName} SoundName
 */

/** Text colours: plain information, a gain such as a bounty, and something going wrong. */
export const TEXT_INFO = '#cfe3d8';
export const TEXT_GAIN = '#e8d9a8';
export const TEXT_ALERT = '#ff9b8a';

const TEXT_LIFE = 50;
const TEXT_RISE = -1.2;
const SPARK_FRICTION = 0.95;
const EXHAUST_DECAY = 0.88;
const GAS_COLOR = 'rgba(214, 222, 230, 1)';
/** Hot debris cools by radiation; this is the fraction of its temperature above space it keeps each frame. */
const FRAGMENT_COOLING = 0.975;
/** Below this a fragment no longer glows visibly and is drawn as dark rock or metal. */
export const FRAGMENT_GLOW_K = 800;
const MAX_PARTICLES = 900;

/**
 * Bursts particles out of a point in random directions.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {number} amount
 * @param {number} speed
 * @param {boolean} [spark] sparks are smaller and slow down; puffs keep drifting
 */
export function burst(game, x, y, color, amount, speed, spark = false) {
    const rng = game.rng;
    for (let i = 0; i < amount; i++) {
        const angle = rng() * Math.PI * 2;
        const vx = Math.cos(angle) * speed * rng();
        const vy = Math.sin(angle) * speed * rng();
        const life = 15 + rng() * 20;
        const size = spark ? rng() * 2 + 1 : rng() * 4 + 2;
        add(game, {kind: spark ? 'spark' : 'puff', x, y, px: x, py: y, vx, vy, life, maxLife: life, size, color, temperature: 0});
    }
}

/**
 * An explosion in vacuum: a brief flash, a shell of hot fragments that keep the wreck's velocity and cool from white
 * through orange to dark, and a gas cloud that thins as it expands. There is no air, so no fireball and no smoke.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} vx
 * @param {number} vy
 * @param {number} scale 1 for a ship, larger for torpedoes and bombs, smaller for rocks
 */
export function explode(game, x, y, vx, vy, scale) {
    const rng = game.rng;
    add(game, {kind: 'flash', x, y, px: x, py: y, vx, vy, life: 7, maxLife: 7, size: 34 * scale, color: '#ffffff', temperature: 0});
    const gas = Math.round(6 * scale);
    for (let i = 0; i < gas; i++) {
        const angle = rng() * Math.PI * 2;
        const speed = (0.6 + rng() * 1.2) * scale;
        const life = 45 + rng() * 30;
        add(game, {
            kind: 'gas',
            x,
            y,
            px: x,
            py: y,
            vx: vx + Math.cos(angle) * speed,
            vy: vy + Math.sin(angle) * speed,
            life,
            maxLife: life,
            size: (8 + rng() * 10) * scale,
            color: GAS_COLOR,
            temperature: 0,
        });
    }
    const fragments = Math.round(22 * scale);
    for (let i = 0; i < fragments; i++) {
        const angle = rng() * Math.PI * 2;
        const speed = (1.5 + rng() * 4.5) * Math.sqrt(scale);
        const temperature = 2600 + rng() * 2400;
        const life = 70 + rng() * 80;
        add(game, {
            kind: 'fragment',
            x,
            y,
            px: x,
            py: y,
            vx: vx + Math.cos(angle) * speed,
            vy: vy + Math.sin(angle) * speed,
            life,
            maxLife: life,
            size: 0.8 + rng() * 1.8,
            color: blackbodyColor(temperature),
            temperature,
        });
    }
}

/**
 * Emits exhaust from an engine at (x, y) along angle. The cruise drive is a faint violet plasma; the afterburner is a
 * bright torch.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} angle direction the exhaust leaves in
 * @param {boolean} boosting
 * @param {number} amount
 */
export function exhaust(game, x, y, angle, boosting, amount) {
    const rng = game.rng;
    for (let i = 0; i < amount; i++) {
        const spread = (rng() - 0.5) * (boosting ? 0.16 : 0.1);
        const speed = (boosting ? 14 : 9) + rng() * 6;
        const life = boosting ? 12 + rng() * 8 : 8 + rng() * 5;
        add(game, {
            kind: 'exhaust',
            x,
            y,
            px: x,
            py: y,
            vx: Math.cos(angle + spread) * speed,
            vy: Math.sin(angle + spread) * speed,
            life,
            maxLife: life,
            size: (boosting ? 2.2 : 1.4) + rng() * 0.6,
            color: boosting ? '#fff1d6' : '#a9b8ff',
            temperature: 0,
        });
    }
}

/**
 * A small white puff of cold gas from a reaction control thruster at (x, y), leaving along angle.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} angle
 * @param {number} vx velocity of the ship it comes from
 * @param {number} vy
 */
export function rcsPuff(game, x, y, angle, vx, vy) {
    const rng = game.rng;
    const speed = 2.5 + rng() * 1.5;
    const life = 10 + rng() * 8;
    add(game, {
        kind: 'puff',
        x,
        y,
        px: x,
        py: y,
        vx: vx + Math.cos(angle + (rng() - 0.5) * 0.5) * speed,
        vy: vy + Math.sin(angle + (rng() - 0.5) * 0.5) * speed,
        life,
        maxLife: life,
        size: 1 + rng() * 1.2,
        color: GAS_COLOR,
        temperature: 0,
    });
}

/**
 * A point defense tracer from (x0, y0) to (x1, y1), visible for a few frames.
 * @param {Game} game
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 */
export function tracer(game, x0, y0, x1, y1) {
    add(game, {kind: 'tracer', x: x1, y: y1, px: x0, py: y0, vx: 0, vy: 0, life: 4, maxLife: 4, size: 1, color: '#ffe3a3', temperature: 0});
}

/**
 * Matter torn apart at a black hole's horizon.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function tidalDisruption(game, x, y) {
    burst(game, x, y, '#ffffff', 25, 7, true);
    explode(game, x, y, 0, 0, 0.6);
}

/**
 * Moves every particle. Fragments fall under gravity and cool; gas, puffs and flashes drift.
 * @param {Game} game
 * @param {number} dt
 */
export function updateParticles(game, dt) {
    for (const p of game.particles) {
        p.px = p.x;
        p.py = p.y;
        if (p.kind === 'fragment') {
            const g = gravityAt(game, p.x, p.y, p.vx, p.vy);
            p.vx += g.x * dt;
            p.vy += g.y * dt;
            p.temperature *= FRAGMENT_COOLING ** dt;
            if (p.temperature > FRAGMENT_GLOW_K) {
                p.color = blackbodyColor(p.temperature);
            }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark' || p.kind === 'exhaust') {
            const decay = (p.kind === 'spark' ? SPARK_FRICTION : EXHAUST_DECAY) ** dt;
            p.vx *= decay;
            p.vy *= decay;
        }
        p.life -= dt;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
}

/**
 * Shows rising text that fades out, such as a bounty or a warning.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {string} text
 * @param {string} [color]
 * @param {number} [size]
 */
export function floatText(game, x, y, text, color = TEXT_INFO, size = 12) {
    game.texts.push({x, y, text, color, size, vy: TEXT_RISE, life: TEXT_LIFE, maxLife: TEXT_LIFE});
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateTexts(game, dt) {
    for (const t of game.texts) {
        t.y += t.vy * dt;
        t.life -= dt;
    }
    game.texts = game.texts.filter((t) => t.life > 0);
}

/**
 * @param {Game} game
 * @param {SoundName} name
 * @param {string} [variant]
 */
export function playSound(game, name, variant = '') {
    game.sounds.push({name, variant});
}

/**
 * Adds a particle, dropping the oldest once there are too many so a big fight cannot stall the frame.
 * @param {Game} game
 * @param {Particle} p
 */
function add(game, p) {
    if (game.particles.length >= MAX_PARTICLES) {
        game.particles.shift();
    }
    game.particles.push(p);
}
