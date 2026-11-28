// Drawing a ship: hull, plasma ring thruster, gun and enemy health bar.

/** @typedef {import('../types.js').Ship} Ship */

const TAU = Math.PI * 2;
const RING_X = 24;
const STRETCH_VISIBLE = 1.05;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {number} timeMs drives the plasma nodes circling the thruster ring
 */
export function drawShip(ctx, ship, timeMs) {
    if (ship.hp <= 0) {
        return;
    }
    ctx.save();
    ctx.translate(ship.x + ship.w / 2, ship.y + ship.h / 2);
    if (ship.stretch && ship.stretch.ratio > STRETCH_VISIBLE) {
        ctx.rotate(ship.stretch.angle);
        ctx.scale(ship.stretch.ratio, 1 / Math.sqrt(ship.stretch.ratio));
        ctx.rotate(-ship.stretch.angle);
    }

    drawHull(ctx, ship);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, TAU);
    ctx.strokeStyle = ship.deflector ? '#9b59b6' : 'rgba(127,140,141,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawThruster(ctx, ship, timeMs);
    ctx.restore();
    drawGun(ctx, ship);

    if (!ship.isPlayer && ship.showHealthTimer > 0) {
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(-15, -45, 30, 4);
        ctx.fillStyle = '#2ecc71';
        ctx.fillRect(-15, -45, 30 * Math.max(0, ship.hp / ship.maxHp), 4);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.strokeRect(-15, -45, 30, 4);
    }
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 */
function drawHull(ctx, ship) {
    const flashing = ship.flashTimer > 0;
    const body = flashing ? '#ffffff' : ship.color;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000000';
    ctx.save();
    ctx.rotate(ship.aimAngle);
    ctx.fillStyle = '#7f8c8d';
    box(ctx, -20, -11, 10, 22);
    ctx.beginPath();
    ctx.moveTo(-15, -11);
    ctx.lineTo(-15, 11);
    ctx.stroke();
    ctx.fillStyle = body;
    box(ctx, -10, -16, 18, 32);
    box(ctx, -2, -19, 16, 7);
    box(ctx, -2, 12, 16, 7);
    ctx.fillStyle = flashing ? '#ffffff' : '#bdc3c7';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = flashing ? '#fff' : ship.shirtColor;
    ctx.beginPath();
    ctx.arc(2, 0, 10, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

/**
 * The toroidal plasma ring behind the ship, and its exhaust wake while thrusting.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 * @param {number} timeMs
 */
function drawThruster(ctx, ship, timeMs) {
    const thrusting = ship.thrusting;
    const boosting = ship.boosting;
    const ringRadiusY = boosting ? 11 : 8.5;
    const ringRadiusX = boosting ? 3.8 : 2.6;

    ctx.save();
    ctx.rotate(ship.thrustAngle);
    ctx.strokeStyle = '#4a5568';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(16, -ringRadiusY * 0.7);
    ctx.lineTo(RING_X, -ringRadiusY);
    ctx.moveTo(16, ringRadiusY * 0.7);
    ctx.lineTo(RING_X, ringRadiusY);
    ctx.stroke();

    if (thrusting) {
        drawWake(ctx, boosting, ringRadiusX, ringRadiusY, 0.88 + Math.random() * 0.24);
    }

    const glow = boosting ? '#f59e0b' : '#38bdf8';
    ctx.save();
    ctx.strokeStyle = glow;
    ctx.lineWidth = thrusting ? 3.5 : 2.2;
    ctx.shadowColor = glow;
    ctx.shadowBlur = thrusting ? 10 : 5;
    ctx.beginPath();
    ctx.ellipse(RING_X, 0, ringRadiusX, ringRadiusY, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = thrusting ? 1.8 : 1.2;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.ellipse(RING_X, 0, ringRadiusX * 0.9, ringRadiusY * 0.95, 0, 0, TAU);
    ctx.stroke();

    const phase = timeMs * 0.012;
    const nodeSize = thrusting ? 1.8 : 1.2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const offset of [0, Math.PI]) {
        const nx = RING_X + Math.cos(phase + offset) * ringRadiusX * 0.85;
        const ny = Math.sin(phase + offset) * ringRadiusY * 0.85;
        ctx.moveTo(nx + nodeSize, ny);
        ctx.arc(nx, ny, nodeSize, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {boolean} boosting
 * @param {number} ringRadiusX
 * @param {number} ringRadiusY
 * @param {number} flicker
 */
function drawWake(ctx, boosting, ringRadiusX, ringRadiusY, flicker) {
    const length = (boosting ? 44 : 26) * flicker;
    const width = ringRadiusY * (boosting ? 1.4 : 1.15);

    const plume = ctx.createRadialGradient(RING_X, 0, ringRadiusY * 0.5, RING_X + length * 0.6, 0, width * 1.6);
    plume.addColorStop(0, boosting ? 'rgba(245, 158, 11, 0.7)' : 'rgba(56, 189, 248, 0.7)');
    plume.addColorStop(0.5, boosting ? 'rgba(217, 119, 6, 0.35)' : 'rgba(2, 132, 199, 0.35)');
    plume.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.ellipse(RING_X + length * 0.5, 0, length * 0.55, width * 1.4, 0, 0, TAU);
    ctx.fill();

    const tube = ctx.createLinearGradient(RING_X, 0, RING_X + length, 0);
    tube.addColorStop(0, '#ffffff');
    tube.addColorStop(0.25, boosting ? '#fde68a' : '#7dd3fc');
    tube.addColorStop(0.75, boosting ? '#d97706' : '#0284c7');
    tube.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.strokeStyle = tube;
    ctx.lineWidth = boosting ? 3 : 2;
    ctx.beginPath();
    for (const side of [-1, 1]) {
        ctx.moveTo(RING_X, side * ringRadiusY);
        ctx.bezierCurveTo(
            RING_X + length * 0.3,
            side * ringRadiusY * 1.1,
            RING_X + length * 0.7,
            side * ringRadiusY * 0.4,
            RING_X + length,
            0,
        );
    }
    ctx.stroke();
    ctx.fillStyle = tube;
    ctx.beginPath();
    ctx.moveTo(RING_X, -ringRadiusY * 0.55);
    ctx.lineTo(RING_X + length * 0.85, 0);
    ctx.lineTo(RING_X, ringRadiusY * 0.55);
    ctx.closePath();
    ctx.fill();

    const ripples = boosting ? 3 : 2;
    for (let i = 1; i <= ripples; i++) {
        const along = i / (ripples + 1);
        ctx.save();
        ctx.globalAlpha = 1 - along * 0.6;
        ctx.strokeStyle = boosting ? '#fef3c7' : '#e0f2fe';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(RING_X + length * along, 0, ringRadiusX * 0.8, ringRadiusY * (1 - along * 0.5), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
    }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Ship} ship
 */
function drawGun(ctx, ship) {
    const weapon = ship.weapons[ship.weaponIndex];
    ctx.save();
    ctx.rotate(ship.aimAngle);
    ctx.fillStyle = '#333';
    if (weapon === 'pistol') {
        box(ctx, 18, -3, 8, 6);
        box(ctx, 23, -2, 7, 4);
    } else if (weapon === 'smg') {
        ctx.beginPath();
        ctx.rect(20, -3, 10, 6);
        ctx.rect(26, 1, 3, 5);
        ctx.fill();
        ctx.stroke();
    } else if (weapon === 'laser') {
        box(ctx, 20, -2, 14, 4);
        const charged = ship.fuel >= ship.maxFuel || !ship.isPlayer;
        if (charged) {
            ctx.shadowColor = '#e74c3c';
            ctx.shadowBlur = 10;
        }
        ctx.fillStyle = charged ? '#ff4d4d' : '#550000';
        ctx.fillRect(23, -1, 8, 2);
        ctx.shadowBlur = 0;
    } else if (weapon === 'torpedo') {
        box(ctx, 20, -5, 12, 10);
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(32, 0, 3, 0, TAU);
        ctx.fill();
    }
    ctx.restore();
}

/**
 * A filled and outlined rectangle.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function box(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
}
