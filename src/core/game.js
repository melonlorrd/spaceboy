// Creating a game and advancing it by one frame.

import {steerEnemy} from './ai.js';
import {updateAsteroids} from './asteroids.js';
import {followPlayer, screenToWorld, updateShake, viewCenter} from './camera.js';
import {updateCrates} from './crates.js';
import {DIFFICULTIES} from './difficulty.js';
import {updateParticles, updateTexts} from './effects.js';
import {accelerateTowards, BLACK_HOLE_PULL, BLACK_HOLE_SWIRL, pullStrength, swirlStrength, WORMHOLE_PULL} from './gravity.js';
import {applyHazards} from './hazards.js';
import {updateProjectiles} from './projectiles.js';
import {updateRadarSweep} from './radar.js';
import {SECTOR_SIZE, updateSectors} from './sectors.js';
import {centerOf, createShip, move, thrust, tickTimers} from './ship.js';
import {spawnOpeningWave, updateSpawning} from './spawning.js';
import {useWeapons} from './weapons.js';
import {partnerOf} from './wormholes.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Ship} Ship
 * @typedef {import('../types.js').Controls} Controls
 * @typedef {import('../types.js').DifficultyName} DifficultyName
 * @typedef {import('../types.js').View} View
 * @typedef {import('../types.js').Rng} Rng
 * @typedef {import('../types.js').Speck} Speck
 */

const FRAME_MS = 1000 / 60;
const PARALLAX_FIELD = 2500;
const DEBRIS_FIELD = 5000;
const DEBRIS_RESPAWN_FIELD = 3200;
const PULSAR_SPIN = 0.04;

/**
 * Sets up a new game with the player at the start of the home sector and the opening enemies around them.
 * @param {{difficulty: DifficultyName, rng: Rng, view: View, highScore: number}} options
 * @returns {Game}
 */
export function createGame({difficulty, rng, view, highScore}) {
    const player = createShip(SECTOR_SIZE / 2, SECTOR_SIZE / 2 + 150, true);
    /** @type {Game} */
    const game = {
        rng,
        difficulty: DIFFICULTIES[difficulty],
        view,
        // Starts unscaled, so on small screens the camera visibly eases into place on the first frames.
        camera: {x: player.x + player.w / 2 - view.width / 2, y: player.y + player.h / 2 - view.height / 2},
        shake: 0,
        shakeOffset: {x: 0, y: 0},
        radarSweep: 0,
        score: 0,
        highScore,
        kills: 0,
        spawnTimerMs: 0,
        crateTimerMs: 0,
        ships: [player],
        projectiles: [],
        particles: [],
        crates: [],
        texts: [],
        stars: [],
        parallaxDeep: parallaxLayer(rng, 220, {size: [0.4, 1.4], alpha: [0.25, 0.4], white: 0.4, tints: ['#b8d8ff', '#ffe8c2']}),
        parallaxMid: parallaxLayer(rng, 160, {size: [0.7, 2.2], alpha: [0.4, 0.5], white: 0.35, tints: ['#d0e6ff', '#fff0d0']}),
        debris: debrisField(rng, 140),
        bodies: [],
        blackHoles: [],
        wormholes: [],
        asteroids: [],
        destroyedAsteroids: new Set(),
        sectors: new Map(),
        sounds: [],
    };
    updateSectors(game, 0, 0);
    spawnOpeningWave(game);
    return game;
}

/**
 * Turns a frame's elapsed milliseconds into a step size where 1 is one 60 Hz frame. Long stalls count as at most four frames.
 * @param {number} deltaMs
 */
export function frameStep(deltaMs) {
    if (deltaMs <= 0) {
        return 1;
    }
    return Math.min(deltaMs, FRAME_MS * 4) / FRAME_MS;
}

/** @param {Game} game */
export function isOver(game) {
    return game.ships[0].hp <= 0;
}

/**
 * Advances the whole game by dt frames, where 1 is one 60 Hz frame.
 * @param {Game} game
 * @param {Controls} controls
 * @param {number} dt
 */
export function stepGame(game, controls, dt) {
    const center = viewCenter(game);
    updateSectors(game, center.x, center.y);
    for (const body of game.bodies) {
        if (body.subtype === 'pulsar') {
            body.beamAngle = (body.beamAngle + PULSAR_SPIN * dt) % (Math.PI * 2);
        }
    }

    for (const ship of [...game.ships]) {
        updateShip(game, ship, controls, dt);
    }
    game.ships = game.ships.filter((s) => s.hp > 0 || s.isPlayer);
    updateProjectiles(game, dt);
    updateParticles(game, dt);
    updateCrates(game, dt);
    updateAsteroids(game, dt);
    updateSpawning(game, dt * FRAME_MS);

    followPlayer(game, dt);
    updateShake(game, dt);
    animateScenery(game, dt);
    updateDebris(game, dt);
    updateTexts(game, dt);
    updateRadarSweep(game, dt);
    game.highScore = Math.max(game.highScore, game.score);
}

/**
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 * @param {number} dt
 */
function updateShip(game, ship, controls, dt) {
    if (ship.hp <= 0) {
        return;
    }
    tickTimers(ship, dt);
    applyHazards(game, ship, dt);
    const dir = ship.isPlayer ? steerPlayer(game, ship, controls) : steerEnemy(game, ship, game.ships[0], dt);
    thrust(game, ship, dir.x, dir.y, ship.isPlayer && controls.boost, dt);
    if (ship.isPlayer && controls.moveHeld) {
        ship.thrusting = true;
    }
    move(game, ship, dt);
}

/**
 * Aims with the touch stick, then arrow keys, then a recently moved mouse, then the direction of travel.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 */
