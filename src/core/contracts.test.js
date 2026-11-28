import assert from 'node:assert/strict';
import {test} from 'node:test';

import {seededRng, testGame} from '../testing.js';
import {FIRST_OFFER, HUNT_RADIUS, holdsOrbit, offer, orbitLimit, updateContracts} from './contracts.js';
import {centerOf} from './ship.js';

/**
 * A game with a job of the given kind on the board.
 * @param {import('../types.js').Contract['kind']} kind
 */
function withJob(kind) {
    for (let seed = 1; seed < 200; seed++) {
        const game = testGame({seed});
        game.rng = seededRng(seed);
        const job = offer(game);
        if (job?.kind === kind) {
            game.contracts.current = job;
            return {game, job};
        }
    }
    throw new Error(`no seed offers a "${kind}" job`);
}

test('the first job is offered after a few seconds', () => {
    const game = testGame();
    for (let i = 0; i < FIRST_OFFER - 1; i++) {
        updateContracts(game, 1);
    }
    assert.equal(game.contracts.current, null);
    updateContracts(game, 1);
    assert.ok(game.contracts.current);
    assert.ok(game.contracts.current.deadline > game.time);
});

test('every kind of job is offered somewhere near home', () => {
    for (const kind of /** @type {const} */ (['hunt', 'orbit', 'transit'])) {
        assert.equal(withJob(kind).job.kind, kind);
    }
});

test('nothing is offered with nowhere to go', () => {
    const game = testGame();
    Object.assign(game, {bodies: [], blackHoles: [], wormholes: []});
    assert.equal(offer(game), null);
});

test('a hunt counts kills only near its target, then pays', () => {
    const {game, job} = withJob('hunt');
    const p = game.ships[0];
    Object.assign(p, {x: job.x + HUNT_RADIUS * 2, y: job.y});
    game.kills += 1;
    updateContracts(game, 1);
    assert.equal(job.progress, 0, 'too far away');
    Object.assign(p, {x: job.x + 300, y: job.y});
    game.kills += job.count;
    const score = game.score;
    updateContracts(game, 1);
    assert.equal(game.contracts.current, null);
    assert.equal(game.score, score + job.reward);
    assert.match(game.contracts.result ?? '', /^CONTRACT COMPLETE/);
});

test('an orbit job counts only while the orbit holds, and starts over when it breaks', () => {
    const {game, job} = withJob('orbit');
    const mass = [...game.bodies, ...game.blackHoles].find((m) => m.name === job.target);
    assert.ok(mass);
    const p = game.ships[0];
    const r = Math.min(job.limit * 0.6, mass.radius * 3 + 100);
    const speed = Math.sqrt(mass.mu / r);
    Object.assign(p, {x: mass.x + r - 19, y: mass.y - 19, vx: 0, vy: speed});
    assert.ok(holdsOrbit(game, mass, centerOf(p), p, job.limit));
    for (let i = 0; i < 300; i++) {
        updateContracts(game, 1);
    }
    assert.ok(Math.abs(job.progress - 5) < 1e-9);
    Object.assign(p, {vx: 0, vy: 0});
    updateContracts(game, 1);
    assert.equal(job.progress, 0);
});

test('a job not done by its deadline on the universe clock expires', () => {
    const {game, job} = withJob('hunt');
    game.time = job.deadline + 1;
    updateContracts(game, 1);
    assert.equal(game.contracts.current, null);
    assert.equal(game.contracts.result, 'CONTRACT EXPIRED');
});

test('a transit job completes on coming out of either mouth', () => {
    const {game, job} = withJob('transit');
    const p = game.ships[0];
    Object.assign(p, {x: job.exitX - 19, y: job.exitY - 19});
    game.transits += 1;
    updateContracts(game, 1);
    assert.equal(game.contracts.current, null);
});

test('orbitLimit is a few heat reaches of a star, or 8 rs of a black hole', () => {
    const game = testGame();
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(sun && hole);
    assert.equal(orbitLimit(sun), Math.max(sun.radius * 8, sun.heatRadius * 1.8));
    assert.equal(orbitLimit(hole), hole.rs * 8);
});
