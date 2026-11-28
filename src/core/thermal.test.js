import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {HULL_MELTING_K} from './sectors.js';
import {createShip} from './ship.js';
import {
    equilibriumKelvin,
    HEAT_DAMAGE,
    overheatDamage,
    RADIATOR_AREA,
    radiatingArea,
    SPACE_KELVIN,
    stepTemperature,
    updateThermal,
} from './thermal.js';

test('equilibriumKelvin falls as the fourth root of the radiating area', async (t) => {
    const cases = [
        ['stowed', 1500, 1, 1500],
        ['three times the area', 1500, 3, 1500 / 3 ** 0.25],
        ['sixteen times is half', 1000, 16, 500],
        ['deep space', SPACE_KELVIN, 3, SPACE_KELVIN / 3 ** 0.25],
    ];
    for (const [name, env, area, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(equilibriumKelvin(env, area) - want) < 1e-9);
        });
    }
});

test('radiatingArea counts deployed radiators by their health', async (t) => {
    const cases = [
        ['stowed', false, 1, 1],
        ['deployed', true, 1, 1 + RADIATOR_AREA],
        ['deployed but half wrecked', true, 0.5, 1 + RADIATOR_AREA / 2],
        ['deployed and wrecked', true, 0, 1],
    ];
    for (const [name, deployed, health, want] of cases) {
        await t.test(name, () => {
            const ship = createShip(0, 0, true);
            ship.radiators = deployed;
            ship.systems.radiators = health;
            assert.equal(radiatingArea(ship), want);
        });
    }
});

test('stepTemperature heads for equilibrium without overshooting', async (t) => {
    const cases = [
        ['heating next to a star', 300, 1800, 1, 60],
        ['cooling into the dark', 1800, 3, 1, 60],
        ['cooling with radiators', 1800, 1500, 3, 60],
        ['a huge step', 300, 2500, 1, 1000],
        ['already there', 1200, 1200, 1, 10],
    ];
    for (const [name, from, env, area, frames] of cases) {
        await t.test(name, () => {
            const target = equilibriumKelvin(env, area);
            let t = from;
            for (let i = 0; i < frames; i++) {
                const next = stepTemperature(t, env, area, 1);
                assert.ok(Math.abs(next - target) <= Math.abs(t - target) + 1e-9, 'moves towards equilibrium');
                assert.ok((t - target) * (next - target) >= -1e-9, 'never crosses it');
                t = next;
            }
            assert.ok(Number.isFinite(t));
        });
    }
});

test('a hot hull sheds heat far faster than a cold one, as T^4', () => {
    const hot = 1800 - stepTemperature(1800, SPACE_KELVIN, 1, 1);
    const cold = 400 - stepTemperature(400, SPACE_KELVIN, 1, 1);
    assert.ok(hot > cold * 100, `hot ${hot}, cold ${cold}`);
});

test('deployed radiators cool the hull faster', () => {
    const stowed = stepTemperature(1800, 1000, 1, 30);
    const deployed = stepTemperature(1800, 1000, 3, 30);
    assert.ok(deployed < stowed - 50, `${deployed} vs ${stowed}`);
});

test('one long step lands close to many short ones', () => {
    let short = 600;
    for (let i = 0; i < 4; i++) {
        short = stepTemperature(short, 1700, 1, 1);
    }
    assert.ok(Math.abs(stepTemperature(600, 1700, 1, 4) - short) < 1e-9);
});

test('overheatDamage starts at the melting point and grows with the excess radiated', async (t) => {
    const cases = [
        ['cold', 300, 0],
        ['just below', HULL_MELTING_K - 1, 0],
        ['at melting', HULL_MELTING_K, 0],
        ['radiating twice the limit', HULL_MELTING_K * 2 ** 0.25, HEAT_DAMAGE],
        ['four times', HULL_MELTING_K * 4 ** 0.25, 3 * HEAT_DAMAGE],
    ];
    for (const [name, kelvin, want] of cases) {
        await t.test(name, () => {
            assert.ok(Math.abs(overheatDamage(kelvin) - want) < 1e-9);
        });
    }
});

test('a hull pushed past melting burns, and a cold one does not', () => {
    const game = testGame();
    game.bodies = [];
    const ship = game.ships[0];
    ship.temp = 300;
    updateThermal(game, ship, 1);
    assert.equal(ship.hp, ship.maxHp);
    ship.temp = HULL_MELTING_K * 1.3;
    updateThermal(game, ship, 1);
    assert.ok(ship.hp < ship.maxHp);
});
