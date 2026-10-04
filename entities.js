/** ENTITIES & COMBAT SYSTEMS */
class Particle {
    constructor(x, y, color, speed, life, isSpark = false) {
        this.x = x; this.y = y; this.color = color;
        let ang = Math.random() * Math.PI * 2;
        this.vx = Math.cos(ang) * speed * Math.random();
        this.vy = Math.sin(ang) * speed * Math.random();
        this.life = life; this.maxLife = life;
        this.size = isSpark ? Math.random() * 2 + 1 : Math.random() * 4 + 2;
        this.isSpark = isSpark;
    }
    update(dt = 1.0) {
        this.x += this.vx * dt; this.y += this.vy * dt;
        if(this.isSpark) {
            let sparkFriction = Math.pow(0.95, dt);
            this.vx *= sparkFriction;
            this.vy *= sparkFriction;
        }
        this.life -= dt;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI*2); ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function createParticles(x, y, color, amount, speed, isSpark = false) {
    for (let i = 0; i < amount; i++) {
        particles.push(new Particle(x, y, color, speed, 15 + Math.random() * 20, isSpark));
    }
}

/** RELATIVISTIC NUCLEAR FUSION PROPULSION PLASMA EXHAUST */
class FusionParticle {
    constructor(x, y, thrustAngle, isBoosting) {
        this.x = x;
        this.y = y;
        this.px = x;
        this.py = y;
        // Collimated relativistic exhaust vector: tight magnetic beam opposite to motion
        let spread = (Math.random() - 0.5) * (isBoosting ? 0.22 : 0.14);
        let exhaustSpeed = (isBoosting ? 14 : 9) + Math.random() * 6;
        this.vx = Math.cos(thrustAngle + spread) * exhaustSpeed;
        this.vy = Math.sin(thrustAngle + spread) * exhaustSpeed;
        this.life = isBoosting ? 14 + Math.random() * 8 : 10 + Math.random() * 6;
        this.maxLife = this.life;
        this.isBoosting = isBoosting;
        this.coreColor = '#ffffff';
        this.glowColor = isBoosting ? '#f59e0b' : '#38bdf8';
        this.size = (isBoosting ? 2.2 : 1.6) + Math.random() * 0.6;
    }
    update(dt = 1.0) {
        this.px = this.x;
        this.py = this.y;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        let decay = Math.pow(0.88, dt);
        this.vx *= decay;
        this.vy *= decay;
        this.life -= dt;
    }
    draw(ctx) {
        let alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        // High-velocity collimated plasma streak
        ctx.strokeStyle = this.glowColor;
        ctx.lineWidth = this.size * 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(this.px, this.py);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();

        // White-hot fusion core line
        ctx.strokeStyle = this.coreColor;
        ctx.lineWidth = Math.max(1, this.size * 0.7);
        ctx.beginPath();
        ctx.moveTo(this.px, this.py);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
        ctx.restore();
    }
}

function createFusionExhaust(x, y, thrustAngle, isBoosting, amount = 2) {
    for (let i = 0; i < amount; i++) {
        particles.push(new FusionParticle(x, y, thrustAngle, isBoosting));
    }
}

/** TIDAL DISRUPTION EVENT (TDE): MATTER PULVERIZED/CONSUMED BY SINGULARITY */
function triggerTidalDisruption(x, y, bh, size = 20) {
    if (!bh) return;
    createParticles(x, y, '#ffffff', 25, 7, true);
    createParticles(x, y, '#f59e0b', 20, 5);
}

function updateAndDrawFloatingTexts(ctx, dt = 1.0) {
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        let ft = floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) {
            floatingTexts.splice(i, 1);
            continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.fillStyle = ft.color;
        ctx.font = `bold ${ft.size}px "Iosevka Charon", sans-serif`;
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 4;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
    }
}

class Mercenary {
    constructor(x, y, isPlayer, aiClass = 'grunt') {
        this.x = x; this.y = y; this.w = 38; this.h = 38; this.vx = 0; this.vy = 0; this.isPlayer = isPlayer;
        this.aiClass = aiClass; this.speedMod = 1.0; this.preferDist = 250; this.aggroRange = 600;
        this.maxHp = isPlayer ? 100 : 50; this.weapons = ['pistol', null];
        this.color = isPlayer ? '#2c3e50' : '#8e44ad'; this.shirtColor = isPlayer ? '#f1c40f' : '#c0392b';
        
        if (!isPlayer) {
            if (aiClass === 'assault') { this.maxHp = 60; this.color = '#c0392b'; this.speedMod = 1.2; this.preferDist = 150; }
            else if (aiClass === 'sniper') { this.maxHp = 40; this.color = '#27ae60'; this.speedMod = 0.8; this.preferDist = 450; this.aggroRange = 800; }
        }
        
        this.hp = this.maxHp; this.maxFuel = 100; this.fuel = this.maxFuel;
        this.isGrounded = false; this.flashTimer = 0; this.aimAngle = 0; this.thrustAngle = 0; this.deflector = false;
        this.deflectorTimer = 0; this.exhausted = false;
        this.weaponIndex = 0; this.bombs = 5;
        this.swapCooldown = 0; this.bombCooldown = 0; this.fireCooldown = 0; this.aiTimer = 0; this.showHealthTimer = 0;
        this.path = []; this.dodgeCooldown = 0;
        this.lastX = x; this.lastY = y; this.stuckTimer = 0; this.wanderTimer = 0; this.wanderAngle = 0;
        this.teleportCooldown = 0;
    }

    get weapon() { return this.weapons[this.weaponIndex]; }
    set weapon(val) { this.weapons[this.weaponIndex] = val; }

    takeDamage(amt, knockX, knockY) {
        this.hp -= amt; this.flashTimer = 5; this.showHealthTimer = 90;
        this.vx += knockX; this.vy += knockY;
        createParticles(this.x+this.w/2, this.y+this.h/2, '#e74c3c', 5, 4, true);

        if (this.isPlayer) {
            sounds.playHit();
            screenShake = Math.min(screenShake + 6, 15);
        }

        if(this.hp <= 0 && !this.isPlayer) {
            let bounty = this.aiClass === 'sniper' ? 2000 : (this.aiClass === 'assault' ? 1800 : 1500);
            score += bounty;
            enemiesKilledTotal++;
            addFloatingText(this.x + this.w/2, this.y, `+${bounty} W$`, '#f1c40f', 16);
            updateUI();
            createParticles(this.x+this.w/2, this.y+this.h/2, '#e74c3c', 25, 7, true);
            sounds.playExplosion(false);
        }
    }

