// Gravitational lensing: where a background star appears when light bends around a wormhole or black hole.

/**
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').BlackHole} BlackHole
 * @typedef {{x: number, y: number, visible: boolean, stretch: number, angle: number, brightness: number}} Lensed
 */

/**
 * Where a point at (x, y) appears to an observer, how much it is smeared, and whether a horizon hides it.
 * @param {Wormhole[]} wormholes
 * @param {BlackHole[]} blackHoles
 * @param {number} x
 * @param {number} y
 * @returns {Lensed}
 */
export function lensPoint(wormholes, blackHoles, x, y) {
    /** @type {Lensed} */
    const out = {x, y, visible: true, stretch: 1, angle: 0, brightness: 1};
    for (const wh of wormholes) {
        bend(out, wh.x, wh.y, wh.throatRadius, wh.lensRadius, {spread: 4, maxStretch: 3.5, glow: 1.2, falloff: 0.75, maxBrightness: 2.5});
    }
    for (const bh of blackHoles) {
        bend(out, bh.x, bh.y, bh.shadowRadius, bh.gravityRadius * 0.75, {
            spread: 6,
            maxStretch: 4.5,
            glow: 2.2,
            falloff: 0.8,
            maxBrightness: 3,
        });
    }
    return out;
}

/**
 * Pushes the apparent point outwards from a lens of core radius r0 that bends light out to lensRadius.
 * @param {Lensed} out
 * @param {number} lx
 * @param {number} ly
 * @param {number} r0
 * @param {number} lensRadius
 * @param {{spread: number, maxStretch: number, glow: number, falloff: number, maxBrightness: number}} lens
 */
function bend(out, lx, ly, r0, lensRadius, lens) {
    const dx = out.x - lx;
    const dy = out.y - ly;
    const dist = Math.hypot(dx, dy);
    if (dist < r0) {
        out.visible = false;
        return;
    }
    if (dist >= lensRadius) {
        return;
    }
    const apparent = (dist + Math.sqrt(dist * dist + lens.spread * r0 * r0)) * 0.5;
    out.x = lx + (dx / dist) * apparent;
    out.y = ly + (dy / dist) * apparent;
    out.stretch = Math.min(lens.maxStretch, apparent / dist);
    out.angle = Math.atan2(dy, dx) + Math.PI / 2;
    out.brightness = Math.min(lens.maxBrightness, 1 + (r0 * r0 * lens.glow) / (dist * dist - r0 * r0 * lens.falloff + 1));
}
