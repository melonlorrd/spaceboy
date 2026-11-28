import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {applyPickup, CRATE_KINDS, randomCrateKind} from './crates.js';
import {createShip} from './ship.js';

test('applyPickup', async (t) => {
    const cases = [
        [
            'durability raises and refills max hp and repairs every system',
            {hp: 10, systems: {engine: 0.2, sensors: 0, radiators: 0.5, reactor: 1, weapons: 0.1}},
            'durability',
            '+MAX HP, SYSTEMS REPAIRED',
            {hp: 250, maxHp: 250, systems: {engine: 1, sensors: 1, radiators: 1, reactor: 1, weapons: 1}},
        ],
        ['deflector lasts a minute', {}, 'deflector', 'DEFLECTOR ACTIVE', {deflector: true, deflectorTimer: 3600}],
        ['bombs add two', {bombs: 1}, 'bomb', '+2 BOMBS', {bombs: 3}],
        ['bombs cap at five', {bombs: 4}, 'bomb', '+2 BOMBS', {bombs: 5}],
        ['weapon fills the empty slot and selects it', {}, 'smg', 'REPEATER', {weapons: ['pistol', 'smg'], weaponIndex: 1}],
        [
            'weapon replaces the current slot when full',
            {weapons: ['pistol', 'smg'], weaponIndex: 0},
            'laser',
            'LASER',
            {weapons: ['laser', 'smg']},
        ],
        [
            'a weapon you carry changes nothing',
            {weapons: ['pistol', 'smg'], weaponIndex: 0},
            'smg',
            'REPEATER',
            {weapons: ['pistol', 'smg']},
        ],
        [
            'a carried torpedo reloads into the current slot',
            {weapons: ['pistol', 'torpedo'], weaponIndex: 0},
            'torpedo',
            'TORPEDO',
            {weapons: ['torpedo', 'torpedo']},
        ],
        [
            'first slot empty is filled first',
            {weapons: [null, 'smg'], weaponIndex: 1},
            'laser',
            'LASER',
            {weapons: ['laser', 'smg'], weaponIndex: 0},
        ],
    ];
    for (const [name, start, kind, label, want] of cases) {
        await t.test(name, () => {
            const ship = Object.assign(createShip(0, 0, true), start);
            assert.equal(applyPickup(ship, kind), label);
            for (const [field, value] of Object.entries(want)) {
                assert.deepEqual(ship[field], value, field);
            }
        });
    }
});

test('randomCrateKind covers every kind, including the edges of the range', () => {
    assert.equal(
        randomCrateKind(() => 0),
        CRATE_KINDS[0],
    );
    assert.equal(
        randomCrateKind(() => 0.999999),
        CRATE_KINDS[CRATE_KINDS.length - 1],
    );
});

test('the player scores for a pickup; an enemy does not', async (t) => {
    const cases = [
        ['player', 0, 100],
        ['enemy', 1, 0],
    ];
    for (const [name, index, want] of cases) {
        await t.test(name, async () => {
            const {updateCrates} = await import('./crates.js');
            const game = testGame();
            const ship = game.ships[index];
            ship.weapons = ['pistol', null];
            game.crates = [
                {x: ship.x + 5, y: ship.y + 5, vx: ship.vx, vy: ship.vy, w: 20, h: 20, kind: 'smg', spin: 0, dead: false, throat: null},
            ];
            updateCrates(game, 1);
            assert.equal(game.crates.length, 0);
            assert.equal(game.score, want);
            assert.deepEqual(ship.weapons, ['pistol', 'smg']);
        });
    }
});