    update(dt = 1.0) {
        if(this.hp <= 0) return;
        if(this.flashTimer > 0) this.flashTimer -= dt;
        if(this.fireCooldown > 0) this.fireCooldown -= dt;
        if(this.showHealthTimer > 0) this.showHealthTimer -= dt;
        if(this.swapCooldown > 0) this.swapCooldown -= dt;
        if(this.bombCooldown > 0) this.bombCooldown -= dt;
        if(this.teleportCooldown > 0) this.teleportCooldown -= dt;
        if(this.deflectorTimer > 0) {
            this.deflectorTimer -= dt;
            if(this.deflectorTimer <= 0) this.deflector = false;
        }

        // =========================================================================
        // 1. WORMHOLE TRAVERSAL & ESCAPABLE SLINGSHOT
        // =========================================================================
        if (typeof wormholes !== 'undefined') {
            for (let wh of wormholes) {
                let wdx = wh.x - (this.x + this.w / 2);
                let wdy = wh.y - (this.y + this.h / 2);
                let wDist = Math.hypot(wdx, wdy);
                let gravRadius = wh.pullRadius || 140;

                // Gentle, easily escapable gravitational pull
                if (wDist < gravRadius && wDist > 1 && this.teleportCooldown <= 0) {
                    let nx = wdx / wDist;
                    let ny = wdy / wDist;
                    let normDist = Math.max(0.15, wDist / gravRadius);
                    let pull = (1 - normDist) * 0.45 * dt; // Max 0.45 px/frame, easily beaten by thrust (1.2 px/f)
                    this.vx += nx * pull;
                    this.vy += ny * pull;
                }

                // Einstein-Rosen Bridge transit -> Smooth teleportation outside exit mouth
                if (wDist < (wh.shadowRadius || 38) + 6 && this.teleportCooldown <= 0) {
                    let partner = wormholes.find(w => w.id === wh.targetId);
                    let destX = partner ? partner.x : (wh.targetX || wh.x);
                    let destY = partner ? partner.y : (wh.targetY || wh.y);
                    let destRadius = partner ? (partner.throatRadius || 36) : 36;

                    sounds.playWormholeEnter();
                    createParticles(this.x + this.w / 2, this.y + this.h / 2, '#cfe8ff', 20, 5, true);

                    // Mild transit strain
                    let baseDamage = 10;
                    if (this.isPlayer) {
                        if (this.deflector && this.deflectorTimer > 0) {
                            let absorbed = 4;
                            this.hp = Math.max(0, this.hp - absorbed);
                            addFloatingText(destX, destY - 55, `TIDAL SHEAR: -${absorbed} HP (SHIELDED)`, '#9b59b6', 15);
                        } else {
                            this.hp = Math.max(0, this.hp - baseDamage);
                            addFloatingText(destX, destY - 55, `WORMHOLE TRANSIT: -${baseDamage} HP`, '#e74c3c', 16);
                            screenShake = Math.max(screenShake, 10);
                            sounds.playHit();
                        }
                        if (typeof updateUI === 'function') updateUI();
                    } else {
                        this.takeDamage(baseDamage, 0, 0);
                    }

                    // Determine exit ejection vector
                    let currentSpeed = Math.hypot(this.vx, this.vy);
                    let exitAngle = this.aimAngle;
                    if (currentSpeed > 0.5) exitAngle = Math.atan2(this.vy, this.vx);
                    let ejectSpeed = Math.max(currentSpeed * 1.25, 5.5);

                    // Eject safely OUTSIDE the exit mouth aperture so player does not get trapped
                    let exitDist = destRadius + 38;
                    this.x = destX + Math.cos(exitAngle) * exitDist - this.w / 2;
                    this.y = destY + Math.sin(exitAngle) * exitDist - this.h / 2;
                    this.vx = Math.cos(exitAngle) * ejectSpeed;
                    this.vy = Math.sin(exitAngle) * ejectSpeed;
                    this.teleportCooldown = 60; // 1 second immunity to re-entry and inward pull

                    if (typeof updateCosmicSectors === 'function') {
                        updateCosmicSectors(this.x, this.y);
                    }

                    createParticles(destX, destY, '#ffffff', 25, 6, true);
                    sounds.playWormholeExit();

                    if (this.isPlayer && this.hp > 0) {
                        screenShake = Math.max(screenShake, 8);
                        addFloatingText(destX, destY - 35, "WARP EXPULSION +25%!", '#e6f3ff', 16);
                    }
                    break;
                }
            }
        }

        // =========================================================================
        // 2. KERR ROTATING BLACK HOLES: ERGOSPHERE SPIN & SPAGHETTIFICATION
        // =========================================================================
        this.spaghettified = false;
        this.spaghettiRatio = 1.0;
        this.spaghettiAngle = 0;

        if (typeof blackHoles !== 'undefined') {
            for (let bh of blackHoles) {
                let bdx = bh.x - (this.x + this.w / 2);
                let bdy = bh.y - (this.y + this.h / 2);
                let bDist = Math.hypot(bdx, bdy);
                let gravRadius = bh.gravityRadius || 1100;

                // Wide Progressive Gravity + Smooth Kerr Swirl (Majestic & Escapable)
                if (bDist < gravRadius && bDist > 1) {
                    let nx = bdx / bDist;
                    let ny = bdy / bDist;
                    let normDist = Math.max(0.06, bDist / gravRadius);

                    // Smooth progressive gravitational pull across wide radius
                    let pull = ((1 - normDist) * 0.75 + (0.12 / (normDist * normDist + 0.18))) * 0.95 * dt;
                    this.vx += nx * pull;
                    this.vy += ny * pull;

                    // Smooth Tangential Kerr Ergosphere Swirl (Frame Dragging)
                    let spin = bh.spin || 1;
                    let tx = -ny * spin;
                    let ty = nx * spin;
                    let swirl = (0.55 / (normDist + 0.35)) * 0.85 * dt;
                    this.vx += tx * swirl;
                    this.vy += ty * swirl;
                }

                // Spaghettification Zone (Severe differential tidal forces)
                let tidalRadius = bh.tidalRadius || 280;
                if (bDist < tidalRadius && bDist > 1 && this.hp > 0) {
                    this.spaghettified = true;
                    this.spaghettiAngle = Math.atan2(bdy, bdx);
                    let stretchIntensity = (1 - bDist / tidalRadius);
                    this.spaghettiRatio = Math.min(3.8, 1.0 + stretchIntensity * 2.6);

                    // Tidal shear damage escalates as you approach the horizon
                    let tidalDmg = (0.22 + Math.pow(stretchIntensity, 2.0) * 1.8) * dt;
                    if (this.deflector && this.deflectorTimer > 0) tidalDmg *= 0.4;
                    this.takeDamage(tidalDmg, 0, 0);

                    // Material stripped off into the accretion disc
                    if (Math.random() < 0.45) {
                        createParticles(this.x + this.w / 2, this.y + this.h / 2, '#38bdf8', 2, 4);
                    }

                    if (this.isPlayer && Math.random() < 0.05) {
                        addFloatingText(this.x + this.w / 2, this.y - 25, "GRAVITATIONAL TIDAL SHEAR!", '#e74c3c', 16);
                        screenShake = Math.max(screenShake, 8);
                    }
                }

                // Event Horizon Singularity Infall (Total destruction)
                let horizonRadius = bh.shadowRadius || 46;
                if (bDist <= horizonRadius + 5 && this.hp > 0) {
                    createParticles(bh.x, bh.y, '#ffffff', 35, 7, true);
                    triggerTidalDisruption(this.x + this.w / 2, this.y + this.h / 2, bh, 38);
                    if (this.isPlayer) {
                        addFloatingText(bh.x, bh.y, "CRUSHED BY SINGULARITY", '#ff0055', 22);
                        screenShake = 25;
                        this.hp = 0;
                        if (typeof updateUI === 'function') updateUI();
                    } else {
                        score += 3000;
                        enemiesKilledTotal++;
                        addFloatingText(bh.x, bh.y, "+3000 W$ (SINGULARITY)", '#f1c40f', 16);
                        this.hp = 0;
                        if (typeof updateUI === 'function') updateUI();
                    }
                }
            }
        }

        // =========================================================================
        // 3. STELLAR & PLANETARY GRAVITY + THERMAL / RADIATION HAZARDS
        // =========================================================================
        if (typeof celestialBodies !== 'undefined') {
            for (let body of celestialBodies) {
                let cdx = body.x - (this.x + this.w / 2);
                let cdy = body.y - (this.y + this.h / 2);
                let cDist = Math.hypot(cdx, cdy);
                let gRadius = body.gravityRadius || (body.type === 'star' ? body.radius * 8 : body.radius * 6);

                // Gravitational Attraction
                if (cDist < gRadius && cDist > 1) {
                    let nx = cdx / cDist;
                    let ny = cdy / cDist;
                    let normDist = Math.max(0.08, cDist / gRadius);

                    let pull = 0;
                    if (body.type === 'star') {
                        // Stellar Gravity: Strong inverse curve
                        let gStr = body.gravityStrength || 1.0;
                        pull = ((1 - normDist) * 0.55 + (0.07 / (normDist * normDist + 0.12))) * gStr * dt;
                    } else if (body.type === 'planet') {
                        // Planetary Gravity: Smooth orbital well
                        let gStr = body.gravityStrength || 0.5;
                        pull = (1 - normDist) * 0.38 * gStr * dt;
                    }
                    this.vx += nx * pull;
                    this.vy += ny * pull;
                }

                // STAR HAZARDS: Corona Thermal Burn, Pulsar Relativistic Jets, Core Vaporization
                if (body.type === 'star') {
                    // 1. Direct Stellar Core Vaporization
                    if (cDist <= body.radius + 6 && this.hp > 0) {
                        createParticles(body.x, body.y, '#ffffff', 40, 8, true);
                        if (this.isPlayer) {
                            addFloatingText(body.x, body.y, "VAPORIZED IN SOLAR CORE", '#ff4444', 22);
                            screenShake = 25;
                            sounds.playExplosion(true);
                            this.hp = 0;
                            if (typeof updateUI === 'function') updateUI();
                        } else {
                            addFloatingText(body.x, body.y, "+1500 W$ (SOLAR INCINERATION)", '#f1c40f', 16);
                            score += 1500;
                            enemiesKilledTotal++;
                            this.hp = 0;
                            if (typeof updateUI === 'function') updateUI();
                        }
                        continue;
                    }

                    // 2. Corona Thermal Burn Zone
                    let heatR = body.heatRadius || (body.radius * 3.5);
                    if (cDist < heatR && cDist > body.radius && this.hp > 0) {
                        let burnRatio = 1 - (cDist - body.radius) / (heatR - body.radius);
                        let mult = body.heatDmgMult || 1.0;
                        let burnDmg = (0.22 + Math.pow(burnRatio, 2.2) * 2.2) * mult * dt;

                        // Deflector shield reduces heat damage by 60%
                        if (this.deflector && this.deflectorTimer > 0) {
                            burnDmg *= 0.4;
                        }

                        this.takeDamage(burnDmg, 0, 0);

                        // Thermal flare particles streaming off the hull
                        if (Math.random() < 0.45) {
                            createParticles(this.x + this.w / 2, this.y + this.h / 2, body.color || '#f59e0b', 2, 4);
                        }

                        if (this.isPlayer && Math.random() < 0.04) {
                            addFloatingText(this.x + this.w / 2, this.y - 25, "SOLAR THERMAL WARNING!", '#f39c12', 15);
                            screenShake = Math.max(screenShake, 5);
                        }
                    }

                    // 3. Pulsar Relativistic Sweeping Lighthouse Jet
                    if (body.subtype === 'pulsar' && cDist < 1200 && this.hp > 0) {
                        let shipAngle = Math.atan2((this.y + this.h / 2) - body.y, (this.x + this.w / 2) - body.x);
                        let beam1 = body.beamAngle || 0;
                        let beam2 = (beam1 + Math.PI) % (Math.PI * 2);

                        let diff1 = Math.abs(Math.atan2(Math.sin(shipAngle - beam1), Math.cos(shipAngle - beam1)));
                        let diff2 = Math.abs(Math.atan2(Math.sin(shipAngle - beam2), Math.cos(shipAngle - beam2)));

                        if (diff1 < 0.12 || diff2 < 0.12) {
                            // Caught inside relativistic radiation beam!
                            let jetDmg = 1.6 * dt;
                            if (this.deflector && this.deflectorTimer > 0) jetDmg *= 0.5;
                            this.takeDamage(jetDmg, 0, 0);

                            createParticles(this.x + this.w / 2, this.y + this.h / 2, '#00f0ff', 3, 5, true);

                            if (this.isPlayer && Math.random() < 0.1) {
                                addFloatingText(this.x + this.w / 2, this.y - 30, "PULSAR RADIATION JET!", '#00f0ff', 16);
                                screenShake = Math.max(screenShake, 8);
                            }
                        }
                    }
                }
                // PLANET HAZARDS: Lava planet molten atmosphere heat
                else if (body.type === 'planet' && body.subtype === 'lava') {
                    let lavaR = body.heatRadius || (body.radius * 1.5);
                    if (cDist < lavaR && cDist > body.radius && this.hp > 0) {
                        let lavaRatio = 1 - (cDist - body.radius) / (lavaR - body.radius);
                        let lavaDmg = (0.15 + lavaRatio * 0.8) * dt;
                        if (this.deflector && this.deflectorTimer > 0) lavaDmg *= 0.5;
                        this.takeDamage(lavaDmg, 0, 0);

                        if (Math.random() < 0.3) {
                            createParticles(this.x + this.w / 2, this.y + this.h / 2, '#ea580c', 1, 3);
                        }
                    }
                }
            }
        }

        let speed = 1.2 * (this.isPlayer ? 1 : this.speedMod), thrustActive = false, dx = 0, dy = 0;

        if (this.isPlayer) {
            if (keys.a) dx -= 1;
            if (keys.d) dx += 1;
            if (keys.w) dy -= 1;
            if (keys.s) dy += 1;

            if (touchJoystick.active) {
                dx += touchJoystick.x;
                dy += touchJoystick.y;
            }

            // Aiming: Right touch stick, arrow keys aiming, mouse aiming, or movement vector fallback
            if (touchAimJoystick.active) {
                this.aimAngle = Math.atan2(touchAimJoystick.y, touchAimJoystick.x);
                if (this.fireCooldown <= 0) this.shoot();
            } else if (arrowKeys.up || arrowKeys.down || arrowKeys.left || arrowKeys.right) {
                let ax = (arrowKeys.right ? 1 : 0) - (arrowKeys.left ? 1 : 0);
                let ay = (arrowKeys.down ? 1 : 0) - (arrowKeys.up ? 1 : 0);
                if (ax !== 0 || ay !== 0) this.aimAngle = Math.atan2(ay, ax);
            } else if (mouseMoved && (Date.now() - lastMouseMoveTime < 2500)) {
                let mx = (mouse.x / gameScale) + camera.x;
                let my = (mouse.y / gameScale) + camera.y;
                this.aimAngle = Math.atan2(my - (this.y + this.h/2), mx - (this.x + this.w/2));
            } else if (dx !== 0 || dy !== 0) {
                this.aimAngle = Math.atan2(dy, dx);
            }

            // Fire Weapon: Left Mouse Button, Spacebar, Enter, J, or K
            let isShooting = mouse.down || keys.space || keys.enter || keys.j || keys.k ||
                             justPressed.space || justPressed.enter || justPressed.j || justPressed.k;
            if (isShooting && this.fireCooldown <= 0) {
                this.shoot();
            }
            justPressed.space = false;
            justPressed.enter = false;
            justPressed.j = false;
            justPressed.k = false;

            // Swap Weapon: Q, X, 1, 2
            let swapRequested = keys.q || keys.x || justPressed.q || justPressed.x;
            if (swapRequested && this.swapCooldown <= 0) {
                this.weaponIndex = (this.weaponIndex + 1) % 2;
                if (!this.weapons[this.weaponIndex]) this.weaponIndex = (this.weaponIndex + 1) % 2;
                this.swapCooldown = 15;
                if (typeof updateUI === 'function') updateUI();
            }
            justPressed.q = false;
            justPressed.x = false;

            if ((keys['1'] || justPressed['1']) && this.weapons[0] && this.swapCooldown <= 0) {
                this.weaponIndex = 0;
                this.swapCooldown = 15;
                if (typeof updateUI === 'function') updateUI();
            }
            justPressed['1'] = false;

            if ((keys['2'] || justPressed['2']) && this.weapons[1] && this.swapCooldown <= 0) {
                this.weaponIndex = 1;
                this.swapCooldown = 15;
                if (typeof updateUI === 'function') updateUI();
            }
            justPressed['2'] = false;

            // Deploy Demolition Bomb: F, E
            let bombRequested = keys.f || keys.e || justPressed.f || justPressed.e;
            if (bombRequested && this.bombs > 0 && this.bombCooldown <= 0) {
                this.bombs--;
                this.bombCooldown = 30;
                bullets.push(new Bullet(this.x + this.w/2, this.y + this.h/2, 0, this, 0, 150, 'bomb'));
                sounds.playShoot('torpedo');
                if (typeof updateUI === 'function') updateUI();
            }
            justPressed.f = false;
            justPressed.e = false;
        } else {
            let p = entities[0];
            if (p) {
                let dist = Math.hypot(p.x - this.x, p.y - this.y);
                this.aiTimer += dt;
                
                if (this.wanderTimer > 0) {
                    this.wanderTimer -= dt;
                    dx += Math.cos(this.wanderAngle) * 2;
                    dy += Math.sin(this.wanderAngle) * 2;
                    this.aimAngle = Math.atan2(p.y - this.y, p.x - this.x);
                } else {
                    // Intelligent Bullet Avoidance
                    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;
                    let dodging = false;
                    if (this.dodgeCooldown <= 0) {
                        for (let b of bullets) {
                            if (b.owner === p && b.timer > 0) {
                                let bDist = Math.hypot(b.x - this.x, b.y - this.y);
                                if (bDist < 250) {
                                    let dot = (this.x - b.x) * b.vx + (this.y - b.y) * b.vy;
                                    let dodgeChance = this.aiClass === 'assault' ? 0.2 : (this.aiClass === 'sniper' ? 0.3 : 0.6);
                                    if (dot > 0 && Math.random() > dodgeChance) {
                                        this.dodgeCooldown = 45;
                                        dodging = true;
                                        let dodgeAngle = Math.atan2(b.vy, b.vx) + (Math.random() > 0.5 ? Math.PI/2 : -Math.PI/2);
                                        dx += Math.cos(dodgeAngle) * 3;
                                        dy += Math.sin(dodgeAngle) * 3;
                                        break;
                                    }
                                }
                            }
                        }
                    }

                    // Alert Radius
                    if(dist < this.aggroRange) {
                        this.aimAngle = Math.atan2(p.y - this.y, p.x - this.x);
                        let fireRate = this.weapon === 'smg' ? 25 : (this.weapon === 'laser' ? 90 : (this.weapon === 'torpedo' ? 120 : 60));
                        let shootChance = this.aiClass === 'sniper' ? 0.5 : 0.7;
                        if(dist < this.aggroRange * 0.8 && Math.floor(this.aiTimer) % fireRate === 0 && Math.random() > shootChance) {
                            this.shoot();
                        }

                        if (!dodging) {
                            if (this.aiClass === 'assault') {
                                if (Math.floor(this.aiTimer) % 45 === 0 || this.path.length === 0) {
                                    let sx = Math.floor((this.x + this.w/2) / TILE_SIZE), sy = Math.floor((this.y + this.h/2) / TILE_SIZE);
                                    let px = Math.floor((p.x + p.w/2) / TILE_SIZE), py = Math.floor((p.y + p.h/2) / TILE_SIZE);
                                    this.path = typeof findPath === 'function' ? findPath(sx, sy, px, py) : [];
                                }

                                if (this.path && this.path.length > 0) {
                                    let targetNode = this.path[0];
                                    let tx = targetNode.x * TILE_SIZE + TILE_SIZE/2, ty = targetNode.y * TILE_SIZE + TILE_SIZE/2;
                                    if (Math.hypot(tx - (this.x + this.w/2), ty - (this.y + this.h/2)) < 30) {
                                        this.path.shift();
                                    } else {
                                        let moveAngle = Math.atan2(ty - (this.y + this.h/2), tx - (this.x + this.w/2));
                                        dx += Math.cos(moveAngle); dy += Math.sin(moveAngle);
                                    }
                                    
                                    if (dist < this.preferDist) {
                                        dx -= Math.cos(this.aimAngle); dy -= Math.sin(this.aimAngle);
                                    }
                                } else {
                                    if(dist < this.preferDist - 50) { dx -= Math.cos(this.aimAngle); dy -= Math.sin(this.aimAngle); }
                                    else if(dist > this.preferDist + 50) { dx += Math.cos(this.aimAngle); dy += Math.sin(this.aimAngle); }
                                }
                            } else {
                                if(dist < this.preferDist - 50) { dx -= Math.cos(this.aimAngle); dy -= Math.sin(this.aimAngle); } 
                                else if(dist > this.preferDist + 50) { dx += Math.cos(this.aimAngle); dy += Math.sin(this.aimAngle); }
                                else { dx += Math.cos(this.aimAngle + Math.PI/2) * 0.5; dy += Math.sin(this.aimAngle + Math.PI/2) * 0.5; }
                            }
                        }
                    } else if(Math.floor(this.aiTimer) % 120 === 0) {
                        this.vx = (Math.random()-0.5)*5; this.vy = (Math.random()-0.5)*5;
                    }
                }

                // Stuck detection & recovery
                let distMoved = Math.hypot(this.x - this.lastX, this.y - this.lastY);
                if (distMoved < 0.5 && (dx !== 0 || dy !== 0)) this.stuckTimer += dt;
                else this.stuckTimer = 0;

                if (this.stuckTimer > 20) {
                    this.wanderTimer = 30;
                    this.stuckTimer = 0;
                    this.path = [];
                    this.wanderAngle = Math.random() * Math.PI * 2;
                }
                this.lastX = this.x; this.lastY = this.y;
            }
        }

        let isBoosting = this.isPlayer && keys.shift && this.fuel > 0;
        let actualSpeed = speed * (isBoosting ? 1.6 : 1.0);

        if (dx !== 0 || dy !== 0) {
            let angle = Math.atan2(dy, dx);
            this.thrustAngle = angle + Math.PI;
            this.vx += Math.cos(angle) * actualSpeed * dt;
            this.vy += Math.sin(angle) * actualSpeed * dt;
            thrustActive = true;
            if (isBoosting) {
                this.fuel = Math.max(0, this.fuel - 0.75 * dt);
            }
            let pDist = this.w / 2 + 5;
            let tx = this.x + this.w/2 + Math.cos(this.thrustAngle) * pDist;
            let ty = this.y + this.h/2 + Math.sin(this.thrustAngle) * pDist;
            createFusionExhaust(tx, ty, this.thrustAngle, isBoosting, isBoosting ? 4 : 2);
        }
        this.thrustActive = thrustActive;

        if (!isBoosting) {
            this.fuel = Math.min(this.maxFuel, this.fuel + 0.8 * dt);
        }

        let frictionFactor = Math.pow(FRICTION, dt);
        this.vx *= frictionFactor;
        this.vy *= frictionFactor;
        this.vy += GRAVITY * dt;

        // Open Space Movement & Elastic Collision with Asteroids / Celestial Bodies
        let prevX = this.x;
        this.x += this.vx * dt;
        if (checkCollision(this.x, this.y, this.w, this.h)) {
            this.x = prevX;
            this.vx = -this.vx * 0.45;
        }

        let prevY = this.y;
        this.y += this.vy * dt;
        this.isGrounded = false;
        if (checkCollision(this.x, this.y, this.w, this.h)) {
            this.y = prevY;
            this.vy = -this.vy * 0.45;
        }
    }

