// Drifting asteroids: shape generation, damage, shattering and the forces that act on them.

import {randomCrateKind, spawnCrate} from './crates.js';
import {burst, floatText, playSound, tidalDisruption} from './effects.js';
import {accelerateTowards, BLACK_HOLE_PULL, BLACK_HOLE_SWIRL, BODY_PULL, pullStrength, swirlStrength, WORMHOLE_PULL} from './gravity.js';
import {partnerOf} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').Rng} Rng
 */

const SHATTER_RADIUS = 24;
const CHILD_SCALE = 0.52;
const CRATE_DROP_CHANCE = 0.28;
const BOUNTY_PER_HP = 8;
const MAX_STRETCH = 3.6;

/**
 * Builds an asteroid with an irregular outline and craters. Velocity of 0 or null means a slow random drift.
 * @param {Rng} rng
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number | null} [vx]
 * @param {number | null} [vy]
 * @param {string | null} [id] stable ids let destroyed sector asteroids stay destroyed
 * @returns {Asteroid}
 */
export function createAsteroid(rng, x, y, radius, vx = null, vy = null, id = null) {
    const hp = Math.round(radius * 2.5);
    return {
        id: id ?? `ast_${Math.round(x)}_${Math.round(y)}`,
        x,
        y,
        radius,
        vx: vx || (rng() - 0.5) * 0.4,
        vy: vy || (rng() - 0.5) * 0.4,
        angle: rng() * Math.PI * 2,
        vRot: (rng() - 0.5) * 0.015,
        hp,
        maxHp: hp,
        dead: false,
        vertices: outline(rng, radius),
        craters: craters(rng, radius),
        stretch: null,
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
    burst(game, hitX || ast.x, hitY || ast.y, '#7f8c8d', 4, 3);
    if (ast.hp > 0 || ast.dead) {
        return;
    }
    destroy(game, ast);
    burst(game, ast.x, ast.y, '#95a5a6', 18, 5);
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
    ast.x += ast.vx * dt;
    ast.y += ast.vy * dt;
    ast.angle += ast.vRot * dt;
    ast.stretch = null;
    applyBlackHoles(game, ast, dt);
    if (!ast.dead) {
        applyBodies(game, ast, dt);
    }
    if (!ast.dead) {
        applyWormholes(game, ast, dt);
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function applyBlackHoles(game, ast, dt) {
    for (const bh of game.blackHoles) {
        const dist = Math.hypot(bh.x - ast.x, bh.y - ast.y);
        const pull = pullStrength(BLACK_HOLE_PULL.asteroid, dist, bh.gravityRadius) * dt;
        const swirl = swirlStrength(BLACK_HOLE_SWIRL.asteroid, BLACK_HOLE_PULL.asteroid, dist, bh.gravityRadius) * bh.spin * dt;
        accelerateTowards(ast, ast, bh, pull, swirl);

        if (dist < bh.tidalRadius && dist > 1 && !ast.dead) {
            const intensity = 1 - dist / bh.tidalRadius;
            ast.stretch = {ratio: Math.min(MAX_STRETCH, 1 + intensity * 2.6), angle: Math.atan2(bh.y - ast.y, bh.x - ast.x)};
            if (game.rng() < 0.35) {
                burst(game, ast.x, ast.y, '#f59e0b', 1, 2);
            }
        }

        if (dist <= bh.shadowRadius + ast.radius) {
            destroy(game, ast);
            tidalDisruption(game, ast.x, ast.y);
            return;
        }
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function applyBodies(game, ast, dt) {
    for (const body of game.bodies) {
        const dist = Math.hypot(body.x - ast.x, body.y - ast.y);
        const profile = body.type === 'star' ? BODY_PULL.asteroid.star : BODY_PULL.asteroid.planet;
        const pull = pullStrength(profile, dist, body.gravityRadius) * body.gravityStrength * dt;
        accelerateTowards(ast, ast, body, pull);

        if (dist <= body.radius + ast.radius) {
            destroy(game, ast);
            if (body.type === 'star') {
                burst(game, ast.x, ast.y, body.color, 16, 5);
            } else {
                burst(game, ast.x, ast.y, '#7f8c8d', 14, 4);
            }
            return;
        }
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {number} dt
 */
function applyWormholes(game, ast, dt) {
    for (const wh of game.wormholes) {
        const dist = Math.hypot(wh.x - ast.x, wh.y - ast.y);
        accelerateTowards(ast, ast, wh, pullStrength(WORMHOLE_PULL.asteroid, dist, wh.pullRadius) * dt);

        if (dist < wh.shadowRadius + ast.radius * 0.6) {
            ejectThroughWormhole(game, ast, wh);
            return;
        }
    }
}

/**
 * Throws an asteroid out of the partner mouth; large ones break in two from the transit stress.
 * @param {Game} game
 * @param {Asteroid} ast
 * @param {import('../types.js').Wormhole} wh
 */
function ejectThroughWormhole(game, ast, wh) {
    const exit = partnerOf(game, wh);
    burst(game, ast.x, ast.y, '#cfe8ff', 18, 5, true);
    playSound(game, 'wormholeExit');

    const speed = Math.hypot(ast.vx, ast.vy);
    const outSpeed = Math.max(speed * 1.3, 4.5);
    const outAngle = speed < 0.2 ? game.rng() * Math.PI * 2 : Math.atan2(ast.vy, ast.vx);

    if (ast.radius > SHATTER_RADIUS) {
        destroy(game, ast);
        const childR = ast.radius * CHILD_SCALE;
        for (const offset of [0.35, -0.35]) {
            const angle = outAngle + offset;
            const spawnDist = exit.radius + childR + 25;
            game.asteroids.push(
                createAsteroid(
                    game.rng,
                    exit.x + Math.cos(angle) * spawnDist,
                    exit.y + Math.sin(angle) * spawnDist,
                    childR,
                    Math.cos(angle) * (outSpeed + 1),
                    Math.sin(angle) * (outSpeed + 1),
                ),
            );
        }
        burst(game, exit.x, exit.y, '#ffffff', 25, 6, true);
        return;
    }

    const spawnDist = exit.radius + ast.radius + 30;
    ast.x = exit.x + Math.cos(outAngle) * spawnDist;
    ast.y = exit.y + Math.sin(outAngle) * spawnDist;
    ast.vx = Math.cos(outAngle) * outSpeed;
    ast.vy = Math.sin(outAngle) * outSpeed;
    burst(game, exit.x, exit.y, '#ffffff', 20, 5, true);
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
        game.asteroids.push(
            createAsteroid(
                game.rng,
                ast.x + Math.cos(angle) * (childR + 5),
                ast.y + Math.sin(angle) * (childR + 5),
                childR,
                ast.vx + Math.cos(angle) * 1.5,
                ast.vy + Math.sin(angle) * 1.5,
            ),
        );
    }
}

/**
 * @param {Game} game
 * @param {Asteroid} ast
 */
function dropLoot(game, ast) {
    if (game.rng() < CRATE_DROP_CHANCE) {
        spawnCrate(game, ast.x - 10, ast.y - 10, randomCrateKind(game.rng));
        return;
    }
    const bounty = Math.round(ast.maxHp * BOUNTY_PER_HP);
    game.score += bounty;
    floatText(game, ast.x, ast.y, `+${bounty} W$`, '#f1c40f', 14);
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
