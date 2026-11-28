import assert from 'node:assert/strict';
import {test} from 'node:test';

import {actionForKey, blocksDefault, createInputState, readControls, readStick, releaseAll} from './controls.js';

test('actionForKey', async (t) => {
    const cases = [
        ['lowercase letter', 'w', 'KeyW', 'up'],
        ['uppercase letter with shift held', 'W', 'KeyW', 'up'],
        ['AZERTY z types z on the W key', 'z', 'KeyW', 'up'],
        ['other layout, physical key matches', 'ц', 'KeyW', 'up'],
        ['arrow aims', 'ArrowUp', 'ArrowUp', 'aimUp'],
        ['space fires', ' ', 'Space', 'fire'],
        ['numpad enter fires', 'Enter', 'NumpadEnter', 'fire'],
        ['right shift boosts', 'Shift', 'ShiftRight', 'boost'],
        ['numpad 2 picks slot two', '2', 'Numpad2', 'weapon2'],
        ['escape pauses', 'Escape', 'Escape', 'pause'],
        ['b no longer does anything: bombs are gone', 'b', 'KeyB', null],
        ['r deploys or stows the radiators', 'r', 'KeyR', 'radiators'],
        ['t switches between radar and passive sensors', 't', 'KeyT', 'sensors'],
        ['c acknowledges alarms', 'c', 'KeyC', 'ack'],
        ['g switches between coasting and holding position', 'g', 'KeyG', 'hold'],
        ['unbound key', 'y', 'KeyY', null],
        ['empty event', '', '', null],
    ];
    for (const [name, key, code, want] of cases) {
        await t.test(name, () => {
            assert.equal(actionForKey(key, code), want);
        });
    }
});

test('blocksDefault', async (t) => {
    const cases = [
        ['movement', 'up', true],
        ['fire', 'fire', true],
        ['boost', 'boost', false],
        ['weapon slot keys keep browser shortcuts', 'weapon1', false],
    ];
    for (const [name, action, want] of cases) {
        await t.test(name, () => {
            assert.equal(blocksDefault(action), want);
        });
    }
});

test('readStick', async (t) => {
    const cases = [
        ['centred', 0, 0, {knobX: 0, knobY: 0, stick: {x: 0, y: 0, active: false}}],
        ['inside dead zone', 2, 0, {knobX: 2, knobY: 0, stick: {x: 2 / 44, y: 0, active: false}}],
        ['exactly at dead zone', 3, 0, {knobX: 3, knobY: 0, stick: {x: 3 / 44, y: 0, active: false}}],
        ['half way left', -22, 0, {knobX: -22, knobY: 0, stick: {x: -0.5, y: 0, active: true}}],
        ['at the rim', 0, 44, {knobX: 0, knobY: 44, stick: {x: 0, y: 1, active: true}}],
        ['dragged past the rim is clamped', 0, -88, {knobX: 0, knobY: -44, stick: {x: 0, y: -1, active: true}}],
        ['diagonal past the rim', 300, 400, {knobX: 26.4, knobY: 35.2, stick: {x: 0.6, y: 0.8, active: true}}],
    ];
    for (const [name, dx, dy, want] of cases) {
        await t.test(name, () => {
            const got = readStick(dx, dy, 44, 3);
            assert.ok(Math.abs(got.knobX - want.knobX) < 1e-9 && Math.abs(got.knobY - want.knobY) < 1e-9, JSON.stringify(got));
            assert.ok(Math.abs(got.stick.x - want.stick.x) < 1e-9 && Math.abs(got.stick.y - want.stick.y) < 1e-9);
            assert.equal(got.stick.active, want.stick.active);
        });
    }
});

test('readControls', async (t) => {
    const cases = [
        ['nothing held', {}, {move: {x: 0, y: 0}, moveHeld: false, aimKeys: null, aimPointer: null, fire: false}],
        ['opposite keys cancel but count as held', {held: ['left', 'right']}, {move: {x: 0, y: 0}, moveHeld: true}],
        ['arrow keys move and aim', {held: ['aimUp', 'aimRight']}, {move: {x: 1, y: -1}, aimKeys: {x: 1, y: -1}}],
        ['opposite arrows aim nowhere', {held: ['aimUp', 'aimDown']}, {aimKeys: {x: 0, y: 0}}],
        ['WASD and arrow on the same axis do not add up', {held: ['right', 'aimRight']}, {move: {x: 1, y: 0}}],
        ['tapped fire counts this frame', {pressed: ['fire']}, {fire: true}],
        ['mouse button fires', {mouse: {down: true}}, {fire: true}],
        ['fresh mouse aims', {mouse: {x: 10, y: 20, movedAt: 1000}, now: 3499}, {aimPointer: {x: 10, y: 20}}],
        ['mouse goes stale after 2.5 s', {mouse: {x: 10, y: 20, movedAt: 1000}, now: 3500}, {aimPointer: null}],
        ['never moved mouse', {mouse: {movedAt: null}, now: 0}, {aimPointer: null}],
        [
            'touch stick adds to keys',
            {held: ['right'], moveStick: {x: 0.5, y: -0.25, active: true}},
            {move: {x: 1.5, y: -0.25}, moveHeld: true},
        ],
        ['idle touch stick is ignored', {moveStick: {x: 0.5, y: 0.5, active: false}}, {move: {x: 0, y: 0}}],
        ['aim stick', {aimStick: {x: 0, y: 1, active: true}}, {aimStick: {x: 0, y: 1}}],
    ];
    for (const [name, setup, want] of cases) {
        await t.test(name, () => {
            const input = createInputState();
            for (const a of setup.held ?? []) input.held.add(a);
            for (const a of setup.pressed ?? []) input.pressed.add(a);
            Object.assign(input.mouse, setup.mouse ?? {});
            Object.assign(input.moveStick, setup.moveStick ?? {});
            Object.assign(input.aimStick, setup.aimStick ?? {});
            const got = readControls(input, setup.now ?? 0);
            for (const [field, value] of Object.entries(want)) {
                assert.deepEqual(got[field], value, field);
            }
        });
    }
});

test('releaseAll lets go of keys, mouse and sticks but keeps the mouse position', () => {
    const input = createInputState();
    input.held.add('fire');
    input.mouse = {x: 5, y: 6, down: true, movedAt: 1};
    input.moveStick = {x: 1, y: 0, active: true};
    releaseAll(input);
    assert.equal(input.held.size, 0);
    assert.deepEqual(input.mouse, {x: 5, y: 6, down: false, movedAt: 1});
    assert.deepEqual(input.moveStick, {x: 0, y: 0, active: false});
});
