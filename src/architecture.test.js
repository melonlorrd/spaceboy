// Checks the layering and purity rules from AGENTS.md against the source text.

import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {test} from 'node:test';

const SRC = import.meta.dirname;

/** Every non-test source file, with comments stripped, keyed by path relative to src/. */
const FILES = readdirSync(SRC, {recursive: true})
    .map(String)
    .filter((path) => path.endsWith('.js') && !path.endsWith('.test.js') && path !== 'testing.js')
    .map((path) => ({path: relative(SRC, join(SRC, path)), code: stripComments(readFileSync(join(SRC, path), 'utf8'))}));

test('core imports nothing outside core', () => {
    assertNone(layer('core/'), /from\s+['"]\.\.\/(?!types\.js)/, 'core must only import core and types.js');
});

test('ui imports only ui and core', () => {
    assertNone(layer('ui/'), /from\s+['"]\.\.\/(platform|input|main)/, 'ui must not depend on platform or the entry point');
});

test('platform imports nothing from the game', () => {
    assertNone(layer('platform/'), /from\s+['"]\.\.\//, 'platform must not depend on core, ui or the entry point');
});

test('core touches no browser APIs, clocks or randomness', () => {
    const banned = [
        [/\bdocument\b/, 'document'],
        [/\bwindow\b/, 'window'],
        [/\bnavigator\b/, 'navigator'],
        [/\blocalStorage\b|\bsessionStorage\b/, 'storage'],
        [/\bfetch\s*\(/, 'fetch'],
        [/\bDate\.now\b|\bnew Date\b/, 'the clock'],
        [/\bperformance\b/, 'performance'],
        [/\brequestAnimationFrame\b|\bsetTimeout\b|\bsetInterval\b/, 'timers'],
        [/\bMath\.random\b/, 'Math.random (use game.rng)'],
        [/\bAudioContext\b/, 'audio'],
        [/\bconsole\./, 'console'],
    ];
    for (const [pattern, what] of banned) {
        assertNone(layer('core/'), pattern, `core must not use ${what}`);
    }
});

test('ui reads no storage, network or clock of its own', () => {
    for (const [pattern, what] of [
        [/\blocalStorage\b|\bsessionStorage\b/, 'storage'],
        [/\bfetch\s*\(/, 'fetch'],
        [/\bDate\.now\b|\bnew Date\b|\bperformance\.now\b/, 'the clock (pass time in)'],
    ]) {
        assertNone(layer('ui/'), pattern, `ui must not use ${what}`);
    }
});

test('ui makes no canvases of its own; the entry point hands it a factory', () => {
    assertNone(layer('ui/'), /\bcreateElement\s*\(\s*['"]canvas|\bnew\s+OffscreenCanvas\b/, 'ui must draw on surfaces it is given');
});

test('nothing calls the network', () => {
    assertNone(FILES, /\bfetch\s*\(|XMLHttpRequest|WebSocket/, 'the game makes no network calls');
});

test('types.js holds only typedefs', () => {
    const types = FILES.find((f) => f.path === 'types.js');
    assert.ok(types);
    assert.equal(types.code.trim(), 'export {};');
});

test('every source file is reachable from main.js', () => {
    const reached = new Set(['main.js']);
    const queue = ['main.js'];
    while (queue.length > 0) {
        const next = queue.pop();
        const file = FILES.find((f) => f.path === next);
        for (const [, spec] of file?.code.matchAll(/from\s+['"](\.[^'"]+)['"]/g) ?? []) {
            const target = relative(SRC, join(SRC, file?.path ?? '', '..', spec));
            if (!reached.has(target)) {
                reached.add(target);
                queue.push(target);
            }
        }
    }
    const unused = FILES.map((f) => f.path).filter((path) => !reached.has(path) && path !== 'types.js');
    assert.deepEqual(unused, [], 'dead modules');
});

/** @param {string} prefix */
function layer(prefix) {
    return FILES.filter((f) => f.path.startsWith(prefix));
}

/**
 * @param {{path: string, code: string}[]} files
 * @param {RegExp} pattern
 * @param {string} message
 */
function assertNone(files, pattern, message) {
    const offenders = files.filter((f) => pattern.test(f.code)).map((f) => f.path);
    assert.deepEqual(offenders, [], message);
}

/**
 * Removes block and line comments; good enough for this codebase, which has no comment markers inside strings.
 * @param {string} code
 */
function stripComments(code) {
    return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
}
