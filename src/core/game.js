// Creating a game and advancing it by one frame.

import {steerEnemy} from './ai.js';
import {updateAsteroids} from './asteroids.js';
import {diskColor, starColor} from './blackbody.js';
import {followPlayer, screenToWorld, updateShake, viewCenter} from './camera.js';
import {createBoard, updateContracts} from './contracts.js';
import {updateCrates} from './crates.js';
import {DIFFICULTIES} from './difficulty.js';
import {updateParticles, updateTexts} from './effects.js';
import {circularSpeedBlackHole, clocks, WORLD_SCALE} from './gravity.js';
import {applyHazards} from './hazards.js';
import {moveFreely} from './motion.js';
import {pointDefense, updateProjectiles} from './projectiles.js';
import {updateRadarSweep} from './radar.js';
import {SECTOR_SIZE, updateOrbits, updateSectors} from './sectors.js';
import {recordTrack} from './sensors.js';
import {centerOf, coast, collideShips, createShip, move, steer, thrust, thrustToward, tickTimers} from './ship.js';
import {spawnOpeningWave, updateSpawning} from './spawning.js';
import {environmentKelvin, updateThermal} from './thermal.js';
import {useWeapons} from './weapons.js';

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
const DEBRIS_FIELD = 1250 * WORLD_SCALE;
const DEBRIS_RESPAWN_FIELD = 800 * WORLD_SCALE;
const PULSAR_SPIN = 0.04;
/** How fast disk gas spirals in. Real viscous inflow is far slower; this keeps the disk visibly alive. */
const DISK_DRIFT = 0.04;
/** Inside the innermost stable orbit there are no circular orbits, so gas plunges at this fraction of the orbital speed. */
const PLUNGE_FRACTION = 0.5;
/** The universe runs faster than the pilot's clock by 1 / rate, but never more than twice as fast, to stay playable. */
const MIN_WARP_RATE = 0.5;
/** @typedef {import('../types.js').BlackHole} BlackHole */

/**
 * Sets up a new game with the player at the start of the home sector and the opening enemies around them.
 * @param {{difficulty: DifficultyName, rng: Rng, view: View, highScore: number}} options
 * @returns {Game}
 */
