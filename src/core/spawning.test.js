import assert from 'node:assert/strict';
import {test} from 'node:test';

import {idleControls, runFrames, testGame} from '../testing.js';
import {enemyCap, enemyClassesFor} from './spawning.js';

test('enemyCap', async (t) => {
    const cases = [
        ['no kills', 8, 0, 8],
        ['eleven kills', 8, 11, 8],
        ['twelve kills', 8, 12, 9],
        ['many kills hit the ceiling', 8, 500, 16],
        ['hard starts near the ceiling', 14, 36, 16],
    ];
    for (const [name, base, kills, want] of cases) {
        await t.test(name, () => {
            assert.equal(enemyCap(base, kills), want);
        });
    }
});

test('enemyClassesFor', async (t) => {
    const cases = [
        ['opening', 0, ['grunt', 'grunt', 'assault']],
        ['one before snipers', 5, ['grunt', 'grunt', 'assault']],
        ['snipers join', 6, ['grunt', 'grunt', 'assault', 'assault', 'sniper']],
        ['veterans', 14, ['grunt', 'grunt', 'assault', 'assault', 'sniper', 'sniper', 'assault']],
    ];
    for (const [name, kills, want] of cases) {
        await t.test(name, () => {
            assert.deepEqual(enemyClassesFor(kills), want);
        });
    }
});

test('the opening wave and later arrivals respect the difficulty', async (t) => {
    const cases = [
        ['peaceful', 'peaceful', 0, 0],
        ['easy', 'easy', 1, 3],
        ['medium', 'medium', 3, 6],
        ['hard', 'hard', 6, 12],
    ];
    for (const [name, difficulty, opening, cap] of cases) {
        await t.test(name, () => {
            const game = testGame({difficulty});
            assert.equal(game.ships.length - 1, opening);
            game.ships[0].hp = 1e9;
            runFrames(game, 60 * 60, () => idleControls());
            const alive = game.ships.filter((s) => !s.isPlayer && s.hp > 0).length;
            assert.ok(alive <= Math.min(16, cap + Math.floor(game.kills / 12)), `${alive} enemies alive`);
        });
    }
});
