# How to write code here

Rules for AI agents and humans working on this project. Plain JavaScript, type-checked, thoroughly tested, few dependencies.

## How to work

- **Do what was asked, nothing more.** No unrequested features, refactors, renames or cleanups. Mention them instead.
- **Smallest change that works.** No speculative interfaces, options or abstractions for later.
- **Don't add files** unless the task needs them.
- **No new dependencies** without asking. Prefer Node's built-in modules (`node:test`, `node:assert/strict`, `node:fs`, `node:path`, `node:crypto`).
- **Ask** when a requirement is ambiguous.
- **Keep docs true in the same task.** User-visible behaviour, architecture and setup docs get updated with the code that changes them.
- **Done means** lint, format check, type check and all tests pass, and the build succeeds. Run the formatter to fix formatting.
- **Git:** read-only commands (`status`, `diff`, `log`, `show`, `blame`) are fine. Commit, push, branch, reset, stash and the like need explicit permission each time. When done, summarize what changed and why, suggest a commit message, and stop.

## Language and types

- Plain JavaScript ES modules (`"type": "module"`). No TypeScript source and no build step for types.
- Types are JSDoc, checked by `tsc` with `allowJs`, `checkJs`, `noEmit` and `strict`. Test files are excluded from type checking.

    ```json
    {
        "compilerOptions": {
            "allowJs": true,
            "checkJs": true,
            "noEmit": true,
            "strict": true,
            "noImplicitAny": false,
            "useUnknownInCatchVariables": false,
            "skipLibCheck": true,
            "target": "es2023",
            "module": "esnext",
            "moduleResolution": "bundler"
        },
        "include": ["src"],
        "exclude": ["src/**/*.test.js"]
    }
    ```
- Shared shapes live in one `types.js` file that holds only `@typedef`s and ends with `export {};`. Each typedef gets a one-line description when its name isn't enough.

    ```js
    // Shapes shared across the codebase, as JSDoc types for the type checker. This file has no code.

    /**
     * One stored record and when it last changed.
     * @typedef {{id: string, name: string, updated: string}} Item
     *
     * The async key-value store the app keeps its data in.
     * @typedef {{load(): Promise<Record<string, unknown>>, save(entries: Record<string, unknown>): Promise<void>}} Store
     */

    export {};
    ```
- Use `@param` tags only where inference fails or the shape isn't obvious (options objects, optional arguments). Cast with `/** @type {X} */ (expr)`, for example on DOM lookups.

## JSDoc and comments

- **Readable code over comments.** Good names and small functions come first.
- Comment only a non-obvious _why_, in one short sentence. Never narrate _what_ the code does.
- Exported functions get a one-line `/** ... */` summary only when the name isn't enough. Give a concrete example when it helps: `/** Parses a duration such as "1h30m" into seconds. */`
- Each file may open with one `//` line saying what the module is for.
- No commented-out code.

## Code style

- Small functions and focused files, each doing one thing.
- Throw `Error` with a clear message that includes the bad value: ``throw new Error(`invalid duration "${text}"`)``. Core logic never swallows errors.
- Validate at the boundaries (parsing, user input, network, storage). Trust values inside.
- Constants are `UPPER_SNAKE` at the top of the file. Private helpers are unexported functions below the exports that use them.
- Prefer pure functions. Pass time, randomness, storage and `fetch` in as parameters, so tests control them.
- Values that must be exact (money, counts, IDs) never go through floating point.
- Formatting and linting: Biome, with these settings:

    ```json
    {
        "formatter": {"indentStyle": "space", "indentWidth": 4, "lineWidth": 140},
        "javascript": {
            "formatter": {"quoteStyle": "single", "bracketSpacing": false, "trailingCommas": "all", "arrowParentheses": "always"}
        },
        "linter": {"rules": {"recommended": true}}
    }
    ```

## Architecture

- Layers depend in one direction only, for example `ui -> core -> nothing`. A `platform/` layer wraps browser or OS APIs, and the entry point passes it into `core`.
- **`core` is pure:** no DOM, `window`, storage, global `fetch` or `Date.now()`/`new Date()`. Everything comes in as parameters.
- **`ui` only renders:** no business logic or calculations. It shows what `core` hands it.
- Network calls go only to hosts the project explicitly allows. Tests pass a fake `fetch`.

## Testing

- `node:test` with `node:assert/strict`. No test framework dependency.
- Tests sit next to their module as `name.test.js`, and fixtures go in `testdata/`. Run them all with `node --test "src/**/*.test.js"`.
- **Table-driven:** an array of `[name, input..., want]` rows, looped into subtests. Use `want = null` to mean "throws".

    ```js
    import assert from 'node:assert/strict';
    import {test} from 'node:test';

    import {parseDuration} from './duration.js';

    test('parseDuration', async (t) => {
        const cases = [
            ['hours and minutes', '1h30m', 5400],
            ['seconds only', '45s', 45],
            ['zero', '0s', 0],
            ['empty', '', null],
            ['negative', '-5m', null],
            ['unknown unit', '3d', null],
        ];
        for (const [name, text, want] of cases) {
            await t.test(name, () => {
                if (want === null) {
                    assert.throws(() => parseDuration(text));
                } else {
                    assert.equal(parseDuration(text), want);
                }
            });
        }
    });
    ```
- **Core needs thorough tests, edge cases included:** empty input, zero, negatives, limits and overflow, malformed input, rounding, time zones and DST, ordering and ties, retries and failures.
- Add **round-trip tests** for every parse/format pair: `parse(format(x))` equals `x` over a spread of values.
- Shared fakes (an in-memory store, a fake remote with `failNext(err)` to inject failures) go in one `testing.js`. Use them instead of mocks scattered across tests.
- **Architecture test** (`src/architecture.test.js`): read every non-test source file with `node:fs` and assert, ignoring comments, that the rules above hold. Examples: no `ui/` imports from `core/`, and no browser globals or `Date.now()` in `core/`. Add a rule here whenever you add one to this doc.

    ```js
    test('core imports nothing from ui', () => {
        assertNone(layer('core/'), /from\s+['"][^'"]*\/ui\//, 'core must not depend on ui');
    });
    ```
- **UI smoke test** (if there is a UI): render every screen and dialog in `happy-dom`, both empty and with a full dataset. Fail on thrown errors, and on `null`, `undefined`, `NaN` or `[object Object]` appearing in page text.
- Never point tests or dev builds at real user data.

## Environment

- Pin tools in a dev shell (for example a Nix flake with `nix develop`). Never install globally.
- Expose a few named helpers and use them: `dev`, `check` (lint + format check + `tsc -p .` + tests), `fmt`, `build`. New helpers go in the same place.

## Docs

- Markdown with no emoji. Diagrams are Mermaid. Keep docs short: headings, short paragraphs, lists and tables.
- Docs describe what exists now. Plans and roadmap live in one place only.

## This project

- Layers: `src/main.js` (entry) wires `src/platform/` (browser APIs) and `src/ui/` (canvas and DOM rendering) to `src/core/` (pure game logic). `ui -> core`, `platform -> nothing`, `core -> nothing`.
- `core` also never calls `Math.random()`: the game state carries an injected `rng`, and tests pass a seeded one from `src/testing.js`.
- Helpers live in `flake.nix` (`nix develop`, then `dev`, `check`, `fmt`, `build`) and call the matching `npm run` scripts.
- Architecture and mechanics are documented in `README.md`.
