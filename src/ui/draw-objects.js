// Drawing asteroids, crates, projectiles, particles and floating text.

/**
 * @typedef {import('../types.js').Asteroid} Asteroid
 * @typedef {import('../types.js').Crate} Crate
 * @typedef {import('../types.js').CrateKind} CrateKind
 * @typedef {import('../types.js').Projectile} Projectile
 * @typedef {import('../types.js').Particle} Particle
 * @typedef {import('../types.js').FloatingText} FloatingText
 */

const TAU = Math.PI * 2;
const FONT = '"Iosevka Charon", sans-serif';
const LASER_TRAIL_FRAMES = 15;
const MOLTEN_STRETCH = 1.15;

/** @type {Record<CrateKind, {color: string, label: string}>} */
const CRATE_LOOKS = {
    durability: {color: '#2ecc71', label: 'DUR'},
    deflector: {color: '#9b59b6', label: 'DEF'},
    bomb: {color: '#e67e22', label: 'BMB'},
    smg: {color: '#3498db', label: 'SMG'},
    laser: {color: '#3498db', label: 'LSR'},
    torpedo: {color: '#3498db', label: 'TOR'},
    pistol: {color: '#3498db', label: ''},
};

/**
 * A cratered rock lit from the direction of the nearest star, glowing molten when tides stretch it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Asteroid} ast
 * @param {number} light direction towards the light source, in radians
 */
