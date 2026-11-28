// The text shown in the HUD bar, worked out from the game state.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').HudView} HudView
 * @typedef {import('../types.js').Weapon} Weapon
 */

const LIGHT_HOURS_PER_UNIT = 0.42;
const FRAMES_PER_SECOND = 60;

/** @type {Record<Weapon, string>} */
const WEAPON_NAMES = {pistol: 'PISTOL', smg: 'SMG', laser: 'LASER', torpedo: 'TORPEDO'};

/**
 * @param {Game} game
 * @returns {HudView}
 */
export function hudView(game) {
    const p = game.ships[0];
    return {
        health: percent(p.hp, p.maxHp),
        fuel: percent(p.fuel, p.maxFuel),
        speed: `${(Math.hypot(p.vx, p.vy) * LIGHT_HOURS_PER_UNIT).toFixed(2)} LH`,
        weapons: p.weapons.map((w, i) => `${p.weaponIndex === i ? '> ' : ''}${w ? WEAPON_NAMES[w] : 'EMPTY'}`).join(' | '),
        bombs: String(p.bombs),
        status: p.deflector && p.deflectorTimer > 0 ? `DEFLECTOR: ${Math.ceil(p.deflectorTimer / FRAMES_PER_SECOND)}S` : null,
        score: String(game.score),
        highScore: String(game.highScore),
    };
}

/**
 * A whole-number percentage that never goes below zero, such as "57%".
 * @param {number} value
 * @param {number} max
 */
export function percent(value, max) {
    return `${Math.max(0, Math.round((value / max) * 100))}%`;
}

/**
 * Reads a stored high score; anything missing or malformed counts as 0.
 * @param {string | null} text
 */
export function parseHighScore(text) {
    if (text === null || !/^\d+$/.test(text)) {
        return 0;
    }
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : 0;
}

/** @param {number} score */
export function formatHighScore(score) {
    return String(score);
}
