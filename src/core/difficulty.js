// Difficulty levels and how the start screen picks one.

/**
 * @typedef {import('../types.js').Difficulty} Difficulty
 * @typedef {import('../types.js').DifficultyName} DifficultyName
 */

/**
 * Peaceful is a spectator mode for exploring: no enemies, and the player is a ghost that nothing can hurt or pull. Easy brings few enemies who aim
 * badly, notice you late and hit softly, and patches the hull back quickly; hard is the game at full strength.
 * @type {Record<DifficultyName, Difficulty>}
 */
export const DIFFICULTIES = {
    peaceful: {
        hostile: false,
        spectator: true,
        maxEnemies: 0,
        spawnIntervalMs: Infinity,
        initialEnemies: 0,
        enemyDamage: 0,
        enemyAimError: 1,
        enemyFireRate: 0,
        enemyAwareness: 1,
        hullRepair: 0.03,
    },
    easy: {
        hostile: true,
        spectator: false,
        maxEnemies: 3,
        spawnIntervalMs: 9000,
        initialEnemies: 1,
        enemyDamage: 0.4,
        enemyAimError: 2.5,
        enemyFireRate: 0.35,
        enemyAwareness: 0.6,
        hullRepair: 0.02,
    },
    medium: {
        hostile: true,
        spectator: false,
        maxEnemies: 6,
        spawnIntervalMs: 4500,
        initialEnemies: 3,
        enemyDamage: 0.7,
        enemyAimError: 1.5,
        enemyFireRate: 0.7,
        enemyAwareness: 0.85,
        hullRepair: 0.008,
    },
    hard: {
        hostile: true,
        spectator: false,
        maxEnemies: 12,
        spawnIntervalMs: 2500,
        initialEnemies: 6,
        enemyDamage: 1,
        enemyAimError: 1,
        enemyFireRate: 1,
        enemyAwareness: 1,
        hullRepair: 0,
    },
};

/**
 * Checks a difficulty name such as "hard" from the page.
 * @param {string | null} text
 * @returns {DifficultyName}
 */
export function parseDifficulty(text) {
    if (text === 'peaceful' || text === 'easy' || text === 'medium' || text === 'hard') {
        return text;
    }
    throw new Error(`invalid difficulty "${text}"`);
}

/**
 * On the start screen any key launches the game: 0 is peaceful, 1 easy, 3 hard, anything else medium.
 * @param {string} key
 * @param {string} code
 * @returns {DifficultyName}
 */
export function difficultyForKey(key, code) {
    if (key === '0' || code === 'Digit0') {
        return 'peaceful';
    }
    if (key === '1' || code === 'Digit1') {
        return 'easy';
    }
    if (key === '3' || code === 'Digit3') {
        return 'hard';
    }
    return 'medium';
}
