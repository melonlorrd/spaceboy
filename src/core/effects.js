// Visual and audio side effects: particles, floating combat text and queued sound cues.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').SoundName} SoundName
 */

const TEXT_LIFE = 50;
const TEXT_RISE = -1.2;
const SPARK_FRICTION = 0.95;
const EXHAUST_DECAY = 0.88;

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
        game.particles.push({kind: spark ? 'spark' : 'puff', x, y, px: x, py: y, vx, vy, life, maxLife: life, size, color});
    }
}

/**
 * Emits plasma streaks from a thruster ring, mostly along thrustAngle.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 * @param {number} thrustAngle
 * @param {boolean} boosting
 * @param {number} amount
 */
export function exhaust(game, x, y, thrustAngle, boosting, amount) {
    const rng = game.rng;
    for (let i = 0; i < amount; i++) {
        const spread = (rng() - 0.5) * (boosting ? 0.22 : 0.14);
        const speed = (boosting ? 14 : 9) + rng() * 6;
        const life = boosting ? 14 + rng() * 8 : 10 + rng() * 6;
        game.particles.push({
            kind: 'exhaust',
            x,
            y,
            px: x,
            py: y,
            vx: Math.cos(thrustAngle + spread) * speed,
            vy: Math.sin(thrustAngle + spread) * speed,
            life,
            maxLife: life,
            size: (boosting ? 2.2 : 1.6) + rng() * 0.6,
            color: boosting ? '#f59e0b' : '#38bdf8',
        });
    }
}

/**
 * Matter torn apart at a black hole's horizon.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function tidalDisruption(game, x, y) {
    burst(game, x, y, '#ffffff', 25, 7, true);
    burst(game, x, y, '#f59e0b', 20, 5);
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateParticles(game, dt) {
    for (const p of game.particles) {
        p.px = p.x;
        p.py = p.y;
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
export function floatText(game, x, y, text, color = '#f1c40f', size = 14) {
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
