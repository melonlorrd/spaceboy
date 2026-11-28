// Ellis wormholes: geodesic motion through the throat, and where something that goes in comes out.

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Wormhole} Wormhole
 * @typedef {import('../types.js').Throat} Throat
 * @typedef {import('../types.js').Vec} Vec
 * @typedef {{x: number, y: number, vx: number, vy: number, throat: Throat | null}} Traveller
 */

/** Mouths switch to wormhole coordinates this many throat radii out, where space is flat to about 1.5%. */
export const TRANSITION_FACTOR = 6;

const STEP_FRACTION = 0.05;
const MAX_SUBSTEPS = 64;

/**
 * The exit for a wormhole mouth. If the partner's sector is not loaded, the stored target position is used.
 * @param {Game} game
 * @param {Wormhole} wh
 * @returns {Vec}
 */
export function partnerOf(game, wh) {
    const mouth = game.wormholes.find((w) => w.id === wh.targetId);
    return mouth ? {x: mouth.x, y: mouth.y} : {x: wh.targetX, y: wh.targetY};
}

/**
 * The mouth whose transition region a point is inside, if any.
 * @param {Game} game
 * @param {number} x
 * @param {number} y
 */
export function mouthAt(game, x, y) {
    return game.wormholes.find((wh) => Math.hypot(x - wh.x, y - wh.y) < wh.throatRadius * TRANSITION_FACTOR) ?? null;
}

/**
 * Switches a traveller at flat-space position and velocity into the wormhole coordinates of a mouth:
 * proper radial distance l = sqrt(r^2 - b0^2) and the conserved angular momentum h = r x v.
 * @param {Traveller} t
 * @param {Wormhole} wh
 * @param {Vec} partner
 * @returns {Throat}
 */
export function enterThroat(t, wh, partner) {
    const dx = t.x - wh.x;
    const dy = t.y - wh.y;
    const r = Math.hypot(dx, dy);
    const b0 = wh.throatRadius;
    const l = Math.sqrt(Math.max(0, r * r - b0 * b0));
    const radialSpeed = r === 0 ? 0 : (dx * t.vx + dy * t.vy) / r;
    return {
        mouth: {x: wh.x, y: wh.y},
        other: partner,
        b0,
        l,
        // Something already at the throat leaves along its side at its full speed.
        dl: l === 0 ? Math.hypot(t.vx, t.vy) : (r * radialSpeed) / l,
        phi: Math.atan2(dy, dx),
        h: dx * t.vy - dy * t.vx,
        crossed: false,
    };
}

/**
 * Advances a traveller inside a throat by dt along the Ellis geodesic l'' = l h^2 / (b0^2 + l^2)^2,
 * phi' = h / (b0^2 + l^2), plus an optional thrust given in flat world axes.
 * Crossing l = 0 moves it to the other mouth. Updates the world position and velocity, and returns true once it leaves the region.
 * @param {Traveller & {throat: Throat}} t
 * @param {number} dt
 * @param {Vec} [thrust]
 */
export function stepThroat(t, dt, thrust = {x: 0, y: 0}) {
    const s = t.throat;
    const speed = Math.hypot(s.dl, s.h / Math.hypot(s.b0, s.l)) + Math.hypot(thrust.x, thrust.y) * dt;
    const steps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil((speed * dt) / (STEP_FRACTION * s.b0))));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
        const r2 = s.b0 * s.b0 + s.l * s.l;
        const radialX = Math.cos(s.phi);
        const radialY = Math.sin(s.phi);
        const thrustL = thrust.x * radialX + thrust.y * radialY;
        const thrustPhi = -thrust.x * radialY + thrust.y * radialX;
        s.dl += ((s.l * s.h * s.h) / (r2 * r2) + thrustL) * (h / 2);
        s.h += Math.sqrt(r2) * thrustPhi * h;
        s.l += s.dl * h;
        s.phi += (s.h / (s.b0 * s.b0 + s.l * s.l)) * h;
        const r2After = s.b0 * s.b0 + s.l * s.l;
        s.dl += ((s.l * s.h * s.h) / (r2After * r2After) + thrustL) * (h / 2);
        if (s.l < 0) {
            crossThroat(s);
        }
    }
    placeInWorld(t, s);
    return s.l > s.b0 * Math.sqrt(TRANSITION_FACTOR * TRANSITION_FACTOR - 1);
}

/**
 * The world position and velocity for wormhole coordinates, drawn at circumference radius r = sqrt(b0^2 + l^2).
 * @param {{x: number, y: number, vx: number, vy: number}} t
 * @param {Throat} s
 */
export function placeInWorld(t, s) {
    const r = Math.hypot(s.b0, s.l);
    const cos = Math.cos(s.phi);
    const sin = Math.sin(s.phi);
    const radialSpeed = (s.l * s.dl) / r;
    const tangentialSpeed = s.h / r;
    t.x = s.mouth.x + cos * r;
    t.y = s.mouth.y + sin * r;
    t.vx = cos * radialSpeed - sin * tangentialSpeed;
    t.vy = sin * radialSpeed + cos * tangentialSpeed;
}

/**
 * The lateral tidal acceleration per px of length on someone moving at speed v through an Ellis throat:
 * v^2 b0^2 / r^4 (Morris and Thorne 1988), largest at the throat itself.
 * @param {Throat} s
 * @param {number} v
 */
export function throatTide(s, v) {
    const r2 = s.b0 * s.b0 + s.l * s.l;
    return (v * v * s.b0 * s.b0) / (r2 * r2);
}

/**
 * Hands the traveller over to the other mouth. The two mouths face opposite ways, so whatever falls straight
 * into one keeps its heading out of the other.
 * @param {Throat} s
 */
function crossThroat(s) {
    const from = s.mouth;
    s.mouth = s.other;
    s.other = from;
    s.l = -s.l;
    s.dl = -s.dl;
    s.phi += Math.PI;
    s.crossed = !s.crossed;
}
