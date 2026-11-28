// Difficulty levels and how the start screen picks one.

/**
 * @typedef {import('../types.js').Difficulty} Difficulty
 * @typedef {import('../types.js').DifficultyName} DifficultyName
 */

/** @type {Record<DifficultyName, Difficulty>} */
export const DIFFICULTIES = {
    easy: {maxEnemies: 5, spawnIntervalMs: 4500, initialEnemies: 3},
    medium: {maxEnemies: 8, spawnIntervalMs: 3200, initialEnemies: 5},
    hard: {maxEnemies: 14, spawnIntervalMs: 2000, initialEnemies: 8},
};

/**
 * Checks a difficulty name such as "hard" from the page.
 * @param {string | null} text
 * @returns {DifficultyName}
 */
export function parseDifficulty(text) {
    if (text === 'easy' || text === 'medium' || text === 'hard') {
        return text;
    }
    throw new Error(`invalid difficulty "${text}"`);
}

/**
 * On the start screen any key launches the game: 1 is easy, 3 is hard, anything else medium.
 * @param {string} key
 * @param {string} code
 * @returns {DifficultyName}
 */
export function difficultyForKey(key, code) {
    if (key === '1' || code === 'Digit1') {
        return 'easy';
    }
    if (key === '3' || code === 'Digit3') {
        return 'hard';
    }
    return 'medium';
}