export function drawAsteroid(ctx, ast, light) {
    ctx.save();
    ctx.translate(ast.x, ast.y);
    if (ast.stretch) {
        ctx.rotate(ast.stretch.angle);
        ctx.scale(ast.stretch.ratio, 1 / Math.sqrt(ast.stretch.ratio));
        ctx.rotate(-ast.stretch.angle);
    }
    ctx.rotate(ast.angle);
    const local = light - ast.angle;
    const lx = Math.cos(local);
    const ly = Math.sin(local);
    const r = ast.radius * 1.2;
    const molten = ast.stretch !== null && ast.stretch.ratio > MOLTEN_STRETCH;

    if (molten) {
        const heat = ctx.createRadialGradient(0, 0, 1, 0, 0, ast.radius);
        heat.addColorStop(0, '#ffffff');
        heat.addColorStop(0.35, '#fef08a');
        heat.addColorStop(0.7, '#f59e0b');
        heat.addColorStop(1, '#ef4444');
        ctx.fillStyle = heat;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8 * Math.min(1, ((ast.stretch?.ratio ?? 1) - MOLTEN_STRETCH) / 2);
    } else {
        const rock = ctx.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r);
        rock.addColorStop(0, '#8a8580');
        rock.addColorStop(0.5, '#57524d');
        rock.addColorStop(1, '#2a2724');
        ctx.fillStyle = rock;
    }
    rockOutline(ctx, ast.vertices);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    rockOutline(ctx, ast.vertices);
    ctx.clip();
    for (const crater of ast.craters) {
        const floor = ctx.createRadialGradient(
            crater.x - lx * crater.r * 0.4,
            crater.y - ly * crater.r * 0.4,
            0,
            crater.x,
            crater.y,
            crater.r,
        );
        floor.addColorStop(0, molten ? 'rgba(127, 29, 29, 0.6)' : 'rgba(20, 18, 16, 0.75)');
        floor.addColorStop(0.75, molten ? 'rgba(194, 65, 12, 0.3)' : 'rgba(40, 37, 34, 0.45)');
        floor.addColorStop(1, 'rgba(160, 150, 140, 0.25)');
        ctx.fillStyle = floor;
        ctx.beginPath();
        ctx.arc(crater.x, crater.y, crater.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 210, 200, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(crater.x, crater.y, crater.r, local + Math.PI - 1.2, local + Math.PI + 1.2);
        ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = molten ? 'rgba(254, 240, 138, 0.8)' : 'rgba(10, 9, 8, 0.7)';
    ctx.lineWidth = 1.5;
    rockOutline(ctx, ast.vertices);
    ctx.stroke();
    ctx.restore();
}

/**
 * A supply canister: a beveled metal case with a coloured band, a label and a soft beacon glow.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Crate} crate
 */
export function drawCrate(ctx, crate) {
    const look = CRATE_LOOKS[crate.kind];
    const {w, h} = crate;
    ctx.save();
    ctx.translate(crate.x, crate.y + Math.sin(crate.bob) * 4);

    ctx.save();
    ctx.globalAlpha = 0.25 + Math.sin(crate.bob * 2) * 0.1;
    const beacon = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 1.2);
    beacon.addColorStop(0, look.color);
    beacon.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beacon;
    ctx.fillRect(-w * 0.7, -h * 0.7, w * 2.4, h * 2.4);
    ctx.restore();

    const metal = ctx.createLinearGradient(0, 0, 0, h);
    metal.addColorStop(0, '#e5e7eb');
    metal.addColorStop(0.5, '#9ca3af');
    metal.addColorStop(1, '#4b5563');
    ctx.fillStyle = metal;
    bevelBox(ctx, 0, 0, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = look.color;
    bevelBox(ctx, 3, 3, w - 6, h - 6, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(3, 3, w - 6, (h - 6) * 0.35);

    ctx.fillStyle = '#111827';
    for (const [px, py] of [
        [2.5, 2.5],
        [w - 2.5, 2.5],
        [2.5, h - 2.5],
        [w - 2.5, h - 2.5],
    ]) {
        ctx.beginPath();
        ctx.arc(px, py, 1, 0, TAU);
        ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `10px ${FONT}`;
    ctx.fillText(look.label, w / 2, h / 2 + 1);
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Projectile} p
 */
export function drawProjectile(ctx, p) {
    if (p.kind === 'laser') {
        for (const path of p.paths) {
            drawLaserTrail(ctx, path, p.timer);
        }
    } else if (p.kind === 'torpedo') {
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
    } else if (p.kind === 'bomb') {
        ctx.fillStyle = Math.floor(p.timer) % 15 < 7 ? '#e74c3c' : '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();
    } else {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Particle} p
 */
export function drawParticle(ctx, p) {
    const alpha = Math.max(0, p.life / p.maxLife);
    if (p.kind !== 'exhaust') {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    for (const [color, width] of [
        [p.color, p.size * 1.8],
        ['#ffffff', Math.max(1, p.size * 0.7)],
    ]) {
        ctx.strokeStyle = String(color);
        ctx.lineWidth = Number(width);
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {FloatingText} t
 */
export function drawText(ctx, t) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
    ctx.fillStyle = t.color;
    ctx.font = `bold ${t.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types.js').Vec[]} path
 * @param {number} timer
 */
function drawLaserTrail(ctx, path, timer) {
    if (path.length < 2) {
        return;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, timer / LASER_TRAIL_FRAMES);
    ctx.lineCap = 'round';
    for (const [color, width] of /** @type {const} */ ([
        ['#e74c3c', 6],
        ['#ffffff', 2],
    ])) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (const point of path) {
            ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * A smooth closed outline through the midpoints of a rock's vertices.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types.js').Vec[]} vertices
 */
function rockOutline(ctx, vertices) {
    const last = vertices[vertices.length - 1];
    ctx.beginPath();
    ctx.moveTo((last.x + vertices[0].x) / 2, (last.y + vertices[0].y) / 2);
    for (let i = 0; i < vertices.length; i++) {
        const next = vertices[(i + 1) % vertices.length];
        ctx.quadraticCurveTo(vertices[i].x, vertices[i].y, (vertices[i].x + next.x) / 2, (vertices[i].y + next.y) / 2);
    }
    ctx.closePath();
}

/**
 * A rectangle with cut corners.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} cut
 */
function bevelBox(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
}
