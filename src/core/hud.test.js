import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {C} from './gravity.js';
import {formatHighScore, hudView, parseHighScore, percent, systemState} from './hud.js';
import {createShip} from './ship.js';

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
                hull: '100%',
                deltaV: '0.22 c',
                speed: '0.000 c',
                weapons: '> BLASTER | EMPTY',
                bombs: '5',
                radiators: 'RAD STOWED',
                sensors: 'RADAR ACTIVE',
                status: null,
                score: '0',
                highScore: '900',
                twr: null,
                orbit: null,
                shipClock: null,
                target: null,
            },
        ],
        [
            'second slot selected',
            (g) => {
                g.ships[0].weapons = ['smg', 'laser'];
                g.ships[0].weaponIndex = 1;
            },
            {weapons: 'REPEATER | > LASER'},
        ],
        [
            'an overheated laser says so',
            (g) => Object.assign(g.ships[0], {weapons: ['laser', null], laserLocked: true}),
            {weapons: '> LASER HOT | EMPTY'},
        ],
        ['speed as a fraction of light speed', (g) => Object.assign(g.ships[0], {vx: C * 0.3, vy: C * 0.4}), {speed: '0.500 c'}],
        ['deflector rounds seconds up', (g) => Object.assign(g.ships[0], {deflector: true, deflectorTimer: 61}), {status: 'DEFLECTOR 2 s'}],
        ['expired deflector shows nothing', (g) => Object.assign(g.ships[0], {deflector: true, deflectorTimer: 0}), {status: null}],
        ['dead player shows 0%', (g) => Object.assign(g.ships[0], {hp: -30}), {hull: '0%', hullLevel: 'warning'}],
        ['an empty tank has no delta-v', (g) => Object.assign(g.ships[0], {fuel: 0}), {deltaV: '0.00 c', deltaVFraction: 0}],
        [
            'deployed radiators and passive sensors',
            (g) => Object.assign(g.ships[0], {radiators: true, activeSensors: false}),
            {radiators: 'RAD DEPLOYED', sensors: 'PASSIVE IR'},
        ],
        ['a hot hull turns the gauge amber', (g) => Object.assign(g.ships[0], {temp: 1650}), {heat: '1650 K', heatLevel: 'caution'}],
        ['a hull near melting turns it red', (g) => Object.assign(g.ships[0], {temp: 1850}), {heatLevel: 'warning'}],
        ['score', (g) => Object.assign(g, {score: 4200}), {score: '4200'}],
    ];
    for (const [name, change, want] of cases) {
        await t.test(name, () => {
            const game = testGame({highScore: 900});
            game.ships = [Object.assign(game.ships[0], {vx: 0, vy: 0})];
            change(game);
            const view = hudView(game);
            for (const [field, value] of Object.entries(want)) {
                assert.deepEqual(view[field], value, field);
            }
        });
    }
});

test('hudView shows engine margin, clocks and orbits only when they matter', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    const home = hudView(game);
    assert.equal(home.twr, null);
    assert.match(home.navSummary, /^TWR [\d.]+ · CLOCK x[\d.]+$/, 'the hull is warm at home, so it shows in full instead');
    assert.match(home.orbit ?? '', /^Pe /, 'the game starts on an orbit round the Sun');
    const hole = game.sectors.get('1,1')?.blackHoles[0];
    assert.ok(hole);
    Object.assign(game.ships[0], {x: hole.x + hole.rs * 7.5 - 19, y: hole.y - 19, vx: 0, vy: 0});
    const deep = hudView(game);
    assert.match(deep.twr ?? '', /^TWR 0\./);
    assert.match(deep.shipClock ?? '', /^SHIP /);
    assert.match(deep.orbit ?? '', /^PLUNGING/);
});

test('hudView puts the loudest alarm first and counts the rest', () => {
    const game = testGame();
    game.ships = [game.ships[0]];
    Object.assign(game.ships[0], {hp: 10, temp: 1900});
    const view = hudView(game);
    assert.equal(view.alarm?.level, 'warning');
    assert.equal(view.alarm?.id, 'heat');
    assert.equal(view.alarmCount, '+1');
    assert.equal(view.acknowledged, false);
    game.acknowledged = ['heat', 'hull'];
    const quiet = hudView(game);
    assert.equal(quiet.acknowledged, true);
});

test('hudView describes the locked target', () => {
    const game = testGame();
    const player = Object.assign(game.ships[0], {vx: 0, vy: 0});
    const enemy = createShip(player.x + 300, player.y, false, 'sniper');
    enemy.vx = -7;
    game.ships = [player, enemy];
    player.aimAngle = 0;
    const view = hudView(game);
    assert.equal(view.target?.name, 'SNIPER');
    assert.match(view.target?.closing ?? '', /^Vc \+0\.025 c$/);
    assert.match(view.target?.closest ?? '', /^TCA 0\.7 s$/);
    assert.equal(view.target?.hull, 1);
});

test('systemState', async (t) => {
    const cases = [
        ['working', 1, 'ok'],
        ['just caution', 0.59, 'caution'],
        ['at the caution line', 0.6, 'ok'],
        ['failing', 0.2, 'fail'],
        ['wrecked', 0, 'fail'],
    ];
    for (const [name, health, want] of cases) {
        await t.test(name, () => {
            assert.equal(systemState(health), want);
        });
    }
});
