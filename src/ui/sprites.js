// Offscreen canvases painted once and reused, such as ship hulls, star and planet surfaces and asteroid relief, and a
// store for the expensive data behind them. Canvases come from a factory the entry point passes in.

/**
 * @typedef {{canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D}} Surface
 * @typedef {(width: number, height: number) => Surface} MakeSurface
 * @typedef {{
 *   get(id: string, key: string, width: number, height: number, paint: (surface: Surface) => void): Surface,
 *   remember<T>(id: string, compute: () => T): T,
 *   make: MakeSurface,
 * }} Sprites
 */

const MAX_SURFACES = 400;
const MAX_DATA = 300;

/**
 * @param {MakeSurface} make
 * @returns {Sprites}
 */
export function createSprites(make) {
    /** @type {Map<string, {key: string, surface: Surface}>} */
    const surfaces = new Map();
    /** @type {Map<string, unknown>} */
    const data = new Map();
    return {
        make,
        get(id, key, width, height, paint) {
            const slot = surfaces.get(id);
            if (slot && slot.key === key && slot.surface.canvas.width === width && slot.surface.canvas.height === height) {
                surfaces.delete(id);
                surfaces.set(id, slot);
                return slot.surface;
            }
            const surface =
                slot && slot.surface.canvas.width === width && slot.surface.canvas.height === height ? slot.surface : make(width, height);
            surface.ctx.clearRect(0, 0, width, height);
            paint(surface);
            surfaces.delete(id);
            surfaces.set(id, {key, surface});
            evict(surfaces, MAX_SURFACES);
            return surface;
        },
        remember(id, compute) {
            if (!data.has(id)) {
                data.set(id, compute());
                evict(data, MAX_DATA);
            }
            return /** @type {ReturnType<typeof compute>} */ (data.get(id));
        },
    };
}

/**
 * Puts core's pixels onto a surface.
 * @param {Surface} surface
 * @param {(pixels: import('../types.js').Pixels) => void} fill
 */
export function paintPixels(surface, fill) {
    const {width, height} = surface.canvas;
    const image = surface.ctx.createImageData(width, height);
    fill(image);
    surface.ctx.putImageData(image, 0, 0);
}

/**
 * Snaps light sources to a few directions and brightness levels, so a sprite lit by them is only redrawn when the
 * light visibly changes. Angles come out relative to frame. Returns the snapped lights and a cache key for them.
 * @param {import('../types.js').LightSource[]} sources
 * @param {number} angleStep radians
 * @param {number} frame
 */
export function snapLights(sources, angleStep, frame) {
    const lights = sources.map((l) => {
        const turn = Math.round((l.angle - frame) / angleStep);
        const level = Math.round(Math.sqrt(l.intensity) * 8);
        return {angle: turn * angleStep, intensity: (level / 8) ** 2, kelvin: Math.round(l.kelvin / 500) * 500, key: `${turn}:${level}`};
    });
    return {lights, key: lights.map((l) => `${l.key}:${l.kelvin}`).join('|')};
}

/**
 * Drops the least recently used entries beyond max.
 * @param {Map<string, unknown>} map
 * @param {number} max
 */
function evict(map, max) {
    while (map.size > max) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) {
            return;
        }
        map.delete(oldest);
    }
}
