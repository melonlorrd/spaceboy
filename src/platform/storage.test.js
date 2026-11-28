import assert from 'node:assert/strict';
import {test} from 'node:test';

import {createStorage} from './storage.js';

/** A Storage stand-in whose methods can be made to throw, like Safari private mode. */
function fakeBacking({failReads = false, failWrites = false} = {}) {
    const data = new Map();
    return /** @type {Storage} */ (
        /** @type {unknown} */ ({
            getItem(key) {
                if (failReads) {
                    throw new Error('SecurityError');
                }
                return data.has(key) ? data.get(key) : null;
            },
            setItem(key, value) {
                if (failWrites) {
                    throw new Error('QuotaExceededError');
                }
                data.set(key, value);
            },
        })
    );
}

test('createStorage', async (t) => {
    const cases = [
        ['working storage', fakeBacking(), 'stored'],
        ['no storage at all', null, null],
        ['writes throw, reads fall back to memory', fakeBacking({failWrites: true, failReads: true}), 'stored'],
        ['writes throw, reads work', fakeBacking({failWrites: true}), null],
    ];
    for (const [name, backing, want] of cases) {
        await t.test(name, () => {
            const storage = createStorage(backing);
            assert.equal(storage.get('missing'), null);
            storage.set('key', 'stored');
            assert.equal(storage.get('key'), want);
        });
    }
});
