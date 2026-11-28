// Copies the files the browser needs into dist/, leaving out tests and dev tooling.

import {cpSync, existsSync, rmSync} from 'node:fs';
import {basename, join} from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'dist');
const ENTRIES = ['index.html', 'style.css', 'src', 'assets'];

rmSync(OUT, {recursive: true, force: true});
for (const entry of ENTRIES) {
    cpSync(join(ROOT, entry), join(OUT, entry), {recursive: true, filter: (path) => !isTestFile(path)});
}
if (!existsSync(join(OUT, 'src', 'main.js'))) {
    throw new Error(`build is missing "${join(OUT, 'src', 'main.js')}"`);
}
console.log(`built ${OUT}`);

/** @param {string} path */
function isTestFile(path) {
    const name = basename(path);
    return name.endsWith('.test.js') || name === 'testing.js';
}
