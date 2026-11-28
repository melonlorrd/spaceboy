// Asteroids in free fall: shape generation, damage, shattering, tides, Roche breakup into rubble and dust, boiling
// away near stars, and what they crash into.

import {randomCrateKind, spawnCrate} from './crates.js';
import {burst, explode, floatText, playSound, TEXT_GAIN, tidalDisruption} from './effects.js';
import {tidalGradient} from './gravity.js';
import {environmentKelvin, starlight} from './light.js';
import {moveFreely} from './motion.js';
import {rocheLimit} from './roche.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').AsteroidKind} AsteroidKind
 * @typedef {import('../types.js').Rng} Rng
 * @typedef {import('../types.js').Body} Body
 * @typedef {import('../types.js').BlackHole} BlackHole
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
/** Rock warms or cools towards its surroundings at this fraction of the difference per frame: slower than a hull. */
const ROCK_HEATING = 0.02;
/** Above this rock boils off, losing radius faster the hotter it gets; below MIN_RADIUS nothing is left. */
export const ABLATION_K = 1800;
const ABLATION_RATE = 0.05;
const MIN_RADIUS = 4;
/** Frames a rubble pile holds together inside a Roche limit before it comes apart. */
export const BREAKUP_FRAMES = 40;
/** Rubble this small comes apart into dust rather than smaller rocks. */
export const RUBBLE_RADIUS = 9;
const RUBBLE_PIECES = 3;
const RUBBLE_SCALE = 0.55;
const DUST_PER_RUBBLE = 6;
/** Dust in the scene beyond this is dropped, oldest first. */
const MAX_DEBRIS = 700;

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
        temp: 0,
        breakup: 0,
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
    heat(game, ast, dt);
    if (ast.dead) {
        return;
    }
    pullApart(game, ast, dt);
    if (ast.dead) {
        return;
    }
    for (const body of game.bodies) {
        if (Math.hypot(body.x - ast.x, body.y - ast.y) <= body.radius + ast.radius) {
            destroy(game, ast);
            if (body.type === 'star') {
                explode(game, ast.x, ast.y, ast.vx, ast.vy, Math.max(0.5, ast.radius / 20));
            } else {
                burst(game, ast.x, ast.y, DUST[ast.kind], 14, 4);
                scatterDust(game, ast, {x: 0, y: 0}, DUST_PER_RUBBLE * 2);
            }
            return;
        }
    }
}

/**
 * Rock near a star warms towards the temperature starlight holds it at. Above the boiling point its surface boils
 * off into a glowing tail pointing away from the star, and it shrinks until nothing is left.
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function heat(game, ast, dt) {
    const env = environmentKelvin(game, ast.x, ast.y);
    ast.temp += (env - ast.temp) * Math.min(1, ROCK_HEATING * dt);
    if (ast.temp <= ABLATION_K) {
        return;
    }
    const loss = ABLATION_RATE * ((ast.temp / ABLATION_K) ** 4 - 1) * dt;
    shrink(ast, Math.max(0, ast.radius - loss));
    const away = starlight(game, ast.x, ast.y).angle + Math.PI;
    if (game.rng() < Math.min(1, loss * 4)) {
        const speed = 2 + game.rng() * 3;
        game.particles.push({
            kind: 'gas',
            x: ast.x + Math.cos(away) * ast.radius,
            y: ast.y + Math.sin(away) * ast.radius,
            px: ast.x,
            py: ast.y,
            vx: ast.vx + Math.cos(away) * speed,
            vy: ast.vy + Math.sin(away) * speed,
            life: 60,
            maxLife: 60,
            size: ast.radius * 0.6,
            color: 'rgba(255, 210, 160, 1)',
            temperature: ast.temp,
        });
    }
    if (ast.radius < MIN_RADIUS) {
        destroy(game, ast);
        burst(game, ast.x, ast.y, '#ffd8a8', 10, 3, true);
    }
}

/**
 * Inside a Roche limit a rubble pile cannot hold itself together: after a moment it comes apart into smaller rocks
 * strung out along the tide, and small enough rubble into a stream of dust that keeps orbiting.
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function pullApart(game, ast, dt) {
    const mass = deepestRoche(game, ast);
    if (!mass) {
        ast.breakup = Math.max(0, ast.breakup - dt);
        return;
    }
    ast.breakup += dt;
    if (ast.breakup < BREAKUP_FRAMES) {
        return;
    }
    const dist = Math.hypot(ast.x - mass.x, ast.y - mass.y) || 1;
    const along = {x: (ast.x - mass.x) / dist, y: (ast.y - mass.y) / dist};
    destroy(game, ast);
    if (ast.radius <= RUBBLE_RADIUS) {
        scatterDust(game, ast, along, DUST_PER_RUBBLE);
        return;
    }
    const piece = ast.radius * RUBBLE_SCALE;
    for (let i = 0; i < RUBBLE_PIECES; i++) {
        const offset = i - (RUBBLE_PIECES - 1) / 2;
        const child = createAsteroid(
            game.rng,
            ast.x + along.x * offset * ast.radius * 1.2,
            ast.y + along.y * offset * ast.radius * 1.2,
            piece,
            ast.vx + along.x * offset * 0.25,
            ast.vy + along.y * offset * 0.25,
        );
        Object.assign(child, {kind: ast.kind, temp: ast.temp});
        game.asteroids.push(child);
    }
}

/**
 * The star, planet or black hole whose Roche limit the asteroid is inside, outside its surface, if any.
 * @param {Game} game
 * @param {Asteroid} ast
 * @returns {Body | BlackHole | null}
 */
function deepestRoche(game, ast) {
    /** @type {(Body | BlackHole)[]} */
    const masses = [...game.bodies, ...game.blackHoles];
    for (const mass of masses) {
        const dist = Math.hypot(ast.x - mass.x, ast.y - mass.y);
        const surface = 'rs' in mass ? mass.rs : mass.radius;
        if (dist < rocheLimit(mass) && dist > surface + ast.radius) {
            return mass;
        }
    }
    return null;
}

/**
 * Turns a rock into dust that keeps its velocity, spread a little along the tide, and drifts on under gravity.
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {{x: number, y: number}} along
 * @param {number} count
 */
function scatterDust(game, ast, along, count) {
    const rng = game.rng;
    for (let i = 0; i < count; i++) {
        const spread = rng() - 0.5;
        game.debris.push({
            x: ast.x + along.x * spread * ast.radius * 2 + (rng() - 0.5) * ast.radius,
            y: ast.y + along.y * spread * ast.radius * 2 + (rng() - 0.5) * ast.radius,
            vx: ast.vx + along.x * spread * 0.3 + (rng() - 0.5) * 0.1,
            vy: ast.vy + along.y * spread * 0.3 + (rng() - 0.5) * 0.1,
            size: 1.5 + rng() * 2,
            color: DUST[ast.kind],
            tint: null,
            throat: null,
        });
    }
    if (game.debris.length > MAX_DEBRIS) {
        game.debris.splice(0, game.debris.length - MAX_DEBRIS);
    }
}

/**
 * Shrinks an asteroid to a new radius, its craters and outline with it.
 * @param {Asteroid} ast
 * @param {number} radius
 */
function shrink(ast, radius) {
    const k = ast.radius > 0 ? radius / ast.radius : 0;
    ast.radius = radius;
    for (const c of ast.craters) {
        c.x *= k;
        c.y *= k;
        c.r *= k;
    }
    for (const v of ast.vertices) {
        v.x *= k;
        v.y *= k;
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