function steerPlayer(game, ship, controls) {
    const {move: dir} = controls;
    if (controls.aimStick) {
        ship.aimAngle = Math.atan2(controls.aimStick.y, controls.aimStick.x);
    } else if (controls.aimKeys) {
        if (controls.aimKeys.x !== 0 || controls.aimKeys.y !== 0) {
            ship.aimAngle = Math.atan2(controls.aimKeys.y, controls.aimKeys.x);
        }
    } else if (controls.aimPointer) {
        const target = screenToWorld(game, controls.aimPointer.x, controls.aimPointer.y);
        const c = centerOf(ship);
        ship.aimAngle = Math.atan2(target.y - c.y, target.x - c.x);
    } else if (dir.x !== 0 || dir.y !== 0) {
        ship.aimAngle = Math.atan2(dir.y, dir.x);
    }
    useWeapons(game, ship, controls);
    return dir;
}

/**
 * Spins stars, planets, wormholes and black holes and moves their decorative inflow sparks.
 * @param {Game} game
 * @param {number} dt
 */
function animateScenery(game, dt) {
    const rng = game.rng;
    for (const body of game.bodies) {
        if (body.type === 'star') {
            body.pulse += 0.02 * dt;
        } else {
            body.rotation += 0.003 * dt;
        }
    }
    for (const wh of game.wormholes) {
        wh.rotation = (wh.rotation + 0.002 * dt) % (Math.PI * 2);
        for (const s of wh.throatStars) {
            s.angle += s.speed * dt;
        }
        for (const p of wh.inflow) {
            p.distRatio -= p.speed * dt;
            p.angle += (0.018 / (p.distRatio + 0.12)) * dt;
            if (p.distRatio <= 0.05) {
                p.distRatio = 0.95 + rng() * 0.05;
                p.angle = rng() * Math.PI * 2;
            }
        }
    }
    for (const bh of game.blackHoles) {
        bh.rotation = (bh.rotation + 0.0055 * bh.spin * dt) % (Math.PI * 2);
        for (const p of bh.inflow) {
            p.distRatio -= p.speed * dt;
            p.angle += bh.spin * (0.022 / (p.distRatio * p.distRatio + 0.12)) * dt;
            if (p.distRatio <= 0.04) {
                p.distRatio = 0.95 + rng() * 0.05;
                p.angle = rng() * Math.PI * 2;
            }
        }
    }
}

/**
 * Drifts the ambient dust, which glows as black holes pull it in and reappears elsewhere once swallowed.
 * @param {Game} game
 * @param {number} dt
 */
function updateDebris(game, dt) {
    const rng = game.rng;
    for (const d of game.debris) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        for (const bh of game.blackHoles) {
            const dist = Math.hypot(bh.x - d.x, bh.y - d.y);
            const pull = pullStrength(BLACK_HOLE_PULL.debris, dist, bh.gravityRadius) * dt;
            const swirl = swirlStrength(BLACK_HOLE_SWIRL.debris, BLACK_HOLE_PULL.debris, dist, bh.gravityRadius) * bh.spin * dt;
            accelerateTowards(d, d, bh, pull, swirl);
            if (pull > 0) {
                const n = Math.max(BLACK_HOLE_PULL.debris.minNorm, dist / bh.gravityRadius);
                d.tint = n < 0.25 ? '#ffffff' : n < 0.5 ? '#f59e0b' : '#38bdf8';
            }
            if (dist <= bh.shadowRadius) {
                d.x = bh.x + (rng() - 0.5) * DEBRIS_RESPAWN_FIELD;
                d.y = bh.y + (rng() - 0.5) * DEBRIS_RESPAWN_FIELD;
                d.vx = (rng() - 0.5) * 0.4;
                d.vy = (rng() - 0.5) * 0.4;
            }
        }
        for (const wh of game.wormholes) {
            const dist = Math.hypot(wh.x - d.x, wh.y - d.y);
            accelerateTowards(d, d, wh, pullStrength(WORMHOLE_PULL.debris, dist, wh.pullRadius) * dt);
            if (dist <= wh.shadowRadius) {
                const exit = partnerOf(game, wh);
                const angle = rng() * Math.PI * 2;
                d.x = exit.x + Math.cos(angle) * 60;
                d.y = exit.y + Math.sin(angle) * 60;
                d.vx = Math.cos(angle) * 3;
                d.vy = Math.sin(angle) * 3;
            }
        }
    }
}

/**
 * @param {Rng} rng
 * @param {number} count
 * @param {{size: [number, number], alpha: [number, number], white: number, tints: [string, string]}} look size and alpha are [min, spread]
 * @returns {Speck[]}
 */
function parallaxLayer(rng, count, look) {
    const list = [];
    for (let i = 0; i < count; i++) {
        list.push({
            x: rng() * PARALLAX_FIELD,
            y: rng() * PARALLAX_FIELD,
            size: rng() * look.size[1] + look.size[0],
            alpha: rng() * look.alpha[1] + look.alpha[0],
            color: rng() > look.white ? '#ffffff' : rng() > 0.5 ? look.tints[0] : look.tints[1],
        });
    }
    return list;
}

/**
 * @param {Rng} rng
 * @param {number} count
 */
function debrisField(rng, count) {
    const list = [];
    for (let i = 0; i < count; i++) {
        list.push({
            x: (rng() - 0.5) * DEBRIS_FIELD,
            y: (rng() - 0.5) * DEBRIS_FIELD,
            vx: (rng() - 0.5) * 0.35,
            vy: (rng() - 0.5) * 0.35,
            size: rng() * 2.2 + 0.8,
            color: rng() > 0.5 ? '#94a3b8' : '#64748b',
            tint: null,
        });
    }
    return list;
}
