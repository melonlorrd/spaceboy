import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {C} from './gravity.js';
import {radarBlips, sensorNoise, sensorView} from './radar.js';
import {
    detectionRange,
    EMISSION_RANGE,
    heatRange,
    lightDelay,
    RADAR_RANGE,
    recordTrack,
    seenAt,
    sensorRange,
    signature,
} from './sensors.js';
import {createShip} from './ship.js';

/**
 * @param {Partial<import('../types.js').Ship>} overrides
 */
function ship(overrides) {
    return Object.assign(createShip(0, 0, false), {temp: 1000, activeSensors: false}, overrides);
}

test('signature goes as area times T^4, plus engine glow', async (t) => {
    const cases = [
        ['1000 K stowed', {}, 1],
        ['twice as hot is sixteen times as bright', {temp: 2000}, 16],
        ['radiators triple the area', {radiators: true}, 3],
        ['a cruising engine glows', {burn: {main: 1, reverse: 0, lateral: 0}}, 1.6],
        ['the afterburner glows far more', {boosting: true}, 3.5],
        ['cold and dark', {temp: 0}, 0],
    ];
    for (const [name, overrides, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(signature(ship(overrides)) - want) < 1e-9, `${signature(ship(overrides))}`);
        });
    }
});

test('heatRange grows as the square root of signature, within limits', async (t) => {
    const cases = [
        ['signature 1', {}, 300],
        ['signature 16', {temp: 2000}, 1200],
        ['cold ships are still seen close up', {temp: 100}, 200],
        ['blazing ships are not seen forever', {temp: 4000}, 2200],
    ];
    for (const [name, overrides, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(heatRange(ship(overrides)) - want) < 1e-9);
        });
    }
});

test('a transmitting radar gives the ship away out to the emission range', () => {
    assert.equal(detectionRange(ship({activeSensors: true, temp: 100})), EMISSION_RANGE);
    assert.equal(detectionRange(ship({activeSensors: false, temp: 100})), 200);
    assert.equal(detectionRange(ship({activeSensors: true, temp: 2000})), 1200, 'heat can outshine the radar');
});

test('sensorRange shrinks with sensor damage', async (t) => {
    const cases = [
        ['healthy', 1, RADAR_RANGE],
        ['half', 0.5, RADAR_RANGE * 0.65],
        ['wrecked', 0, RADAR_RANGE * 0.3],
    ];
    for (const [name, health, want] of cases) {
        await t.test(name, () => {
            const s = ship({});
            s.systems.sensors = health;
            assert.ok(Math.abs(sensorRange(s) - want) < 1e-9);
        });
    }
});

test('lightDelay is one way for light and both ways for a radar echo', async (t) => {
    const cases = [
        ['passive at c', C, false, 1],
        ['radar at c', C, true, 2],
        ['zero', 0, true, 0],
        ['across the radar', RADAR_RANGE, true, (2 * RADAR_RANGE) / C],
    ];
    for (const [name, dist, active, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(lightDelay(dist, active) - want) < 1e-9);
        });
    }
});

test('a track keeps the recent past and looks it up by time', () => {
    const s = ship({});
    for (let t = 0; t < 200; t++) {
        s.x = t;
        recordTrack(s, t);
    }
    assert.equal(s.track.length, 90);
    assert.equal(seenAt(s.track, 150.5)?.t, 150);
    assert.equal(seenAt(s.track, 0)?.t, 110, 'older than the track: the oldest point');
    assert.equal(seenAt([], 5), null);
});

test('the radar shows enemies where their echo left them', () => {
    const game = testGame();
    const player = game.ships[0];
    game.ships = [player];
    const enemy = createShip(player.x + 1400, player.y, false);
    game.ships.push(enemy);
    for (let t = 0; t <= 60; t++) {
        enemy.x = player.x + 1400 + t * 5;
        game.time = t;
        recordTrack(enemy, t);
    }
    const blip = radarBlips(game).find((b) => b.kind === 'enemy');
    assert.ok(blip);
    const delay = lightDelay(1400 + 300, true);
    assert.ok(Math.abs(blip.dx - (1400 + Math.floor(60 - delay + 1) * 5)) <= 5, `${blip.dx}`);
});

test('passive sensors only see ships whose heat reaches this far', () => {
    const game = testGame();
    const player = game.ships[0];
    player.activeSensors = false;
    const cold = Object.assign(createShip(player.x + 800, player.y, false), {temp: 300});
    const hot = Object.assign(createShip(player.x - 800, player.y, false), {temp: 1900});
    game.ships = [player, cold, hot];
    const enemies = radarBlips(game).filter((b) => b.kind === 'enemy');
    assert.equal(enemies.length, 1);
    assert.ok(enemies[0].dx < 0, 'only the hot one');
    player.activeSensors = true;
    assert.equal(radarBlips(game).filter((b) => b.kind === 'enemy').length, 2);
});

test('sensorNoise starts once sensors drop below 70%', async (t) => {
    const cases = [
        ['healthy', 1, 0],
        ['at the line', 0.7, 0],
        ['half', 0.35, 0.5],
        ['wrecked', 0, 1],
    ];
    for (const [name, health, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(sensorNoise(health) - want) < 1e-9);
        });
    }
});

test('sensorView reports the mode, range and how far the player is seen', () => {
    const game = testGame();
    const view = sensorView(game);
    assert.equal(view.active, true);
    assert.equal(view.range, RADAR_RANGE);
    assert.ok(view.signature >= EMISSION_RANGE);
    assert.equal(view.noise, 0);
});
