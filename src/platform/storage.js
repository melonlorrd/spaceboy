// Key-value storage backed by localStorage, falling back to memory where storage is blocked (file:// or private mode).

/** @typedef {{get(key: string): string | null, set(key: string, value: string): void}} KeyValueStore */

/**
 * @param {Storage | null} backing usually window.localStorage
 * @returns {KeyValueStore}
 */
export function createStorage(backing) {
    /** @type {Map<string, string>} */
    const memory = new Map();
    return {
        get(key) {
            try {
                return backing ? backing.getItem(key) : (memory.get(key) ?? null);
            } catch {
                return memory.get(key) ?? null;
            }
        },
        set(key, value) {
            try {
                backing?.setItem(key, value);
            } catch {
                memory.set(key, value);
            }
        },
    };
}

/** Reads window.localStorage, which itself throws when storage is disabled. */
export function browserStorage() {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}
