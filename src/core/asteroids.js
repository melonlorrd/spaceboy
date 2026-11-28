// Asteroids in free fall: shape generation, damage, shattering, tides and what they crash into.

import {randomCrateKind, spawnCrate} from './crates.js';
import {burst, explode, floatText, playSound, TEXT_GAIN, tidalDisruption} from './effects.js';
import {tidalGradient} from './gravity.js';
import {moveFreely} from './motion.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').AsteroidKind} AsteroidKind
 * @typedef {import('../types.js').Rng} Rng
 */

const SHATTER_RADIUS = 24;
const CHILD_SCALE = 0.52;
const CRATE_DROP_CHANCE = 0.28;
const BOUNTY_PER_HP = 8;
const MAX_STRETCH = 3.6;
const VISIBLE_STRAIN = 0.05;
const STRAIN_PER_STRETCH = 1;
const HOT_STRETCH = 1.6;
/** Metal-rich asteroids are worth more to a prospector. */
/** @type {Record<AsteroidKind, number>} */
const BOUNTY_FACTOR = {C: 1, S: 1, M: 2};
/** Dust colours of each composition: dark carbon, grey-brown silicate, grey metal. */
/** @type {Record<AsteroidKind, string>} */
const DUST = {C: '#4a4642', S: '#7a7064', M: '#8c8f94'};

/**
 * The composition for a roll in [0, 1): three in four asteroids are dark C-types, most of the rest S-types.
 * @param {number} roll
 * @returns {AsteroidKind}
 */
export function asteroidKind(roll) {
    if (roll < 0.75) {
        return 'C';
    }
    return roll < 0.92 ? 'S' : 'M';
}

/**
 * Builds an asteroid with an irregular outline and craters.
 * @param {Rng} rng
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} vx
 * @param {number} vy
 * @param {string | null} [id] stable ids let destroyed sector asteroids stay destroyed
 * @returns {Asteroid}
 */
export function createAsteroid(rng, x, y, radius, vx, vy, id = null) {
    const hp = Math.round(radius * 2.5);
    return {
        id: id ?? `ast_${Math.round(x)}_${Math.round(y)}`,
        kind: asteroidKind(rng()),
        x,
        y,
        radius,
        vx,
        vy,
        angle: rng() * Math.PI * 2,
        vRot: (rng() - 0.5) * 0.015,
        hp,
        maxHp: hp,
        dead: false,
        vertices: outline(rng, radius),
        craters: craters(rng, radius),
        stretch: null,
        throat: null,
    };
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} amount
 * @param {number} hitX
 * @param {number} hitY
 */
export function damageAsteroid(game, ast, amount, hitX, hitY) {
    ast.hp -= amount;
    burst(game, hitX || ast.x, hitY || ast.y, DUST[ast.kind], 4, 3);
    if (ast.hp > 0 || ast.dead) {
        return;
    }
    destroy(game, ast);
    burst(game, ast.x, ast.y, DUST[ast.kind], 18, 3);
    explode(game, ast.x, ast.y, ast.vx, ast.vy, 0.4);
    playSound(game, 'explosion');
    if (ast.radius > SHATTER_RADIUS) {
        shatter(game, ast);
    }
    dropLoot(game, ast);
}

/**
 * @param {Game} game
 * @param {number} dt
 */
export function updateAsteroids(game, dt) {
    for (const ast of [...game.asteroids]) {
        updateAsteroid(game, ast, dt);
    }
    game.asteroids = game.asteroids.filter((a) => !a.dead);
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function updateAsteroid(game, ast, dt) {
    ast.angle += ast.vRot * dt;
    const {captured} = moveFreely(game, ast, dt);
    if (captured) {
        destroy(game, ast);
        tidalDisruption(game, ast.x, ast.y);
        return;
    }
    const tide = tidalGradient(game, ast.x, ast.y);
    const strain = tide.gradient * ast.radius * 2;
    ast.stretch = strain > VISIBLE_STRAIN ? {ratio: Math.min(MAX_STRETCH, 1 + strain / STRAIN_PER_STRETCH), angle: tide.angle} : null;
    if (ast.stretch && ast.stretch.ratio > HOT_STRETCH && game.rng() < 0.35) {
        burst(game, ast.x, ast.y, '#f59e0b', 1, 2);
    }
    for (const body of game.bodies) {
        if (Math.hypot(body.x - ast.x, body.y - ast.y) <= body.radius + ast.radius) {
            destroy(game, ast);
            if (body.type === 'star') {
                explode(game, ast.x, ast.y, ast.vx, ast.vy, 0.5);
            } else {
                burst(game, ast.x, ast.y, DUST[ast.kind], 14, 4);
            }
            return;
        }
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 */
function destroy(game, ast) {
    ast.dead = true;
    game.destroyedAsteroids.add(ast.id);
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 */
function shatter(game, ast) {
    const childR = ast.radius * CHILD_SCALE;
    for (let i = 0; i < 2; i++) {
        const angle = (i / 2) * Math.PI * 2 + game.rng();
        const child = createAsteroid(
            game.rng,
            ast.x + Math.cos(angle) * (childR + 5),
            ast.y + Math.sin(angle) * (childR + 5),
            childR,
            ast.vx + Math.cos(angle) * 1.5,
            ast.vy + Math.sin(angle) * 1.5,
        );
        child.kind = ast.kind;
        game.asteroids.push(child);
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 */
function dropLoot(game, ast) {
    if (game.rng() < CRATE_DROP_CHANCE) {
        spawnCrate(game, ast.x - 10, ast.y - 10, randomCrateKind(game.rng), ast.vx, ast.vy);
        return;
    }
    const bounty = Math.round(ast.maxHp * BOUNTY_PER_HP * BOUNTY_FACTOR[ast.kind]);
    game.score += bounty;
    floatText(game, ast.x, ast.y, `+${bounty} W$`, TEXT_GAIN);
}

/**
 * @param {Rng} rng
 * @param {number} radius
 */
function outline(rng, radius) {
    const count = 8 + Math.floor(rng() * 4);
    const vertices = [];
    for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const r = radius * (0.8 + rng() * 0.4);
        vertices.push({x: Math.cos(theta) * r, y: Math.sin(theta) * r});
    }
    return vertices;
}

/**
 * @param {Rng} rng
 * @param {number} radius
 */
function craters(rng, radius) {
    const list = [];
    for (let i = 0; i < Math.floor(radius / 10); i++) {
        const angle = rng() * Math.PI * 2;
        const dist = rng() * radius * 0.55;
        list.push({x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, r: 3 + rng() * (radius * 0.22)});
    }
    return list;
}