export function createGame({difficulty, rng, view, highScore}) {
    const player = createShip(SECTOR_SIZE / 2, SECTOR_SIZE / 2 + 150 * WORLD_SCALE, true);
    /** @type {Game} */
    const game = {
        rng,
        difficulty: DIFFICULTIES[difficulty],
        view,
        // Starts unscaled, so on small screens the camera visibly eases into place on the first frames.
        camera: {x: player.x + player.w / 2 - view.width / 2, y: player.y + player.h / 2 - view.height / 2},
        time: 0,
        shipTime: 0,
        shake: 0,
        shakeOffset: {x: 0, y: 0},
        radarSweep: 0,
        score: 0,
        highScore,
        kills: 0,
        transits: 0,
        spawnTimerMs: 0,
        crateTimerMs: 0,
        contracts: createBoard(),
        alarmIds: [],
        acknowledged: [],
        alarmTimer: 0,
        ships: [player],
        projectiles: [],
        particles: [],
        crates: [],
        texts: [],
        stars: [],
        parallaxDeep: parallaxLayer(rng, 220, {size: [0.4, 1.4], alpha: [0.25, 0.4]}),
        parallaxMid: parallaxLayer(rng, 160, {size: [0.7, 2.2], alpha: [0.4, 0.5]}),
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
    const c = centerOf(player);
    player.temp = environmentKelvin(game, c.x, c.y);
    startInOrbit(game, player);
    spawnOpeningWave(game);
    return game;
}

/**
 * Puts the player on a circular orbit around the star pulling hardest, so a pilot who touches nothing drifts round it
 * rather than falling in.
 * @param {Game} game
 * @param {Ship} player
 */
function startInOrbit(game, player) {
    const c = centerOf(player);
    let host = null;
    let pull = 0;
    for (const body of game.bodies) {
        const g = body.mu / Math.hypot(body.x - c.x, body.y - c.y) ** 2;
        if (body.type === 'star' && g > pull) {
            host = body;
            pull = g;
        }
    }
    if (!host) {
        return;
    }
    const dx = c.x - host.x;
    const dy = c.y - host.y;
    const r = Math.hypot(dx, dy);
    const speed = Math.sqrt(host.mu / r);
    player.vx = (-dy / r) * speed;
    player.vy = (dx / r) * speed;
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
 * How many universe frames pass per frame of the pilot's own time, for a clock running at rate: 1 / rate, capped at 2.
 * @param {number} rate
 */
export function timeWarp(rate) {
    return 1 / Math.max(rate, MIN_WARP_RATE);
}

/**
 * Advances the whole game by dt frames of the pilot's own time, where 1 is one 60 Hz frame. Deep in a gravity well
 * or at high speed the pilot's clock runs slow, so more universe time passes: everything, the pilot included, is
 * stepped by that universe time, and contract deadlines come sooner.
 * @param {Game} game
 * @param {Controls} controls
 * @param {number} realDt
 */
export function stepGame(game, controls, realDt) {
    const player = game.ships[0];
    const c = centerOf(player);
    const dt = realDt * timeWarp(clocks(game, c.x, c.y, player.vx, player.vy).rate);
    game.time += dt;
    game.shipTime += realDt;
    const center = viewCenter(game);
    updateSectors(game, center.x, center.y);
    updateOrbits(game);
    for (const body of game.bodies) {
        if (body.subtype === 'pulsar') {
            body.beamAngle = (body.beamAngle + PULSAR_SPIN * dt) % (Math.PI * 2);
        }
    }

    for (const ship of [...game.ships]) {
        updateShip(game, ship, controls, dt);
    }
    collideShips(game);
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
    if (player.hp > 0) {
        updateContracts(game, realDt);
    }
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
    let engine;
    if (ship.isPlayer) {
        const dir = steerPlayer(game, ship, controls, dt);
        // In explore mode Shift and a direction fly the computer that cancels gravity, so no star can hold you.
        if (ship.holding || (controls.moveHeld && controls.boost && game.difficulty.spectator)) {
            engine = thrust(game, ship, dir.x, dir.y, controls.boost, dt);
            ship.thrusting = ship.thrusting || controls.moveHeld;
        } else if (controls.moveHeld) {
            engine = steer(game, ship, dir.x, dir.y, controls.boost, dt);
        } else {
            engine = coast(ship, dt);
        }
        pointDefense(game, ship);
        if (ship.hp < ship.maxHp) {
            ship.hp = Math.min(ship.maxHp, ship.hp + game.difficulty.hullRepair * dt);
        }
    } else {
        const velocity = steerEnemy(game, ship, game.ships[0], dt);
        engine = thrustToward(game, ship, velocity.x, velocity.y, false, dt);
    }
    applyHazards(game, ship, move(game, ship, dt, engine), dt);
    if (ship.hp > 0) {
        updateThermal(game, ship, dt);
    }
    recordTrack(ship, game.time);
}

/**
 * Aims with the touch stick, then arrow keys, then a recently moved mouse, then the direction of travel, and works
 * the radiator and sensor switches.
 * @param {Game} game
 * @param {Ship} ship
 * @param {Controls} controls
 * @param {number} dt
 */
function steerPlayer(game, ship, controls, dt) {
    const {move: dir} = controls;
    if (controls.radiators) {
        ship.radiators = !ship.radiators;
    }
    if (controls.sensors) {
        ship.activeSensors = !ship.activeSensors;
    }
    if (controls.hold) {
        ship.holding = !ship.holding;
    }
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
    useWeapons(game, ship, controls, dt);
    return dir;
}

/**
 * Spins stars, planets and wormholes, and moves accretion disk gas along its orbits.
 * @param {Game} game
 * @param {number} dt
 */
function animateScenery(game, dt) {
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
    }
    for (const bh of game.blackHoles) {
        bh.rotation = (bh.rotation + 0.0055 * Math.sign(bh.spin) * dt) % (Math.PI * 2);
        animateDisk(game, bh, dt);
    }
}

/**
 * Disk gas orbits at the circular angular speed for its radius, in the direction of the hole's spin, drifts inwards,
 * plunges once inside the innermost stable orbit, and is replaced at the outer edge when it crosses the horizon.
 * @param {Game} game
 * @param {BlackHole} bh
 * @param {number} dt
 */
function animateDisk(game, bh, dt) {
    const direction = Math.sign(bh.spin) || 1;
    for (const p of bh.disk) {
        const speed = circularSpeedBlackHole(bh, Math.max(p.radius, bh.rs * 1.5));
        p.angle += ((direction * speed) / p.radius) * dt;
        p.radius -= (p.radius > bh.isco ? DISK_DRIFT : speed * PLUNGE_FRACTION) * dt;
        if (p.radius <= bh.rs) {
            p.radius = bh.diskOuter;
            p.angle = game.rng() * Math.PI * 2;
        }
        if (p.radius > bh.isco) {
            p.color = diskColor(p.radius, bh.isco, bh.rs, bh.diskPeak);
        }
    }
}

/**
 * Drifts the ambient dust under gravity and through wormholes. Dust inside a black hole's disk glows at the disk's
 * temperature, and dust that crosses a horizon reappears elsewhere.
 * @param {Game} game
 * @param {number} dt
 */
function updateDebris(game, dt) {
    const rng = game.rng;
    for (const d of game.debris) {
        const {captured} = moveFreely(game, d, dt);
        if (captured) {
            d.x = captured.x + (rng() - 0.5) * DEBRIS_RESPAWN_FIELD;
            d.y = captured.y + (rng() - 0.5) * DEBRIS_RESPAWN_FIELD;
            d.vx = (rng() - 0.5) * 0.4;
            d.vy = (rng() - 0.5) * 0.4;
            d.throat = null;
        }
        d.tint = null;
        for (const bh of game.blackHoles) {
            const r = Math.hypot(bh.x - d.x, bh.y - d.y);
            if (r < bh.diskOuter && r > bh.isco) {
                d.tint = diskColor(r, bh.isco, bh.rs, bh.diskPeak);
            }
        }
    }
}

/**
 * @param {Rng} rng
 * @param {number} count
 * @param {{size: [number, number], alpha: [number, number]}} look size and alpha are [min, spread]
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
            color: starColor(rng()),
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
            throat: null,
        });
    }
    return list;
}