    shoot() {
        let bx = this.x + this.w/2 + Math.cos(this.aimAngle)*28, by = this.y + this.h/2 + Math.sin(this.aimAngle)*28;
        sounds.playShoot(this.weapon);

        if (this.weapon === 'pistol') {
            bullets.push(new Bullet(bx, by, this.aimAngle, this, 18, 15));
            this.fireCooldown = 15;
            let rec = 2.2;
            this.vx -= Math.cos(this.aimAngle) * rec;
            this.vy -= Math.sin(this.aimAngle) * rec;
        } else if (this.weapon === 'smg') {
            bullets.push(new Bullet(bx, by, this.aimAngle + (Math.random()-0.5)*0.2, this, 20, 10));
            this.fireCooldown = 5;
            let rec = 1.2;
            this.vx -= Math.cos(this.aimAngle) * rec;
            this.vy -= Math.sin(this.aimAngle) * rec;
        } else if (this.weapon === 'laser') {
            if (this.isPlayer && this.fuel < this.maxFuel) return;
            this.fuel = 0;
            let lx = bx, ly = by;
            let stepLen = 8;
            let rayDirX = Math.cos(this.aimAngle);
            let rayDirY = Math.sin(this.aimAngle);
            let hitEntities = new Set();
            let laserPath = [{ x: lx, y: ly }];

            for (let i = 0; i < 150; i++) {
                // Relativistic Gravitational Deflection on Photon Geodesic around Wormholes, Black Holes & Stars
                if (typeof wormholes !== 'undefined') {
                    for (let wh of wormholes) {
                        let wdx = wh.x - lx;
                        let wdy = wh.y - ly;
                        let dist = Math.hypot(wdx, wdy);
                        let lensR = wh.lensRadius || 280;
                        if (dist < lensR && dist > 1) {
                            let bend = (wh.throatRadius * 3.5) / (dist * dist + 75);
                            rayDirX += (wdx / dist) * bend * stepLen;
                            rayDirY += (wdy / dist) * bend * stepLen;
                            let mag = Math.hypot(rayDirX, rayDirY) || 1;
                            rayDirX /= mag; rayDirY /= mag;
                        }
                    }
                }
                if (typeof blackHoles !== 'undefined') {
                    for (let bh of blackHoles) {
                        let bdx = bh.x - lx;
                        let bdy = bh.y - ly;
                        let dist = Math.hypot(bdx, bdy);
                        let lensR = (bh.accretionRadius || 240) * 1.5;
                        if (dist < lensR && dist > 1) {
                            let bend = ((bh.shadowRadius || 42) * 5.0) / (dist * dist + 60);
                            rayDirX += (bdx / dist) * bend * stepLen;
                            rayDirY += (bdy / dist) * bend * stepLen;
                            let mag = Math.hypot(rayDirX, rayDirY) || 1;
                            rayDirX /= mag; rayDirY /= mag;
                        }
                    }
                }
                if (typeof celestialBodies !== 'undefined') {
                    for (let body of celestialBodies) {
                        if (body.type === 'star') {
                            let sdx = body.x - lx;
                            let sdy = body.y - ly;
                            let dist = Math.hypot(sdx, sdy);
                            if (dist < body.radius * 3.5 && dist > 1) {
                                let bend = (body.radius * 2.2) / (dist * dist + 120);
                                rayDirX += (sdx / dist) * bend * stepLen;
                                rayDirY += (sdy / dist) * bend * stepLen;
                                let mag = Math.hypot(rayDirX, rayDirY) || 1;
                                rayDirX /= mag; rayDirY /= mag;
                            }
                        }
                    }
                }

                lx += rayDirX * stepLen;
                ly += rayDirY * stepLen;
                laserPath.push({ x: lx, y: ly });

                if (checkCollision(lx, ly, 1, 1)) {
                    createParticles(lx, ly, '#e74c3c', 3, 2, true);
                    break;
                }
                entities.forEach(e => {
                    if (e !== this && e.hp > 0 && lx > e.x && lx < e.x+e.w && ly > e.y && ly < e.y+e.h && !hitEntities.has(e)) {
                        e.takeDamage(999, rayDirX * 4, rayDirY * 4);
                        hitEntities.add(e);
                    }
                });
            }

            bullets.push({
                timer: 15,
                path: laserPath,
                update: function(dt = 1.0) { this.timer -= dt; },
                draw: function(ctx) {
                    if (!this.path || this.path.length < 2) return;
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, this.timer / 15);
                    // Relativistic curved laser bloom
                    ctx.strokeStyle = '#e74c3c';
                    ctx.lineWidth = 6;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(this.path[0].x, this.path[0].y);
                    for (let p of this.path) ctx.lineTo(p.x, p.y);
                    ctx.stroke();

                    // White-hot core beam
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(this.path[0].x, this.path[0].y);
                    for (let p of this.path) ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    ctx.restore();
                }
            });

            this.fireCooldown = 40;
            let rec = 3.2;
            this.vx -= Math.cos(this.aimAngle) * rec;
            this.vy -= Math.sin(this.aimAngle) * rec;
            if (this.isPlayer) screenShake = 4;
        } else if (this.weapon === 'torpedo') {
            bullets.push(new Bullet(bx, by, this.aimAngle, this, 6, 50, 'torpedo'));
            this.fireCooldown = 50;
            let rec = 4.8;
            this.vx -= Math.cos(this.aimAngle) * rec;
            this.vy -= Math.sin(this.aimAngle) * rec;
            this.weapon = 'pistol';
            if (this.isPlayer) screenShake = 3;
        }
        createParticles(bx, by, '#f1c40f', 4, 5, true);
    }

    draw(ctx) {
        if(this.hp <= 0) return;
        ctx.save();
        ctx.translate(this.x + this.w/2, this.y + this.h/2);

        // Visual Spaghettification Transform if near spinning Black Hole
        if (this.spaghettified && this.spaghettiRatio > 1.05) {
            ctx.rotate(this.spaghettiAngle);
            ctx.scale(this.spaghettiRatio, 1 / Math.sqrt(this.spaghettiRatio));
            ctx.rotate(-this.spaghettiAngle);
        }

        let drawColor = this.flashTimer > 0 ? '#ffffff' : this.color;
        ctx.lineWidth = 2; ctx.strokeStyle = '#000000';
        ctx.save(); ctx.rotate(this.aimAngle);
        ctx.fillStyle = '#7f8c8d'; ctx.beginPath(); ctx.rect(-20, -11, 10, 22); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-15, -11); ctx.lineTo(-15, 11); ctx.stroke();
        ctx.fillStyle = drawColor; ctx.beginPath(); ctx.rect(-10, -16, 18, 32); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.rect(-2, -19, 16, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.rect(-2, 12, 16, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = drawColor === '#ffffff' ? '#ffffff' : '#bdc3c7'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = this.flashTimer > 0 ? '#fff' : this.shirtColor; ctx.beginPath(); ctx.arc(2, 0, 10, -Math.PI/2, Math.PI/2); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();

        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.strokeStyle = this.deflector ? '#9b59b6' : 'rgba(127,140,141,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
        
        // =========================================================================
        // TOROIDAL FUSION ACCELERATOR RING & PLASMA THRUST DRIVE (NO NOZZLE)
        // Clean, cohesive high-energy fusion plasma colors: Electric Cyan (Cruising), Solar Amber (Boost)
        // =========================================================================
        ctx.save();
        ctx.rotate(this.thrustAngle);

        let isThrusting = this.thrustActive || (this.isPlayer && (keys.w || keys.s || keys.a || keys.d || (typeof touchJoystick !== 'undefined' && touchJoystick.active)));
        let isBoosting = this.isPlayer && keys.shift && this.fuel > 0;
        let ringX = 24;
        let ringRadiusY = isBoosting ? 11 : 8.5; // Radius of the ring
        let ringRadiusX = isBoosting ? 3.8 : 2.6; // Ring edge thickness in perspective

        // 1. Two sleek magnetic pylon struts anchoring the ring to the craft hull
        ctx.strokeStyle = '#4a5568';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(16, -ringRadiusY * 0.7);
        ctx.lineTo(ringX, -ringRadiusY);
        ctx.moveTo(16, ringRadiusY * 0.7);
        ctx.lineTo(ringX, ringRadiusY);
        ctx.stroke();

        // 2. THRUST: Toroidal Relativistic Plasma Wake (emanating from inside and around the ring)
        if (isThrusting) {
            let flicker = 0.88 + Math.random() * 0.24;
            let wakeLen = (isBoosting ? 44 : 26) * flicker;
            let wakeWidth = ringRadiusY * (isBoosting ? 1.4 : 1.15);

            // A. Outer diffuse magnetic plasma plume envelope
            let gradOuter = ctx.createRadialGradient(ringX, 0, ringRadiusY * 0.5, ringX + wakeLen * 0.6, 0, wakeWidth * 1.6);
            gradOuter.addColorStop(0, isBoosting ? 'rgba(245, 158, 11, 0.7)' : 'rgba(56, 189, 248, 0.7)');
            gradOuter.addColorStop(0.5, isBoosting ? 'rgba(217, 119, 6, 0.35)' : 'rgba(2, 132, 199, 0.35)');
            gradOuter.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = gradOuter;
            ctx.beginPath();
            ctx.ellipse(ringX + wakeLen * 0.5, 0, wakeLen * 0.55, wakeWidth * 1.4, 0, 0, Math.PI * 2);
            ctx.fill();

            // B. Cylindrical / Tubular Toroidal Plasma Stream from the ring's aperture
            let gradTube = ctx.createLinearGradient(ringX, 0, ringX + wakeLen, 0);
            gradTube.addColorStop(0, '#ffffff'); // Pure white-hot fusion entrance at ring center
            gradTube.addColorStop(0.25, isBoosting ? '#fde68a' : '#7dd3fc');
            gradTube.addColorStop(0.75, isBoosting ? '#d97706' : '#0284c7');
            gradTube.addColorStop(1, 'rgba(0, 0, 0, 0)');

            // Top and bottom boundary plasma sheath streams from the ring perimeter
            ctx.strokeStyle = gradTube;
            ctx.lineWidth = isBoosting ? 3 : 2;
            ctx.beginPath();
            // Upper stream
            ctx.moveTo(ringX, -ringRadiusY);
            ctx.bezierCurveTo(ringX + wakeLen * 0.3, -ringRadiusY * 1.1, ringX + wakeLen * 0.7, -ringRadiusY * 0.4, ringX + wakeLen, 0);
            // Lower stream
            ctx.moveTo(ringX, ringRadiusY);
            ctx.bezierCurveTo(ringX + wakeLen * 0.3, ringRadiusY * 1.1, ringX + wakeLen * 0.7, ringRadiusY * 0.4, ringX + wakeLen, 0);
            ctx.stroke();

            // Central high-energy relativistic laser/plasma core
            ctx.fillStyle = gradTube;
            ctx.beginPath();
            ctx.moveTo(ringX, -ringRadiusY * 0.55);
            ctx.lineTo(ringX + wakeLen * 0.85, 0);
            ctx.lineTo(ringX, ringRadiusY * 0.55);
            ctx.closePath();
            ctx.fill();

            // C. Pulsing Toroidal Magnetic Pinch Rings (Mach ripples along the wake)
            let numRipples = isBoosting ? 3 : 2;
            for (let i = 1; i <= numRipples; i++) {
                let ripDist = ringX + (wakeLen / (numRipples + 1)) * i;
                let ripRadY = ringRadiusY * (1 - (i / (numRipples + 1)) * 0.5);
                let ripRadX = ringRadiusX * 0.8;
                let ripAlpha = 1.0 - (i / (numRipples + 1)) * 0.6;
                ctx.save();
                ctx.globalAlpha = ripAlpha;
                ctx.strokeStyle = isBoosting ? '#fef3c7' : '#e0f2fe';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(ripDist, 0, ripRadX, ripRadY, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }

        // 3. THE TOROIDAL PLASMA RING STRUCTURE ITSELF
        // A luminous, self-sustaining ring of magnetic fusion plasma
        let ringGlowColor = isBoosting ? '#f59e0b' : '#38bdf8';
        let ringCoreColor = '#ffffff';

        // Outer plasma ring aura
        ctx.save();
        ctx.strokeStyle = ringGlowColor;
        ctx.lineWidth = isThrusting ? 3.5 : 2.2;
        ctx.shadowColor = ringGlowColor;
        ctx.shadowBlur = isThrusting ? 10 : 5;
        ctx.beginPath();
        ctx.ellipse(ringX, 0, ringRadiusX, ringRadiusY, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Inner white-hot fusion plasma core ring
        ctx.strokeStyle = ringCoreColor;
        ctx.lineWidth = isThrusting ? 1.8 : 1.2;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.ellipse(ringX, 0, ringRadiusX * 0.9, ringRadiusY * 0.95, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Orbital fusion plasma nodes revolving along the ring perimeter (tokamak effect)
        let ringTime = Date.now() * 0.012;
        let node1Y = Math.sin(ringTime) * ringRadiusY * 0.85;
        let node1X = ringX + Math.cos(ringTime) * ringRadiusX * 0.85;
        let node2Y = Math.sin(ringTime + Math.PI) * ringRadiusY * 0.85;
        let node2X = ringX + Math.cos(ringTime + Math.PI) * ringRadiusX * 0.85;

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(node1X, node1Y, isThrusting ? 1.8 : 1.2, 0, Math.PI * 2);
        ctx.arc(node2X, node2Y, isThrusting ? 1.8 : 1.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
        ctx.restore();

        ctx.save(); ctx.rotate(this.aimAngle); ctx.fillStyle = '#333';
        if(this.weapon === 'pistol') { ctx.beginPath(); ctx.rect(18, -3, 8, 6); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.rect(23, -2, 7, 4); ctx.fill(); ctx.stroke(); }
        else if (this.weapon === 'smg') { ctx.beginPath(); ctx.rect(20, -3, 10, 6); ctx.rect(26, 1, 3, 5); ctx.fill(); ctx.stroke(); }
        else if (this.weapon === 'laser') { ctx.beginPath(); ctx.rect(20, -2, 14, 4); ctx.fill(); ctx.stroke(); if (this.fuel >= this.maxFuel || !this.isPlayer) { ctx.shadowColor = '#e74c3c'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff4d4d'; } else ctx.fillStyle = '#550000'; ctx.fillRect(23, -1, 8, 2); ctx.shadowBlur = 0; }
        else if (this.weapon === 'torpedo') { ctx.beginPath(); ctx.rect(20, -5, 12, 10); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(32, 0, 3, 0, Math.PI*2); ctx.fill(); }
        ctx.restore(); ctx.restore();

        if (!this.isPlayer && this.showHealthTimer > 0) {
            ctx.fillStyle = '#e74c3c'; ctx.fillRect(-15, -45, 30, 4);
            ctx.fillStyle = '#2ecc71'; ctx.fillRect(-15, -45, 30 * Math.max(0, this.hp / this.maxHp), 4);
            ctx.strokeStyle = '#000000'; ctx.lineWidth = 1; ctx.strokeRect(-15, -45, 30, 4);
        }
        ctx.restore();
    }
}

class Bullet {
    constructor(x, y, angle, owner, speed, damage, type = 'normal') {
        this.x = x; this.y = y; this.owner = owner; this.vx = Math.cos(angle) * speed; this.vy = Math.sin(angle) * speed;
        this.damage = damage; this.type = type; this.size = type === 'torpedo' ? 6 : (type === 'laser' ? 2 : (type === 'bomb' ? 8 : 4));
        this.timer = type === 'torpedo' ? 150 : (type === 'bomb' ? 180 : 60); this.px = x; this.py = y;
        this.teleported = false;
    }
    update(dt = 1.0) {
        this.px = this.x; this.py = this.y;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.timer -= dt;

        // Relativistic Gravitational Deflection Around Wormholes & Spinning Black Holes
        if (this.type !== 'bomb') {
            if (typeof wormholes !== 'undefined') {
                for (let wh of wormholes) {
                    let bdx = wh.x - this.x;
                    let bdy = wh.y - this.y;
                    let bDist = Math.hypot(bdx, bdy);
                    let gravRadius = wh.pullRadius || 140;

                    // Escapable Gravitational Deflection
                    if (bDist < gravRadius && bDist > 1) {
                        let nx = bdx / bDist;
                        let ny = bdy / bDist;
                        let normDist = Math.max(0.12, bDist / gravRadius);
                        let pull = (1 - normDist) * 1.5 * dt;
                        this.vx += nx * pull;
                        this.vy += ny * pull;
                    }

                    // Projectile Transit through throat
                    if (!this.teleported && bDist < (wh.shadowRadius || 38) + 6) {
                        let partner = wormholes.find(w => w.id === wh.targetId);
                        if (partner) {
                            createParticles(this.x, this.y, '#cfe8ff', 12, 3, true);
                            let spd = Math.hypot(this.vx, this.vy) || 1;
                            let nx = this.vx / spd;
                            let ny = this.vy / spd;
                            this.x = partner.x + nx * ((partner.shadowRadius || 38) + 18);
                            this.y = partner.y + ny * ((partner.shadowRadius || 38) + 18);
                            this.px = this.x;
                            this.py = this.y;
                            this.teleported = true;
                            this.timer += 35; // Extend projectile timer
                            createParticles(this.x, this.y, '#ffffff', 14, 4, true);
                            sounds.playWormholeExit();
                            break;
                        }
                    }
                }
            }

            if (typeof blackHoles !== 'undefined') {
                for (let bh of blackHoles) {
                    let bdx = bh.x - this.x;
                    let bdy = bh.y - this.y;
                    let bDist = Math.hypot(bdx, bdy);
                    let gravR = bh.gravityRadius || 1150;

                    if (bDist < gravR && bDist > 1) {
                        let nx = bdx / bDist;
                        let ny = bdy / bDist;
                        let normDist = Math.max(0.06, bDist / gravR);
                        // General relativistic geodesic deflection of photon / projectile trajectory
                        let pull = ((1 - normDist) * 1.8 + (0.6 / (normDist * normDist + 0.1))) * 2.8 * dt;
                        this.vx += nx * pull;
                        this.vy += ny * pull;

                        // Kerr Frame Dragging Swirl
                        let spin = bh.spin || 1;
                        let tx = -ny * spin;
                        let ty = nx * spin;
                        this.vx += tx * (1.6 / (normDist + 0.18)) * 2.0 * dt;
                        this.vy += ty * (1.6 / (normDist + 0.18)) * 2.0 * dt;
                    }

                    // Light cannot escape: photons crossing into photon capture sphere are swallowed
                    let captureRadius = (bh.shadowRadius || 46) * 1.35;
                    if (bDist <= captureRadius) {
                        this.timer = -1; // Light cannot escape - swallowed by singularity
                        createParticles(this.x, this.y, '#9333ea', 4, 2);
                        break;
                    }
                }
            }
        }

        // Projectile Collision with Drifting Asteroids
        if (typeof asteroids !== 'undefined') {
            for (let ast of asteroids) {
                if (!ast.dead && Math.hypot(this.x - ast.x, this.y - ast.y) < ast.radius + this.size) {
                    ast.takeDamage(this.damage, this.x, this.y);
                    this.timer = -1;
                    createParticles(this.x, this.y, this.type === 'torpedo' ? '#e74c3c' : '#bdc3c7', 6, 3, true);
                    break;
                }
            }
        }

        const explodeTorpedo = (tx, ty) => {
            screenShake = 10;
            sounds.playExplosion(true);
            let cx = Math.floor(tx / TILE_SIZE), cy = Math.floor(ty / TILE_SIZE);
            for (let ny = cy - 2; ny <= cy + 2; ny++) {
                for (let nx = cx - 2; nx <= cx + 2; nx++) {
                    if (ny > 0 && ny < MAP_ROWS - 1 && nx > 0 && nx < MAP_COLS - 1 && map[ny] && map[ny][nx] === 1) {
                        map[ny][nx] = 0;
                        createParticles(nx*TILE_SIZE + TILE_SIZE/2, ny*TILE_SIZE + TILE_SIZE/2, '#555', 8, 3);
                    }
                }
            }
        };
        if (this.type === 'bomb' && this.timer <= 0) {
            createParticles(this.x, this.y, '#e74c3c', 30, 8, true);
            explodeTorpedo(this.x, this.y);
            entities.forEach(e => {
                if (e.hp > 0 && Math.hypot(e.x+e.w/2 - this.x, e.y+e.h/2 - this.y) < 120) {
                    e.takeDamage(this.damage, (e.x+e.w/2-this.x)*0.15, (e.y+e.h/2-this.y)*0.15);
                }
            });
            return;
        }
        if (this.type === 'bomb') return;

        if(checkCollision(this.x, this.y, this.size, this.size)) {
            this.timer = -1;
            createParticles(this.x, this.y, this.type === 'torpedo' ? '#e74c3c' : '#f1c40f', 5, 3, true);
            if (this.type === 'torpedo') explodeTorpedo(this.x, this.y);
        }

        entities.forEach(e => {
            if(e !== this.owner && e.hp > 0 && this.x > e.x && this.x < e.x+e.w && this.y > e.y && this.y < e.y+e.h) {
                if (e.deflector && this.type !== 'torpedo') {
                    let reflectAngle = Math.atan2(this.y - (e.y+e.h/2), this.x - (e.x+e.w/2));
                    let spd = Math.hypot(this.vx, this.vy) * 1.1;
                    this.vx = Math.cos(reflectAngle) * spd;
                    this.vy = Math.sin(reflectAngle) * spd;
                    this.owner = e;
                    createParticles(this.x, this.y, '#00ffff', 8, 4, true);
                    sounds.playDeflect();
                    addFloatingText(e.x + e.w/2, e.y, 'DEFLECTED!', '#9b59b6', 14);
                } else {
                    e.takeDamage(this.damage, this.vx*0.2, -2);
                    this.timer = -1;
                    if(this.type === 'torpedo') {
                        createParticles(this.x, this.y, '#e74c3c', 20, 6, true);
                        explodeTorpedo(this.x, this.y);
                    }
                }
            }
        });
    }
    draw(ctx) {
        if (this.type === 'torpedo') {
            ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI*2); ctx.fill();
        } else if (this.type === 'bomb') {
            ctx.fillStyle = (Math.floor(this.timer) % 15 < 7) ? '#e74c3c' : '#ffffff';
            ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
        } else {
            ctx.strokeStyle = '#f1c40f'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(this.px, this.py); ctx.lineTo(this.x, this.y); ctx.stroke();
        }
    }
}

class Crate {
    constructor(x, y, type) {
        this.x = x; this.y = y; this.type = type; this.w = 20; this.h = 20;
        this.bob = Math.random()*Math.PI*2;
    }
    update(dt = 1.0) {
        this.bob += 0.05 * dt;

        // Crate through wormhole with enhanced gravity
        if (typeof wormholes !== 'undefined') {
            for (let wh of wormholes) {
                let cdx = wh.x - (this.x + this.w / 2);
                let cdy = wh.y - (this.y + this.h / 2);
                let cDist = Math.hypot(cdx, cdy);
                let gravRadius = wh.pullRadius || 260;
                if (cDist < gravRadius && cDist > 1) {
                    let normDist = Math.max(0.1, cDist / gravRadius);
                    let pull = ((1 - normDist) * 0.9 + 0.35 / (normDist * normDist + 0.18)) * 1.2 * dt;
                    this.x += (cdx / cDist) * pull;
                    this.y += (cdy / cDist) * pull;
                }
                if (cDist < (wh.shadowRadius || 38)) {
                    let partner = wormholes.find(w => w.id === wh.targetId);
                    if (partner) {
                        this.x = partner.x - this.w / 2 + (Math.random() - 0.5) * 35;
                        this.y = partner.y - this.h / 2 + (Math.random() - 0.5) * 35;
                        createParticles(partner.x, partner.y, '#cfe8ff', 12, 3);
                        sounds.playWormholeExit();
                        break;
                    }
                }
            }
        }

        // Crates into Black Holes
        if (typeof blackHoles !== 'undefined' && !this.dead) {
            for (let bh of blackHoles) {
                let bdx = bh.x - (this.x + this.w / 2);
                let bdy = bh.y - (this.y + this.h / 2);
                let bDist = Math.hypot(bdx, bdy);
                let gravR = bh.gravityRadius || 1100;
                if (bDist < gravR && bDist > 1) {
                    let normDist = Math.max(0.06, bDist / gravR);
                    let pull = ((1 - normDist) * 0.75 + 0.12 / (normDist * normDist + 0.18)) * 0.95 * dt;
                    this.x += (bdx / bDist) * pull;
                    this.y += (bdy / bDist) * pull;
                }
                if (bDist <= (bh.shadowRadius || 46)) {
                    this.dead = true;
                    triggerTidalDisruption(this.x + this.w / 2, this.y + this.h / 2, bh, 18);
                    break;
                }
            }
        }

        for (let e of entities) {
            if(e.hp > 0 && e.x < this.x+this.w && e.x+e.w > this.x && e.y < this.y+this.h && e.y+e.h > this.y) {
                sounds.playPickup();
                let label = '';
                if(this.type === 'durability') {
                    e.maxHp += 50; e.hp = e.maxHp;
                    label = '+MAX HP';
                } else if (this.type === 'deflector') {
                    e.deflector = true; e.deflectorTimer = 3600;
                    label = 'DEFLECTOR ACTIVE';
                } else if (this.type === 'bomb') {
                    e.bombs = Math.min(5, e.bombs + 2);
                    label = '+2 BOMBS';
                } else {
                    label = this.type.toUpperCase();
                    if (e.weapons[0] === this.type || e.weapons[1] === this.type) {
                        if (this.type === 'torpedo') e.weapons[e.weaponIndex] = this.type;
                    } else if (!e.weapons[0]) {
                        e.weapons[0] = this.type; e.weaponIndex = 0;
                    } else if (!e.weapons[1]) {
                        e.weapons[1] = this.type; e.weaponIndex = 1;
                    } else {
                        e.weapons[e.weaponIndex] = this.type;
                    }
                }
                this.dead = true;
                if (e.isPlayer) {
                    score += 100;
                    addFloatingText(this.x + this.w/2, this.y, label, '#3498db', 14);
                    updateUI();
                }
                createParticles(this.x+10, this.y+10, '#3498db', 10, 5);
                break;
            }
        }
    }
    draw(ctx) {
        ctx.save(); ctx.translate(this.x, this.y + Math.sin(this.bob)*4); ctx.lineWidth = 2; ctx.strokeStyle = '#000';
        let color = '#3498db', txt = '';
        if(this.type === 'durability') { color = '#2ecc71'; txt = 'DUR'; }
        else if(this.type === 'deflector') { color = '#9b59b6'; txt = 'DEF'; }
        else if(this.type === 'bomb') { color = '#e67e22'; txt = 'BMB'; }
        else if(this.type === 'smg') txt = 'SMG';
        else if(this.type === 'laser') txt = 'LSR';
        else if(this.type === 'torpedo') txt = 'TOR';
        ctx.fillStyle = color; ctx.beginPath(); ctx.rect(0, 0, this.w, this.h); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '12px "Iosevka Charon", sans-serif'; ctx.fillText(txt, this.w/2, this.h/2 + 1);
        ctx.restore();
    }
}

class Asteroid {
    constructor(x, y, radius = 32, vx = 0, vy = 0, id = null) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.vx = vx || (Math.random() - 0.5) * 0.4;
        this.vy = vy || (Math.random() - 0.5) * 0.4;
        this.angle = Math.random() * Math.PI * 2;
        this.vRot = (Math.random() - 0.5) * 0.015;
        this.hp = Math.round(radius * 2.5);
        this.maxHp = this.hp;
        this.id = id || `ast_${Math.round(x)}_${Math.round(y)}`;
        this.dead = false;

        // Generate irregular polygon vertices
        let numVerts = 8 + Math.floor(Math.random() * 4);
        this.vertices = [];
        for (let i = 0; i < numVerts; i++) {
            let theta = (i / numVerts) * Math.PI * 2;
            let r = radius * (0.8 + Math.random() * 0.4);
            this.vertices.push({ x: Math.cos(theta) * r, y: Math.sin(theta) * r });
        }

        // Craters
        this.craters = [];
        let numCraters = Math.floor(radius / 10);
        for (let i = 0; i < numCraters; i++) {
            let ca = Math.random() * Math.PI * 2;
            let cd = Math.random() * radius * 0.55;
            this.craters.push({
                x: Math.cos(ca) * cd,
                y: Math.sin(ca) * cd,
                r: 3 + Math.random() * (radius * 0.22)
            });
        }

        this.spaghettified = false;
        this.spaghettiRatio = 1.0;
        this.spaghettiAngle = 0;
    }

    takeDamage(amt, hitX, hitY) {
        this.hp -= amt;
        createParticles(hitX || this.x, hitY || this.y, '#7f8c8d', 4, 3);
        if (this.hp <= 0 && !this.dead) {
            this.dead = true;
            if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.add(this.id);
            createParticles(this.x, this.y, '#95a5a6', 18, 5);
            sounds.playExplosion(false);

            // Shatter into smaller asteroids if large enough
            if (this.radius > 24) {
                let pieces = 2;
                for (let i = 0; i < pieces; i++) {
                    let offAngle = (i / pieces) * Math.PI * 2 + Math.random();
                    let childR = this.radius * 0.52;
                    let childVx = this.vx + Math.cos(offAngle) * 1.5;
                    let childVy = this.vy + Math.sin(offAngle) * 1.5;
                    asteroids.push(new Asteroid(this.x + Math.cos(offAngle) * (childR + 5), this.y + Math.sin(offAngle) * (childR + 5), childR, childVx, childVy));
                }
            }

            // Chance to drop supply crate or mineral bounty
            if (Math.random() < 0.28) {
                let types = ['durability', 'deflector', 'smg', 'laser', 'torpedo', 'bomb'];
                crates.push(new Crate(this.x - 10, this.y - 10, types[Math.floor(Math.random() * types.length)]));
            } else {
                let bounty = Math.round(this.maxHp * 8);
                score += bounty;
                addFloatingText(this.x, this.y, `+${bounty} W$`, '#f1c40f', 14);
                if (typeof updateUI === 'function') updateUI();
            }
        }
    }

    update(dt = 1.0) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle += this.vRot * dt;
        this.spaghettified = false;
        this.spaghettiRatio = 1.0;
        this.spaghettiAngle = 0;

        // Black Hole Gravity, Kerr Swirl, and Spaghettification on Asteroids
        if (typeof blackHoles !== 'undefined') {
            for (let bh of blackHoles) {
                let bdx = bh.x - this.x;
                let bdy = bh.y - this.y;
                let bDist = Math.hypot(bdx, bdy);
                let gravR = bh.gravityRadius || 1100;
                if (bDist < gravR && bDist > 1) {
                    let normDist = Math.max(0.06, bDist / gravR);
                    let pull = ((1 - normDist) * 0.75 + (0.12 / (normDist * normDist + 0.18))) * 0.95 * dt;
                    this.vx += (bdx / bDist) * pull;
                    this.vy += (bdy / bDist) * pull;

                    let spin = bh.spin || 1;
                    let tx = -(bdy / bDist) * spin;
                    let ty = (bdx / bDist) * spin;
                    this.vx += tx * (0.55 / (normDist + 0.35)) * 0.85 * dt;
                    this.vy += ty * (0.55 / (normDist + 0.35)) * 0.85 * dt;
                }

                // Tidal Spaghettification Zone for Asteroids
                let tidalRadius = bh.tidalRadius || 280;
                if (bDist < tidalRadius && bDist > 1 && !this.dead) {
                    this.spaghettified = true;
                    this.spaghettiAngle = Math.atan2(bdy, bdx);
                    let stretchIntensity = (1 - bDist / tidalRadius);
                    this.spaghettiRatio = Math.min(3.6, 1.0 + stretchIntensity * 2.6);

                    if (Math.random() < 0.35) {
                        createParticles(this.x, this.y, '#f59e0b', 1, 2);
                    }
                }

                if (bDist <= (bh.shadowRadius || 46) + this.radius) {
                    this.dead = true;
                    if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.add(this.id);
                    triggerTidalDisruption(this.x, this.y, bh, this.radius);
                    break;
                }
            }
        }

        // Stellar & Planetary Gravity on Asteroids
        if (typeof celestialBodies !== 'undefined' && !this.dead) {
            for (let body of celestialBodies) {
                let cdx = body.x - this.x;
                let cdy = body.y - this.y;
                let cDist = Math.hypot(cdx, cdy);
                let gRadius = body.gravityRadius || (body.type === 'star' ? body.radius * 8 : body.radius * 6);

                if (cDist < gRadius && cDist > 1) {
                    let normDist = Math.max(0.1, cDist / gRadius);
                    let pull = 0;
                    if (body.type === 'star') {
                        pull = ((1 - normDist) * 0.45 + (0.05 / (normDist * normDist + 0.1))) * (body.gravityStrength || 1.0) * dt;
                    } else if (body.type === 'planet') {
                        pull = (1 - normDist) * 0.3 * (body.gravityStrength || 0.5) * dt;
                    }
                    this.vx += (cdx / cDist) * pull;
                    this.vy += (cdy / cDist) * pull;
                }

                // Asteroid incinerated in Star core
                if (body.type === 'star' && cDist <= body.radius + this.radius) {
                    this.dead = true;
                    if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.add(this.id);
                    createParticles(this.x, this.y, body.color || '#f59e0b', 16, 5);
                    break;
                }

                // Asteroid crash impact on Planet
                if (body.type === 'planet' && cDist <= body.radius + this.radius) {
                    this.dead = true;
                    if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.add(this.id);
                    createParticles(this.x, this.y, '#7f8c8d', 14, 4);
                    break;
                }
            }
        }

        // Wormhole Suction & Einstein-Rosen Bridge Transit for Asteroids
        if (typeof wormholes !== 'undefined' && !this.dead) {
            for (let wh of wormholes) {
                let wdx = wh.x - this.x;
                let wdy = wh.y - this.y;
                let wDist = Math.hypot(wdx, wdy);
                let gravR = wh.pullRadius || 180;

                // Gravitational suction toward wormhole throat
                if (wDist < gravR && wDist > 1) {
                    let normDist = Math.max(0.08, wDist / gravR);
                    let pull = ((1 - normDist) * 1.1 + (0.3 / (normDist * normDist + 0.15))) * dt;
                    this.vx += (wdx / wDist) * pull;
                    this.vy += (wdy / wDist) * pull;
                }

                // Sucked into Throat -> Ejected through partner mouth!
                if (wDist < (wh.shadowRadius || 36) + this.radius * 0.6) {
                    let partner = wormholes.find(w => w.id === wh.targetId);
                    let destX = partner ? partner.x : (wh.targetX || wh.x);
                    let destY = partner ? partner.y : (wh.targetY || wh.y);
                    let destRadius = partner ? (partner.throatRadius || 36) : 36;

                    createParticles(this.x, this.y, '#cfe8ff', 18, 5, true);
                    sounds.playWormholeExit();

                    let spd = Math.max(Math.hypot(this.vx, this.vy) * 1.3, 4.5);
                    let outAngle = Math.atan2(this.vy, this.vx);
                    if (Math.hypot(this.vx, this.vy) < 0.2) outAngle = Math.random() * Math.PI * 2;

                    // Large asteroids fracture into fragments from tidal transit stress
                    if (this.radius > 24) {
                        this.dead = true;
                        if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.add(this.id);
                        let pieces = 2;
                        for (let i = 0; i < pieces; i++) {
                            let pieceAngle = outAngle + (i === 0 ? 0.35 : -0.35);
                            let childR = this.radius * 0.52;
                            let spawnDist = destRadius + childR + 25;
                            let cx = destX + Math.cos(pieceAngle) * spawnDist;
                            let cy = destY + Math.sin(pieceAngle) * spawnDist;
                            let childVx = Math.cos(pieceAngle) * (spd + 1.0);
                            let childVy = Math.sin(pieceAngle) * (spd + 1.0);
                            asteroids.push(new Asteroid(cx, cy, childR, childVx, childVy));
                        }
                        createParticles(destX, destY, '#ffffff', 25, 6, true);
                        break;
                    } else {
                        // Small/medium asteroid shoots out intact
                        let spawnDist = destRadius + this.radius + 30;
                        this.x = destX + Math.cos(outAngle) * spawnDist;
                        this.y = destY + Math.sin(outAngle) * spawnDist;
                        this.vx = Math.cos(outAngle) * spd;
                        this.vy = Math.sin(outAngle) * spd;
                        createParticles(destX, destY, '#ffffff', 20, 5, true);
                        break;
                    }
                }
            }
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Tidal spaghettification transform
        if (this.spaghettified) {
            ctx.rotate(this.spaghettiAngle);
            ctx.scale(this.spaghettiRatio, 1.0 / Math.sqrt(this.spaghettiRatio));
            ctx.rotate(-this.spaghettiAngle);
        }

        ctx.rotate(this.angle);

        // Body fill & gradient shading (molten incandescent tidal glow if spaghettified)
        if (this.spaghettified && this.spaghettiRatio > 1.15) {
            let heat = Math.min(1.0, (this.spaghettiRatio - 1.15) / 2.0);
            let moltenGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, this.radius);
            moltenGrad.addColorStop(0, '#ffffff'); // White-hot internal tidal friction core
            moltenGrad.addColorStop(0.35, '#fef08a');
            moltenGrad.addColorStop(0.7, '#f59e0b');
            moltenGrad.addColorStop(1, '#ef4444');
            ctx.fillStyle = moltenGrad;
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2.0;
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 8 * heat;
        } else {
            ctx.fillStyle = '#4a4d52';
            ctx.strokeStyle = '#2b2e32';
            ctx.lineWidth = 2.5;
        }

        ctx.beginPath();
        if (this.vertices.length > 0) {
            ctx.moveTo(this.vertices[0].x, this.vertices[0].y);
            for (let i = 1; i < this.vertices.length; i++) {
                ctx.lineTo(this.vertices[i].x, this.vertices[i].y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // Craters
        ctx.fillStyle = '#373a3e';
        ctx.strokeStyle = '#232528';
        ctx.lineWidth = 1;
        this.craters.forEach(cr => {
            ctx.beginPath();
            ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });

        ctx.restore();
    }
}