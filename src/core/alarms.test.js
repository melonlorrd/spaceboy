import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {alarmList, allAcknowledged, updateAlarms} from './alarms.js';
import {navigation} from './navigation.js';
import {HULL_MELTING_K} from './sectors.js';

/** @param {(game: import('../types.js').Game) => void} [change] */
function alarmsFor(change = () => {}) {
    const game = testGame();
    game.ships = [game.ships[0]];
    change(game);
    return {game, alarms: alarmList(game, navigation(game))};
}

test('alarmList', async (t) => {
    const cases = [
        ['nothing wrong at home', () => {}, []],
        ['a melting hull is a warning', (g) => Object.assign(g.ships[0], {temp: HULL_MELTING_K * 0.95}), ['heat']],
        ['a low hull is a warning', (g) => Object.assign(g.ships[0], {hp: 20}), ['hull']],
        ['a failing system is a caution', (g) => Object.assign(g.ships[0].systems, {sensors: 0.1}), ['system-sensors']],
        [
            'warnings come before cautions',
            (g) => {
                Object.assign(g.ships[0], {hp: 20});
                Object.assign(g.ships[0].systems, {engine: 0.1});
            },
            ['hull', 'system-engine'],
        ],
    ];
    for (const [name, change, want] of cases) {
        await t.test(name, () => {
            assert.deepEqual(
                alarmsFor(change).alarms.map((a) => a.id),
                want,
            );
        });
    }
});

test('a warning sounds every second until acknowledged, then stays lit and quiet', () => {
    const {game, alarms} = alarmsFor((g) => Object.assign(g.ships[0], {hp: 20}));
    const tones = () => game.sounds.filter((s) => s.name === 'alarm').length;
    for (let i = 0; i < 120; i++) {
        updateAlarms(game, alarms, false, 1);
    }
    assert.equal(tones(), 2);
    updateAlarms(game, alarms, true, 1);
    assert.ok(allAcknowledged(game, alarms));
    for (let i = 0; i < 120; i++) {
        updateAlarms(game, alarms, false, 1);
    }
    assert.equal(tones(), 2, 'quiet once acknowledged');
});

test('a caution sounds once when it appears, and again only if it clears and comes back', () => {
    const {game, alarms} = alarmsFor((g) => Object.assign(g.ships[0].systems, {weapons: 0.1}));
    const tones = () => game.sounds.filter((s) => s.name === 'alarm' && s.variant === 'caution').length;
    for (let i = 0; i < 200; i++) {
        updateAlarms(game, alarms, false, 1);
    }
    assert.equal(tones(), 1);
    updateAlarms(game, alarms, true, 1);
    updateAlarms(game, [], false, 1);
    assert.deepEqual(game.acknowledged, [], 'an alarm that clears is forgotten');
    updateAlarms(game, alarms, false, 1);
    assert.equal(tones(), 2);
});
