// Wormhole pairing: where something that falls into one mouth comes out.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Wormhole} Wormhole
 */

const DEFAULT_THROAT = 36;

/**
 * The exit for a wormhole mouth. If the partner's sector is not loaded, the stored target position is used and mouth is null.
 * @param {Game} game
 * @param {Wormhole} wh
 * @returns {{x: number, y: number, radius: number, mouth: Wormhole | null}}
 */
export function partnerOf(game, wh) {
    const mouth = game.wormholes.find((w) => w.id === wh.targetId) ?? null;
    if (mouth) {
        return {x: mouth.x, y: mouth.y, radius: mouth.throatRadius, mouth};
    }
    return {x: wh.targetX, y: wh.targetY, radius: DEFAULT_THROAT, mouth: null};
}
