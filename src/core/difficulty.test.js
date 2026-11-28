import assert from 'node:assert/strict';
import {test} from 'node:test';

import {DIFFICULTIES, difficultyForKey, parseDifficulty} from './difficulty.js';

test('parseDifficulty', async (t) => {
    const cases = [
        ['peaceful', 'peaceful', 'peaceful'],
        ['easy', 'easy', 'easy'],
        ['medium', 'medium', 'medium'],
        ['hard', 'hard', 'hard'],
        ['missing attribute', null, null],
        ['empty', '', null],
        ['wrong case', 'Hard', null],
        ['unknown', 'nightmare', null],
    ];
    for (const [name, text, want] of cases) {
        await t.test(name, () => {
            if (want === null) {
                assert.throws(() => parseDifficulty(text), /invalid difficulty/);
            } else {
                assert.equal(parseDifficulty(text), want);
            }
        });
    }
});

test('difficultyForKey', async (t) => {
    const cases = [
        ['0 is peaceful', '0', 'Digit0', 'peaceful'],
        ['1 is easy', '1', 'Digit1', 'easy'],
        ['shifted 1 on the 1 key is easy', '!', 'Digit1', 'easy'],
        ['3 is hard', '3', 'Digit3', 'hard'],
        ['2 is medium', '2', 'Digit2', 'medium'],
        ['enter is medium', 'Enter', 'Enter', 'medium'],
        ['numpad 1 types 1', '1', 'Numpad1', 'easy'],
    ];
    for (const [name, key, code, want] of cases) {
        await t.test(name, () => {
            assert.equal(difficultyForKey(key, code), want);
        });
    }
});

test('peaceful has no enemies at all', () => {
    const {peaceful} = DIFFICULTIES;
    assert.equal(peaceful.hostile, false);
    assert.equal(peaceful.maxEnemies, 0);
    assert.equal(peaceful.initialEnemies, 0);
    assert.equal(peaceful.enemyDamage, 0);
});

test('harder levels bring enemies that hit harder, aim better, notice sooner, with less repair', () => {
    const {easy, medium, hard} = DIFFICULTIES;
    assert.ok(easy.enemyDamage < medium.enemyDamage && medium.enemyDamage < hard.enemyDamage);
    assert.ok(easy.enemyAimError > medium.enemyAimError && medium.enemyAimError > hard.enemyAimError);
    assert.ok(easy.enemyFireRate < medium.enemyFireRate && medium.enemyFireRate < hard.enemyFireRate);
    assert.ok(easy.enemyAwareness < medium.enemyAwareness && medium.enemyAwareness < hard.enemyAwareness);
    assert.ok(easy.hullRepair > medium.hullRepair && medium.hullRepair > hard.hullRepair);
});

test('harder levels bring more enemies sooner', () => {
    const {easy, medium, hard} = DIFFICULTIES;
    assert.ok(easy.maxEnemies < medium.maxEnemies && medium.maxEnemies < hard.maxEnemies);
    assert.ok(easy.spawnIntervalMs > medium.spawnIntervalMs && medium.spawnIntervalMs > hard.spawnIntervalMs);
    assert.ok(easy.initialEnemies < medium.initialEnemies && medium.initialEnemies < hard.initialEnemies);
});
