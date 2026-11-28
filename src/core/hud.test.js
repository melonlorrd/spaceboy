import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {formatHighScore, hudView, parseHighScore, percent} from './hud.js';

test('percent', async (t) => {
    const cases = [
        ['full', 100, 100, '100%'],
        ['empty', 0, 100, '0%'],
        ['rounds half up', 2.5, 100, '3%'],
        ['rounds down', 57.4, 100, '57%'],
        ['negative clamps to zero', -12, 100, '0%'],
        ['above max is shown as is', 150, 100, '150%'],
        ['other max', 75, 150, '50%'],
    ];
    for (const [name, value, max, want] of cases) {
        await t.test(name, () => {
            assert.equal(percent(value, max), want);
        });
    }
});

test('parseHighScore', async (t) => {
    const cases = [
        ['nothing stored', null, 0],
        ['empty', '', 0],
        ['zero', '0', 0],
        ['number', '15300', 15300],
        ['leading zeros', '007', 7],
        ['negative', '-5', 0],
        ['decimal', '12.5', 0],
        ['exponent', '1e3', 0],
        ['padded', ' 42', 0],
        ['words', 'abc', 0],
        ['beyond safe integers', '99999999999999999999', 0],
        ['largest safe integer', String(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER],
    ];
    for (const [name, text, want] of cases) {
        await t.test(name, () => {
            assert.equal(parseHighScore(text), want);
        });
    }
});

test('high score round-trips through storage text', () => {
    for (const score of [0, 1, 100, 4000, 123456, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
        assert.equal(parseHighScore(formatHighScore(score)), score);
    }
});

test('hudView', async (t) => {
    const cases = [
        [
            'fresh game',
            () => {},
            {
                health: '100%',
                fuel: '100%',
                speed: '0.000 c',
                weapons: '> PISTOL | EMPTY',
                bombs: '5',
                status: null,
                score: '0',
                highScore: '900',
            },
        ],
        [
            'second slot selected',
            (g) => {
                g.ships[0].weapons = ['smg', 'laser'];
                g.ships[0].weaponIndex = 1;
            },
            {weapons: 'SMG | > LASER'},
        ],
        ['speed as a fraction of light speed', (g) => Object.assign(g.ships[0], {vx: 21, vy: 28}), {speed: '0.500 c'}],
        ['deflector rounds seconds up', (g) => Object.assign(g.ships[0], {deflector: true, deflectorTimer: 61}), {status: 'DEFLECTOR: 2S'}],
        ['expired deflector shows nothing', (g) => Object.assign(g.ships[0], {deflector: true, deflectorTimer: 0}), {status: null}],
        ['dead player shows 0%', (g) => Object.assign(g.ships[0], {hp: -30}), {health: '0%'}],
        ['score', (g) => Object.assign(g, {score: 4200}), {score: '4200'}],
    ];
    for (const [name, change, want] of cases) {
        await t.test(name, () => {
            const game = testGame({highScore: 900});
            change(game);
            const view = hudView(game);
            for (const [field, value] of Object.entries(want)) {
                assert.equal(view[field], value, field);
            }
        });
    }
});
