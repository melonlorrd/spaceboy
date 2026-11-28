import assert from 'node:assert/strict';
import {test} from 'node:test';

import {touchLayout} from './touch.js';

test('touchLayout', async (t) => {
    const cases = [
        ['desktop default', false, true, false, {sticks: false, actions: false, label: 'DESKTOP'}],
        ['desktop with sticks switched on', false, true, true, {sticks: true, actions: true, label: 'TOUCH: ON'}],
        ['narrow desktop window', false, false, false, {sticks: true, actions: true, label: 'TOUCH: ON'}],
        ['narrow desktop window, floating', false, false, true, {sticks: false, actions: true, label: 'TOUCH: FLOAT'}],
        ['phone, fixed sticks', true, false, false, {sticks: true, actions: true, label: 'TOUCH: ON'}],
        ['phone, floating sticks', true, false, true, {sticks: false, actions: true, label: 'TOUCH: FLOAT'}],
        ['touch laptop, wide', true, true, true, {sticks: false, actions: true, label: 'TOUCH: FLOAT'}],
    ];
    for (const [name, hasTouch, wide, floating, want] of cases) {
        await t.test(name, () => {
            assert.deepEqual(touchLayout({hasTouch, wide, floating}), want);
        });
    }
});
