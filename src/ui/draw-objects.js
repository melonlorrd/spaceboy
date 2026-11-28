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
 * A cratered rock that glows molten when tides stretch it near a black hole.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Asteroid} ast
 */
export function drawAsteroid(ctx, ast) {
    ctx.save();
    ctx.translate(ast.x, ast.y);
    if (ast.stretch) {
        ctx.rotate(ast.stretch.angle);
        ctx.scale(ast.stretch.ratio, 1 / Math.sqrt(ast.stretch.ratio));
        ctx.rotate(-ast.stretch.angle);
    }
    ctx.rotate(ast.angle);

    if (ast.stretch && ast.stretch.ratio > MOLTEN_STRETCH) {
        const molten = ctx.createRadialGradient(0, 0, 1, 0, 0, ast.radius);
        molten.addColorStop(0, '#ffffff');
        molten.addColorStop(0.35, '#fef08a');
        molten.addColorStop(0.7, '#f59e0b');
        molten.addColorStop(1, '#ef4444');
        ctx.fillStyle = molten;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8 * Math.min(1, (ast.stretch.ratio - MOLTEN_STRETCH) / 2);
    } else {
        ctx.fillStyle = '#4a4d52';
        ctx.strokeStyle = '#2b2e32';
        ctx.lineWidth = 2.5;
    }

    ctx.beginPath();
    const [first, ...rest] = ast.vertices;
    ctx.moveTo(first.x, first.y);
    for (const v of rest) {
        ctx.lineTo(v.x, v.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#373a3e';
    ctx.strokeStyle = '#232528';
    ctx.lineWidth = 1;
    for (const crater of ast.craters) {
        ctx.beginPath();
        ctx.arc(crater.x, crater.y, crater.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Crate} crate
 */
export function drawCrate(ctx, crate) {
    const look = CRATE_LOOKS[crate.kind];
    ctx.save();
    ctx.translate(crate.x, crate.y + Math.sin(crate.bob) * 4);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000';
    ctx.fillStyle = look.color;
    ctx.beginPath();
    ctx.rect(0, 0, crate.w, crate.h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(look.label, crate.w / 2, crate.h / 2 + 1);
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Projectile} p
 */
export function drawProjectile(ctx, p) {
    if (p.kind === 'laser') {
        drawLaserTrail(ctx, p.path, p.timer);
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
