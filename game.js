function updateUI() {
    let p = entities[0];
    if(!p) return;
    document.getElementById('health-val').innerText = Math.max(0, Math.round((p.hp/p.maxHp)*100)) + '%';
    document.getElementById('fuel-val').innerText = Math.max(0, Math.round((p.fuel/p.maxFuel)*100)) + '%';

    let spdEl = document.getElementById('speed-val');
    if (spdEl) {
        let spd = (Math.hypot(p.vx || 0, p.vy || 0) * 0.42).toFixed(2);
        spdEl.innerText = `${spd} LH`;
    }

    let names = { 'pistol': 'PISTOL', 'smg': 'SMG', 'laser': 'LASER', 'torpedo': 'TORPEDO', null: 'EMPTY' };
    let w1 = names[p.weapons[0]] || 'NONE';
    let w2 = names[p.weapons[1]] || 'NONE';
    document.getElementById('weapon-name').innerText = `${p.weaponIndex === 0 ? '> ' : ''}${w1} | ${p.weaponIndex === 1 ? '> ' : ''}${w2}`;
    document.getElementById('bomb-count').innerText = p.bombs;

    let statusEl = document.getElementById('status-effect');
    if (statusEl) {
        if (p.deflector && p.deflectorTimer > 0) {
            statusEl.style.display = 'block';
            statusEl.innerText = `DEFLECTOR: ${Math.ceil(p.deflectorTimer/60)}S`;
        } else {
            statusEl.style.display = 'none';
        }
    }

    if (score > highScore) {
        highScore = score;
        storage.setItem('spaceboy_highscore', highScore.toString());
    }

    document.getElementById('score').innerText = score;
    let hiEl = document.getElementById('high-score');
    if (hiEl) hiEl.innerText = highScore;
}

/** TACTICAL DEEP-SPACE RADAR HUD (INFINITE COSMIC SCANNER) */
function drawMinimap(dt = 1.0) {
    mmCtx.clearRect(0, 0, mmCanvas.width, mmCanvas.height);
    let p = entities[0];
    if (!p) return;

    let rCenterX = mmCanvas.width / 2;
    let rCenterY = mmCanvas.height / 2;
    let scanRadiusWorld = 2600; // 2600 px scan radius in deep space
    let radarRadiusPixels = Math.min(rCenterX, rCenterY) - 6;
    let worldToRadar = radarRadiusPixels / scanRadiusWorld;

    // Background circular radar frame
    mmCtx.save();
    mmCtx.fillStyle = 'rgba(5, 10, 20, 0.82)';
    mmCtx.beginPath();
    mmCtx.arc(rCenterX, rCenterY, radarRadiusPixels, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    mmCtx.lineWidth = 1.5;
    mmCtx.stroke();

    // Concentric range rings
    mmCtx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
    mmCtx.lineWidth = 1;
    [800, 1600, 2400].forEach(r => {
        mmCtx.beginPath();
        mmCtx.arc(rCenterX, rCenterY, r * worldToRadar, 0, Math.PI * 2);
        mmCtx.stroke();
    });

    // Crosshairs
    mmCtx.beginPath();
    mmCtx.moveTo(rCenterX - radarRadiusPixels, rCenterY);
    mmCtx.lineTo(rCenterX + radarRadiusPixels, rCenterY);
    mmCtx.moveTo(rCenterX, rCenterY - radarRadiusPixels);
    mmCtx.lineTo(rCenterX, rCenterY + radarRadiusPixels);
    mmCtx.stroke();

    let px = p.x + p.w / 2;
    let py = p.y + p.h / 2;

    // 1. Black Holes (Swirling Purple/Black Vortex Blip)
    if (typeof blackHoles !== 'undefined') {
        blackHoles.forEach(bh => {
            let dx = bh.x - px;
            let dy = bh.y - py;
            let dist = Math.hypot(dx, dy);
            if (dist < scanRadiusWorld) {
                let rx = rCenterX + dx * worldToRadar;
                let ry = rCenterY + dy * worldToRadar;
                let pulse = (Math.sin(Date.now() * 0.009) + 1) * 0.5;

                mmCtx.fillStyle = 'rgba(168, 85, 247, 0.45)';
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 7 + pulse * 3, 0, Math.PI * 2);
                mmCtx.fill();

                mmCtx.strokeStyle = '#c084fc';
                mmCtx.lineWidth = 1.5;
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 4.5, 0, Math.PI * 2);
                mmCtx.stroke();

                mmCtx.fillStyle = '#000000';
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 2.5, 0, Math.PI * 2);
                mmCtx.fill();
            }
        });
    }

    // 2. Celestial Bodies (Stars & Planets)
    if (typeof celestialBodies !== 'undefined') {
        celestialBodies.forEach(body => {
            let dx = body.x - px;
            let dy = body.y - py;
            let dist = Math.hypot(dx, dy);
            if (dist < scanRadiusWorld) {
                let rx = rCenterX + dx * worldToRadar;
                let ry = rCenterY + dy * worldToRadar;
                if (body.type === 'star') {
                    mmCtx.fillStyle = body.color || '#f59e0b';
                    mmCtx.beginPath();
                    mmCtx.arc(rx, ry, 4, 0, Math.PI * 2);
                    mmCtx.fill();
                } else {
                    mmCtx.fillStyle = body.color || '#0284c7';
                    mmCtx.beginPath();
                    mmCtx.arc(rx, ry, 3, 0, Math.PI * 2);
                    mmCtx.fill();
                }
            }
        });
    }

    // 3. Wormholes
    if (typeof wormholes !== 'undefined') {
        wormholes.forEach(wh => {
            let dx = wh.x - px;
            let dy = wh.y - py;
            let dist = Math.hypot(dx, dy);
            if (dist < scanRadiusWorld) {
                let rx = rCenterX + dx * worldToRadar;
                let ry = rCenterY + dy * worldToRadar;
                mmCtx.strokeStyle = '#ffffff';
                mmCtx.lineWidth = 1.5;
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
                mmCtx.stroke();
                mmCtx.fillStyle = '#38bdf8';
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 1.5, 0, Math.PI * 2);
                mmCtx.fill();
            }
        });
    }

    // 4. Asteroids (Small gray blips)
    if (typeof asteroids !== 'undefined') {
        mmCtx.fillStyle = 'rgba(148, 163, 184, 0.6)';
        asteroids.forEach(ast => {
            if (!ast.dead) {
                let dx = ast.x - px;
                let dy = ast.y - py;
                let dist = Math.hypot(dx, dy);
                if (dist < scanRadiusWorld) {
                    let rx = rCenterX + dx * worldToRadar;
                    let ry = rCenterY + dy * worldToRadar;
                    mmCtx.fillRect(rx - 1, ry - 1, 2, 2);
                }
            }
        });
    }

    // 5. Crates
    crates.forEach(c => {
        let dx = c.x - px;
        let dy = c.y - py;
        let dist = Math.hypot(dx, dy);
        if (dist < scanRadiusWorld) {
            let rx = rCenterX + dx * worldToRadar;
            let ry = rCenterY + dy * worldToRadar;
            mmCtx.fillStyle = '#f1c40f';
            mmCtx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
        }
    });

    // 6. Enemies (Pulsing Red Radar Blips)
    let pulse = (Math.sin(Date.now() * 0.008) + 1) * 0.5;
    for (let i = 1; i < entities.length; i++) {
        let e = entities[i];
        if (e.hp > 0) {
            let dx = (e.x + e.w / 2) - px;
            let dy = (e.y + e.h / 2) - py;
            let dist = Math.hypot(dx, dy);
            if (dist < scanRadiusWorld) {
                let rx = rCenterX + dx * worldToRadar;
                let ry = rCenterY + dy * worldToRadar;
                mmCtx.fillStyle = `rgba(239, 68, 68, ${0.7 + pulse * 0.3})`;
                mmCtx.beginPath();
                mmCtx.arc(rx, ry, 2.5, 0, Math.PI * 2);
                mmCtx.fill();
            }
        }
    }

    // 7. Player at Radar Center
    if (p.hp > 0) {
        mmCtx.fillStyle = '#00ffff';
        mmCtx.beginPath();
        mmCtx.arc(rCenterX, rCenterY, 3, 0, Math.PI * 2);
        mmCtx.fill();

        // Aim Vector Line
        mmCtx.strokeStyle = 'rgba(0, 255, 255, 0.7)';
        mmCtx.lineWidth = 1.5;
        mmCtx.beginPath();
        mmCtx.moveTo(rCenterX, rCenterY);
        mmCtx.lineTo(rCenterX + Math.cos(p.aimAngle) * 12, rCenterY + Math.sin(p.aimAngle) * 12);
        mmCtx.stroke();
    }

    // Rotating Radar Sweep Line
    radarSweepAngle = (radarSweepAngle + 0.03 * dt) % (Math.PI * 2);
    mmCtx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    mmCtx.lineWidth = 1;
    mmCtx.beginPath();
    mmCtx.moveTo(rCenterX, rCenterY);
    mmCtx.lineTo(rCenterX + Math.cos(radarSweepAngle) * radarRadiusPixels, rCenterY + Math.sin(radarSweepAngle) * radarRadiusPixels);
    mmCtx.stroke();

    mmCtx.restore();
}

/** DYNAMIC AMBIENT SPAWNING IN INFINITE UNIVERSE */
function getSafeEnemySpawn(px, py) {
    let angle = Math.random() * Math.PI * 2;
    let dist = 650 + Math.random() * 450;
    return { x: px + Math.cos(angle) * dist, y: py + Math.sin(angle) * dist };
}

function initContinuousSpawning() {
    enemySpawnAccumulator = 0;
    crateAccumulator = 0;
    enemiesKilledTotal = 0;

    let p = entities[0];
    let px = p ? p.x : 0;
    let py = p ? p.y : 0;

    let count = Math.min(initialEnemies, maxEnemies);
    let classes = ['grunt', 'grunt', 'assault', 'sniper'];
    for (let i = 0; i < count; i++) {
        let s = getSafeEnemySpawn(px, py);
        let chosenClass = classes[Math.floor(Math.random() * classes.length)];
        entities.push(new Mercenary(s.x, s.y, false, chosenClass));
    }
}

function updateContinuousSpawning(dt = 1.0, deltaTime = 16.66) {
    enemySpawnAccumulator += deltaTime;

    let p = entities[0];
    if (!p) return;
    let px = p.x + p.w / 2;
    let py = p.y + p.h / 2;

    // Cull enemies that have drifted too far from the player (> 2200px)
    for (let i = entities.length - 1; i >= 1; i--) {
        let e = entities[i];
        if (Math.hypot((e.x + e.w / 2) - px, (e.y + e.h / 2) - py) > 2200) {
            entities.splice(i, 1);
        }
    }

    let dynamicMax = Math.min(maxEnemies + Math.floor(enemiesKilledTotal / 12), 16);
    let activeEnemies = entities.filter(e => !e.isPlayer && e.hp > 0).length;

    if (enemySpawnAccumulator >= spawnIntervalMs && activeEnemies < dynamicMax) {
        enemySpawnAccumulator = 0;
        let s = getSafeEnemySpawn(px, py);

        let classes = ['grunt', 'grunt', 'assault'];
        if (enemiesKilledTotal >= 6) classes.push('assault', 'sniper');
        if (enemiesKilledTotal >= 14) classes.push('sniper', 'assault');

        let chosenClass = classes[Math.floor(Math.random() * classes.length)];
        entities.push(new Mercenary(s.x, s.y, false, chosenClass));
    }

    // Crates spawn periodically in deep space near player
    crateAccumulator += deltaTime;
    if (crateAccumulator >= 5000) {
        crateAccumulator = 0;
        if (crates.length < 5) {
            let s = getSafeEnemySpawn(px, py);
            let types = ['durability', 'deflector', 'smg', 'laser', 'torpedo', 'bomb'];
            crates.push(new Crate(s.x, s.y, types[Math.floor(Math.random() * types.length)]));
        }
    }
}

function togglePause() {
    if (!gameActive || (entities[0] && entities[0].hp <= 0)) return;
    gamePaused = !gamePaused;
    let pauseOverlay = document.getElementById('pause-overlay');
    if (pauseOverlay) {
        pauseOverlay.style.display = gamePaused ? 'flex' : 'none';
    }
}

/** GENERAL RELATIVISTIC GRAVITATIONAL DEFLECTION (LENSING AROUND WORMHOLES & BLACK HOLES) */
function applyGravitationalLensing(worldX, worldY) {
    let lx = worldX;
    let ly = worldY;
    let stretch = 1.0;
    let stretchAngle = 0;
    let visible = true;
    let brightness = 1.0;

    // Wormhole Lensing
    if (typeof wormholes !== 'undefined') {
        for (let wh of wormholes) {
            let dx = lx - wh.x;
            let dy = ly - wh.y;
            let dist = Math.hypot(dx, dy);
            if (dist < wh.lensRadius && dist >= wh.throatRadius) {
                let r0 = wh.throatRadius;
                let apparentDist = (dist + Math.sqrt(dist * dist + 4 * r0 * r0)) * 0.5;
                let nx = dx / dist;
                let ny = dy / dist;
                lx = wh.x + nx * apparentDist;
                ly = wh.y + ny * apparentDist;
                stretch = Math.min(3.5, apparentDist / dist);
                stretchAngle = Math.atan2(dy, dx) + Math.PI / 2;
                brightness = Math.min(2.5, 1.0 + (r0 * r0 * 1.2) / (dist * dist - r0 * r0 * 0.75 + 1));
            } else if (dist < wh.throatRadius) {
                visible = false;
            }
        }
    }

    // Black Hole Lensing & Singularity Occultation (Light Cannot Escape Event Horizon)
    if (typeof blackHoles !== 'undefined') {
        for (let bh of blackHoles) {
            let dx = lx - bh.x;
            let dy = ly - bh.y;
            let dist = Math.hypot(dx, dy);
            let gravR = (bh.gravityRadius || 1150) * 0.75;
            let rs = bh.shadowRadius || 46;
            if (dist < gravR && dist >= rs) {
                let apparentDist = (dist + Math.sqrt(dist * dist + 6 * rs * rs)) * 0.5;
                let nx = dx / dist;
                let ny = dy / dist;
                lx = bh.x + nx * apparentDist;
                ly = bh.y + ny * apparentDist;
                stretch = Math.min(4.5, apparentDist / dist);
                stretchAngle = Math.atan2(dy, dx) + Math.PI / 2;
                brightness = Math.min(3.0, 1.0 + (rs * rs * 2.2) / (dist * dist - rs * rs * 0.8 + 1));
            } else if (dist < rs) {
                visible = false; // Completely occulted behind event horizon - light cannot escape
            }
        }
    }

    return { x: lx, y: ly, visible, stretch, angle: stretchAngle, brightness };
}

/** TRAVERSABLE WORMHOLE RENDERER */
function drawWormhole(wh, ctx, dt = 1.0) {
    let r0 = wh.throatRadius || 36;
    let lensR = wh.lensRadius || 220;

    ctx.save();
    wh.rotation = (wh.rotation + 0.002 * dt) % (Math.PI * 2);

    // 1. Spacetime Distortion & Gravitational Caustic Halo
    let lensGrad = ctx.createRadialGradient(wh.x, wh.y, r0, wh.x, wh.y, lensR);
    lensGrad.addColorStop(0, 'rgba(235, 245, 255, 0.22)');
    lensGrad.addColorStop(0.2, 'rgba(190, 225, 255, 0.08)');
    lensGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lensGrad;
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, lensR, 0, Math.PI * 2);
    ctx.fill();

    // Secondary Gravitational Arcs
    ctx.strokeStyle = 'rgba(230, 245, 255, 0.3)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, r0 * 1.1, 0, Math.PI * 2);
    ctx.stroke();

    // 2. The Celestial Throat Window (View into partner destination cosmos)
    ctx.save();
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, r0, 0, Math.PI * 2);
    ctx.clip();

    let throatCosmos = ctx.createRadialGradient(wh.x, wh.y, 0, wh.x, wh.y, r0);
    throatCosmos.addColorStop(0, '#030408');
    throatCosmos.addColorStop(0.8, '#060a16');
    throatCosmos.addColorStop(1, '#0c182c');
    ctx.fillStyle = throatCosmos;
    ctx.fillRect(wh.x - r0, wh.y - r0, r0 * 2, r0 * 2);

    if (wh.celestialStars) {
        wh.celestialStars.forEach(s => {
            s.angle += s.speed * dt;
            let r = r0 * Math.sin(s.radiusRatio * (Math.PI / 2)) * 0.93;
            let sx = wh.x + Math.cos(s.angle + wh.rotation) * r;
            let sy = wh.y + Math.sin(s.angle + wh.rotation) * r;
            let edgeDistRatio = r / r0;
            let edgeFade = 1.0 - edgeDistRatio * 0.35;

            ctx.save();
            ctx.globalAlpha = s.brightness * edgeFade;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(0.6, s.size * (1.0 - edgeDistRatio * 0.3)), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }
    ctx.restore();

    // 3. Inflowing Cosmic Matter Accretion Filaments (Suction into throat)
    if (!wh.inflowParticles) {
        wh.inflowParticles = [];
        for (let i = 0; i < 24; i++) {
            wh.inflowParticles.push({
                distRatio: Math.random(),
                angle: Math.random() * Math.PI * 2,
                speed: 0.007 + Math.random() * 0.012,
                size: 1.0 + Math.random() * 1.6,
                color: Math.random() > 0.3 ? '#e0f2fe' : '#bae6fd'
            });
        }
    }
    wh.inflowParticles.forEach(p => {
        p.distRatio -= p.speed * dt;
        p.angle += (0.018 / (p.distRatio + 0.12)) * dt;
        if (p.distRatio <= 0.05) {
            p.distRatio = 0.95 + Math.random() * 0.05;
            p.angle = Math.random() * Math.PI * 2;
        }
        let pDist = r0 + p.distRatio * (lensR - r0);
        let px = wh.x + Math.cos(p.angle) * pDist;
        let py = wh.y + Math.sin(p.angle) * pDist;
        ctx.save();
        ctx.globalAlpha = Math.sin(p.distRatio * Math.PI) * 0.7;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // 4. Einstein Ring (Photon Sphere)
    ctx.save();
    ctx.strokeStyle = 'rgba(215, 238, 255, 0.45)';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, r0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, r0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/** ROTATING KERR BLACK HOLE RENDERER (SLOW CINEMATIC SPIN, VAST DISTANT AURA & ACCRETION DISK) */
function drawBlackHole(bh, ctx, dt = 1.0) {
    ctx.save();
    // Majestic, slow, cinematic vortex rotation
    bh.rotation = (bh.rotation + 0.0055 * (bh.spin || 1) * dt) % (Math.PI * 2);

    let rs = bh.shadowRadius || 46;
    let rAcc = bh.accretionRadius || 360;
    let vastR = Math.min(680, bh.gravityRadius || 1150);

    // 1. Vast Deep-Space Gravitational Lensing Aura (Strong Spacetime Glow - Visible from Afar)
    let vastGrad = ctx.createRadialGradient(bh.x, bh.y, rs, bh.x, bh.y, vastR);
    vastGrad.addColorStop(0, 'rgba(168, 85, 247, 0.45)');
    vastGrad.addColorStop(0.2, 'rgba(56, 189, 248, 0.28)');
    vastGrad.addColorStop(0.5, 'rgba(147, 51, 234, 0.12)');
    vastGrad.addColorStop(0.8, 'rgba(30, 58, 138, 0.04)');
    vastGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = vastGrad;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, vastR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Intense Ergosphere Luminous Corona (Strong Radiant Glow Hugging the Horizon - No Bands)
    let coronaR = rs * 3.2;
    let coronaGrad = ctx.createRadialGradient(bh.x, bh.y, rs * 0.95, bh.x, bh.y, coronaR);
    coronaGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');   // Blazing white at photon edge
    coronaGrad.addColorStop(0.18, 'rgba(56, 189, 248, 0.85)'); // Electric cyan
    coronaGrad.addColorStop(0.45, 'rgba(168, 85, 247, 0.55)'); // Luminous violet
    coronaGrad.addColorStop(0.75, 'rgba(59, 130, 246, 0.22)'); // Deep blue
    coronaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coronaGrad;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, coronaR, 0, Math.PI * 2);
    ctx.fill();

    // 3. Active Kerr Relativistic Accretion Inflow (Luminous Cosmic Matter Sparks Sucked Inward)
    if (!bh.inflowParticles) {
        bh.inflowParticles = [];
        for (let i = 0; i < 48; i++) {
            bh.inflowParticles.push({
                distRatio: Math.random(),
                angle: Math.random() * Math.PI * 2,
                speed: 0.006 + Math.random() * 0.01,
                size: 1.2 + Math.random() * 2.0,
                color: Math.random() > 0.4 ? '#38bdf8' : (Math.random() > 0.5 ? '#f59e0b' : '#c084fc')
            });
        }
    }
    let spinDir = bh.spin || 1;
    bh.inflowParticles.forEach(p => {
        p.distRatio -= p.speed * dt;
        p.angle += spinDir * (0.022 / (p.distRatio * p.distRatio + 0.12)) * dt;
        if (p.distRatio <= 0.04) {
            p.distRatio = 0.95 + Math.random() * 0.05;
            p.angle = Math.random() * Math.PI * 2;
        }
        let curR = rs + p.distRatio * (rs * 4.2);
        let px = bh.x + Math.cos(p.angle) * curR;
        let py = bh.y + Math.sin(p.angle) * curR;

        ctx.save();
        ctx.globalAlpha = Math.sin(p.distRatio * Math.PI) * 0.95;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // 4. Ultra-Strong Razor-Sharp Einstein Photon Ring (Brilliant Multi-Layer Bloom)
    ctx.save();
    // Outer vibrant cyan/violet glow bloom
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 6.0;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 28;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, rs * 1.08, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary violet bloom
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, rs * 1.08, 0, Math.PI * 2);
    ctx.stroke();

    // Brilliant white razor-sharp photon core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, rs * 1.08, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 5. Absolute Event Horizon Shadow (Light Cannot Escape - Total Blackness)
    ctx.save();
    // Inner absorption falloff around horizon boundary
    let absorbGrad = ctx.createRadialGradient(bh.x, bh.y, rs * 0.7, bh.x, bh.y, rs * 1.05);
    absorbGrad.addColorStop(0, '#000000');
    absorbGrad.addColorStop(0.9, '#000000');
    absorbGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = absorbGrad;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, rs * 1.05, 0, Math.PI * 2);
    ctx.fill();

    // Pure absolute-black event horizon core
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, rs, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
}

/** CELESTIAL BODY RENDERER (STARS OF 5 LIFECYCLES & RINGED PLANETS) */
function drawCelestialBody(body, ctx, dt = 1.0) {
    ctx.save();

    if (body.type === 'star') {
        body.pulse = (body.pulse || 0) + 0.02 * dt;
        let r = body.radius;
        let pulseFactor = 1.0 + Math.sin(body.pulse) * 0.03;

        // 1. Broad Stellar Corona Aura
        let coronaGrad = ctx.createRadialGradient(body.x, body.y, r * 0.6, body.x, body.y, r * 3.5);
        coronaGrad.addColorStop(0, body.color);
        coronaGrad.addColorStop(0.35, body.coronaColor);
        coronaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coronaGrad;
        ctx.beginPath();
        ctx.arc(body.x, body.y, r * 3.5, 0, Math.PI * 2);
        ctx.fill();

        // 2. Solar Prominence Arcs
        if (body.subtype !== 'pulsar' && body.subtype !== 'white_dwarf') {
            ctx.strokeStyle = body.color;
            ctx.lineWidth = 2.0;
            for (let i = 0; i < 4; i++) {
                let arcA = body.pulse * 0.4 + (i / 4) * Math.PI * 2;
                let promH = r * (1.15 + Math.sin(body.pulse * 1.5 + i) * 0.15);
                ctx.beginPath();
                ctx.arc(body.x, body.y, promH, arcA - 0.25, arcA + 0.25);
                ctx.stroke();
            }
        }

        // 3. Pulsar Lighthouse Beams
        if (body.subtype === 'pulsar') {
            let bLen = 1400;
            let bWidth = 50;

            for (let dir = -1; dir <= 1; dir += 2) {
                let angle = (body.beamAngle || 0) + (dir === 1 ? 0 : Math.PI);
                let cosA = Math.cos(angle), sinA = Math.sin(angle);
                let perpX = -sinA * bWidth, perpY = cosA * bWidth;

                let beamGrad = ctx.createLinearGradient(body.x, body.y, body.x + cosA * bLen, body.y + sinA * bLen);
                beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
                beamGrad.addColorStop(0.2, 'rgba(6, 182, 212, 0.55)');
                beamGrad.addColorStop(0.8, 'rgba(56, 189, 248, 0.15)');
                beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

                ctx.fillStyle = beamGrad;
                ctx.beginPath();
                ctx.moveTo(body.x, body.y);
                ctx.lineTo(body.x + cosA * bLen + perpX, body.y + sinA * bLen + perpY);
                ctx.lineTo(body.x + cosA * bLen - perpX, body.y + sinA * bLen - perpY);
                ctx.closePath();
                ctx.fill();
            }
        }

        // 4. Solid Incandescent Star Core
        let coreGrad = ctx.createRadialGradient(body.x, body.y, 0, body.x, body.y, r * pulseFactor);
        coreGrad.addColorStop(0, body.coreColor || '#ffffff');
        coreGrad.addColorStop(0.7, body.color);
        coreGrad.addColorStop(1, body.coronaColor);
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(body.x, body.y, r * pulseFactor, 0, Math.PI * 2);
        ctx.fill();

    } else if (body.type === 'planet') {
        body.rotation = (body.rotation || 0) + 0.003 * dt;
        let r = body.radius;

        // 1. Planetary Rings (rendered behind planet for back half)
        if (body.ringOuter > 0) {
            ctx.save();
            ctx.translate(body.x, body.y);
            ctx.rotate(body.tilt || 0);

            let ringGrad = ctx.createRadialGradient(0, 0, body.ringInner, 0, 0, body.ringOuter);
            ringGrad.addColorStop(0, body.ringColor);
            ringGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
            ringGrad.addColorStop(1, body.ringColor);

            ctx.strokeStyle = ringGrad;
            ctx.lineWidth = body.ringOuter - body.ringInner;
            let midR = (body.ringInner + body.ringOuter) / 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, midR, midR * 0.35, 0, Math.PI, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 2. Planet Sphere Body
        ctx.save();
        ctx.beginPath();
        ctx.arc(body.x, body.y, r, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = body.color;
        ctx.fillRect(body.x - r, body.y - r, r * 2, r * 2);

        if (body.subtype === 'gas_giant' && body.bandColor) {
            ctx.fillStyle = body.bandColor;
            for (let b = -4; b <= 4; b += 2) {
                ctx.fillRect(body.x - r, body.y + b * (r * 0.2), r * 2, r * 0.12);
            }
        } else if (body.subtype === 'terrestrial' && body.landColor) {
            ctx.fillStyle = body.landColor;
            ctx.beginPath();
            ctx.arc(body.x - r * 0.2, body.y - r * 0.1, r * 0.55, 0, Math.PI * 2);
            ctx.arc(body.x + r * 0.35, body.y + r * 0.3, r * 0.4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = body.cloudColor;
            ctx.beginPath();
            ctx.arc(body.x - r * 0.4, body.y + r * 0.2, r * 0.3, 0, Math.PI * 2);
            ctx.arc(body.x + r * 0.1, body.y - r * 0.4, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
        }

        // Day/Night Atmospheric Terminator Shading
        let shadeGrad = ctx.createRadialGradient(body.x - r * 0.4, body.y - r * 0.4, r * 0.1, body.x, body.y, r * 1.05);
        shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
        shadeGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.25)');
        shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
        ctx.fillStyle = shadeGrad;
        ctx.fillRect(body.x - r, body.y - r, r * 2, r * 2);
        ctx.restore();

        // 3. Front Half of Planetary Rings
        if (body.ringOuter > 0) {
            ctx.save();
            ctx.translate(body.x, body.y);
            ctx.rotate(body.tilt || 0);
            let ringGrad = ctx.createRadialGradient(0, 0, body.ringInner, 0, 0, body.ringOuter);
            ringGrad.addColorStop(0, body.ringColor);
            ringGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.25)');
            ringGrad.addColorStop(1, body.ringColor);
            ctx.strokeStyle = ringGrad;
            ctx.lineWidth = body.ringOuter - body.ringInner;
            let midR = (body.ringInner + body.ringOuter) / 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, midR, midR * 0.35, 0, 0, Math.PI);
            ctx.stroke();
            ctx.restore();
        }

        // 4. Atmospheric Rayleigh Scattering Halo
        if (body.atmosphereColor) {
            ctx.strokeStyle = body.atmosphereColor;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(body.x, body.y, r + 1.5, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    ctx.restore();
}

let animFrameId = null;
let frameTimeoutId = null;

function scheduleNextFrame() {
    if (!gameActive) return;
    if (animFrameId) cancelAnimationFrame(animFrameId);
    if (frameTimeoutId) clearTimeout(frameTimeoutId);

    let frameProcessed = false;
    animFrameId = requestAnimationFrame((ts) => {
        if (!frameProcessed && gameActive) {
            frameProcessed = true;
            clearTimeout(frameTimeoutId);
            gameLoop(ts);
        }
    });

    frameTimeoutId = setTimeout(() => {
        if (!frameProcessed && gameActive) {
            frameProcessed = true;
            cancelAnimationFrame(animFrameId);
            gameLoop(performance.now());
        }
    }, 22);
}

function gameLoop(timestamp = 0) {
    if (!gameActive) return;

    if (!lastFrameTime) lastFrameTime = timestamp;
    let deltaTime = timestamp - lastFrameTime;
    lastFrameTime = timestamp;

    if (deltaTime > 66.6) deltaTime = 66.6;
    if (deltaTime <= 0) deltaTime = 16.66;
    let dt = deltaTime / (1000 / 60);

    let player = entities[0];

    if (gamePaused) {
        scheduleNextFrame();
        return;
    }

    // Update Infinite Procedural Cosmic Sectors around Camera
    if (typeof updateCosmicSectors === 'function') {
        updateCosmicSectors(camera.x + (canvas.width / gameScale) / 2, camera.y + (canvas.height / gameScale) / 2);
    }

    // UPDATE ENTITIES & SYSTEMS WITH DELTA TIME
    if (typeof celestialBodies !== 'undefined') {
        celestialBodies.forEach(body => {
            if (body.type === 'star' && body.subtype === 'pulsar') {
                body.beamAngle = ((body.beamAngle || 0) + 0.04 * dt) % (Math.PI * 2);
            }
        });
    }

    entities.forEach(e => e.update(dt));
    entities = entities.filter(e => e.hp > 0 || e.isPlayer);
    bullets.forEach(b => b.update(dt));
    bullets = bullets.filter(b => b.timer > 0);
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => p.life > 0);
    crates.forEach(c => c.update(dt));
    crates = crates.filter(c => !c.dead);

    // Update Asteroids
    if (typeof asteroids !== 'undefined') {
        asteroids.forEach(a => a.update(dt));
        asteroids = asteroids.filter(a => !a.dead);
    }

    // Continuous Combat & Ambient Spawning
    updateContinuousSpawning(dt, deltaTime);

    // Camera follow with velocity look-ahead
    let leadX = (player.vx || 0) * 14;
    let leadY = (player.vy || 0) * 14;
    let targetCamX = player.x + player.w/2 + leadX - (canvas.width/gameScale)/2;
    let targetCamY = player.y + player.h/2 + leadY - (canvas.height/gameScale)/2;
    camera.x += (targetCamX - camera.x) * Math.min(1, 0.1 * dt);
    camera.y += (targetCamY - camera.y) * Math.min(1, 0.1 * dt);

    // Screen Shake
    let sx = (Math.random()-0.5)*screenShake;
    let sy = (Math.random()-0.5)*screenShake;
    if(screenShake > 0) screenShake = Math.max(0, screenShake - 0.5 * dt);

    updateUI();

    // DRAW BACKGROUND
    ctx.fillStyle = '#030306'; // Deep Space
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. DEEP & MID MULTI-DEPTH PARALLAX STARFIELDS
    ctx.save();
    ctx.scale(gameScale, gameScale);
    let viewW = canvas.width / gameScale;
    let viewH = canvas.height / gameScale;
    let wrapW = Math.max(2500, viewW * 1.5);
    let wrapH = Math.max(2500, viewH * 1.5);

    // Layer 1: Slow deep cosmic dust (parallax 0.08)
    if (typeof parallaxStarsDeep !== 'undefined') {
        parallaxStarsDeep.forEach(s => {
            let px = (s.x - camera.x * 0.08) % wrapW;
            let py = (s.y - camera.y * 0.08) % wrapH;
            if (px < 0) px += wrapW;
            if (py < 0) py += wrapH;
            if (px < viewW && py < viewH) {
                ctx.globalAlpha = s.alpha;
                ctx.fillStyle = s.color;
                ctx.beginPath();
                ctx.arc(px, py, s.size, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }

    // Layer 2: Mid-field stars (lively parallax 0.28)
    if (typeof parallaxStarsMid !== 'undefined') {
        parallaxStarsMid.forEach(s => {
            let px = (s.x - camera.x * 0.28) % wrapW;
            let py = (s.y - camera.y * 0.28) % wrapH;
            if (px < 0) px += wrapW;
            if (py < 0) py += wrapH;
            if (px < viewW && py < viewH) {
                ctx.globalAlpha = s.alpha;
                ctx.fillStyle = s.color;
                ctx.beginPath();
                ctx.arc(px, py, s.size, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 2. WORLD SPACE (Layer 3: Stars, Planets, Asteroids, Debris, Entities, Wormholes & Black Holes)
    ctx.save();
    ctx.scale(gameScale, gameScale);
    ctx.translate(-camera.x + sx, -camera.y + sy);

    let viewL = camera.x - 120, viewR = camera.x + canvas.width/gameScale + 120;
    let viewT = camera.y - 120, viewB = camera.y + canvas.height/gameScale + 120;

    // Deep Cosmos Field Stars with Relativistic Gravitational Lensing
    stars.forEach(s => {
        if (s.x < viewL || s.x > viewR || s.y < viewT || s.y > viewB) return;

        let lensed = applyGravitationalLensing(s.x, s.y);
        if (!lensed.visible) return;

        ctx.save();
        ctx.globalAlpha = Math.min(1.0, (s.alpha || 0.8) * lensed.brightness);
        ctx.fillStyle = s.color || '#ffffff';

        if (lensed.stretch > 1.15) {
            ctx.translate(lensed.x, lensed.y);
            ctx.rotate(lensed.angle);
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.max(1.0, s.size * lensed.stretch * 1.3), Math.max(0.6, s.size * 0.75), 0, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.arc(lensed.x, lensed.y, s.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    });

    // Draw Celestial Bodies (Stars of 5 Lifecycles & Planets)
    if (typeof celestialBodies !== 'undefined') {
        celestialBodies.forEach(body => {
            let cullR = (body.radius || 40) * 3.8;
            if (body.x + cullR > viewL && body.x - cullR < viewR && body.y + cullR > viewT && body.y - cullR < viewB) {
                drawCelestialBody(body, ctx, dt);
            }
        });
    }

    // Draw Wormholes
    if (typeof wormholes !== 'undefined') {
        wormholes.forEach(wh => {
            if (wh.x + 250 > viewL && wh.x - 250 < viewR && wh.y + 250 > viewT && wh.y - 250 < viewB) {
                drawWormhole(wh, ctx, dt);
            }
        });
    }

    // Draw Black Holes (Rendered across wide gravitational reach so visible from afar)
    if (typeof blackHoles !== 'undefined') {
        blackHoles.forEach(bh => {
            let rReach = (bh.gravityRadius || 1150);
            if (bh.x + rReach > viewL && bh.x - rReach < viewR && bh.y + rReach > viewT && bh.y - rReach < viewB) {
                drawBlackHole(bh, ctx, dt);
            }
        });
    }

    // Draw Asteroids
    if (typeof asteroids !== 'undefined') {
        asteroids.forEach(a => {
            if (!a.dead && a.x + a.radius > viewL && a.x - a.radius < viewR && a.y + a.radius > viewT && a.y - a.radius < viewB) {
                a.draw(ctx);
            }
        });
    }

    // Update & Draw Ambient Micro-Debris (Pulled & swirled by Black Holes & Wormholes)
    if (typeof debris !== 'undefined') {
        debris.forEach(d => {
            d.x += (d.vx || 0) * dt;
            d.y += (d.vy || 0) * dt;

            // Black Hole suction & Kerr swirl on debris (Spaghettifying micro-debris)
            if (typeof blackHoles !== 'undefined') {
                for (let bh of blackHoles) {
                    let bdx = bh.x - d.x, bdy = bh.y - d.y;
                    let bDist = Math.hypot(bdx, bdy);
                    let gravR = bh.gravityRadius || 1150;
                    if (bDist < gravR && bDist > 1) {
                        let norm = Math.max(0.05, bDist / gravR);
                        let pull = ((1 - norm) * 0.95 + 0.2 / (norm * norm + 0.15)) * dt;
                        d.vx += (bdx / bDist) * pull;
                        d.vy += (bdy / bDist) * pull;
                        let spin = bh.spin || 1;
                        d.vx += -(bdy / bDist) * spin * (0.6 / (norm + 0.25)) * dt;
                        d.vy += (bdx / bDist) * spin * (0.6 / (norm + 0.25)) * dt;
                        // Spaghettify micro-debris: tidal elongation & thermal incandescence
                        d.spaghettiStretch = Math.min(4.5, 1.0 + (1 - norm) * 3.5);
                        d.spaghettiColor = norm < 0.25 ? '#ffffff' : (norm < 0.5 ? '#f59e0b' : '#38bdf8');
                    } else {
                        d.spaghettiStretch = 1.0;
                    }
                    if (bDist <= (bh.shadowRadius || 46)) {
                        if (Math.random() < 0.35 && bh.tdeRibbons) {
                            bh.tdeRibbons.push({
                                r: (bh.shadowRadius || 46) * 1.3 + Math.random() * 35,
                                angle: Math.atan2(d.y - bh.y, d.x - bh.x),
                                arcLength: Math.PI * 0.8,
                                speed: 0.018 * (bh.spin || 1),
                                width: 2.2,
                                life: 0.8,
                                decay: 0.012,
                                color: '#38bdf8'
                            });
                        }
                        d.x = bh.x + (Math.random() - 0.5) * 3200;
                        d.y = bh.y + (Math.random() - 0.5) * 3200;
                        d.vx = (Math.random() - 0.5) * 0.4;
                        d.vy = (Math.random() - 0.5) * 0.4;
                        d.spaghettiStretch = 1.0;
                    }
                }
            }

            // Wormhole suction & transit on debris
            if (typeof wormholes !== 'undefined') {
                for (let wh of wormholes) {
                    let wdx = wh.x - d.x, wdy = wh.y - d.y;
                    let wDist = Math.hypot(wdx, wdy);
                    let pullR = wh.pullRadius || 180;
                    if (wDist < pullR && wDist > 1) {
                        let pull = (1 - wDist / pullR) * 0.8 * dt;
                        d.vx += (wdx / wDist) * pull;
                        d.vy += (wdy / wDist) * pull;
                    }
                    if (wDist <= (wh.shadowRadius || 36)) {
                        let partner = wormholes.find(w => w.id === wh.targetId);
                        let destX = partner ? partner.x : (wh.targetX || wh.x);
                        let destY = partner ? partner.y : (wh.targetY || wh.y);
                        let outA = Math.random() * Math.PI * 2;
                        d.x = destX + Math.cos(outA) * 60;
                        d.y = destY + Math.sin(outA) * 60;
                        d.vx = Math.cos(outA) * 3.0;
                        d.vy = Math.sin(outA) * 3.0;
                    }
                }
            }

            // Draw if within view (clean natural cosmic dust points - no lines)
            if (d.x > viewL && d.x < viewR && d.y > viewT && d.y < viewB) {
                ctx.fillStyle = d.spaghettiColor || d.color || '#94a3b8';
                ctx.beginPath();
                ctx.arc(d.x, d.y, d.size || 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }

    // Draw Crates, Bullets, Particles
    crates.forEach(c => c.draw(ctx));
    bullets.forEach(b => b.draw(ctx));
    particles.forEach(p => p.draw(ctx));

    // Draw Entities (Ships & Drones)
    entities.forEach(e => {
        if(e.isPlayer || Math.hypot(e.x - player.x, e.y - player.y) < 1400) e.draw(ctx);
    });

    // Draw Floating Combat Texts
    updateAndDrawFloatingTexts(ctx, dt);

    // Atmospheric Space Vignette around Player
    if (player && player.hp > 0) {
        let grad = ctx.createRadialGradient(
            player.x + player.w/2, player.y + player.h/2, 160,
            player.x + player.w/2, player.y + player.h/2, 950
        );
        grad.addColorStop(0, 'rgba(3, 4, 8, 0)');
        grad.addColorStop(0.7, 'rgba(3, 4, 8, 0.25)');
        grad.addColorStop(1, 'rgba(3, 4, 8, 0.85)');
        ctx.fillStyle = grad;
        ctx.fillRect(camera.x, camera.y, canvas.width/gameScale, canvas.height/gameScale);
    }

    ctx.restore();

    // Render Tactical Cosmic Radar Minimap
    drawMinimap(dt);

    // Death Screen
    if(player.hp <= 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.88)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#ecf0f1';
        ctx.font = '32px "Iosevka Charon", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText("DON'T GIVE UP SPACEBOY...", canvas.width/2, canvas.height/2 - 20);

        ctx.font = '16px "Iosevka Charon", sans-serif';
        ctx.fillStyle = '#e74c3c';
        ctx.fillText("SYSTEM CONNECTION LOST", canvas.width/2, canvas.height/2 + 25);

        ctx.font = '18px "Iosevka Charon", sans-serif';
        ctx.fillStyle = '#f1c40f';
        ctx.fillText(`FINAL BOUNTY: W$${score}  |  BEST: W$${highScore}`, canvas.width/2, canvas.height/2 + 65);

        document.getElementById('restart-btn').style.display = 'block';
        return;
    }

    scheduleNextFrame();
}

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    updateScale();
});

function startGame(difficulty) {
    document.getElementById('loader-screen').style.display = 'none';
    if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
    }
    window.focus();
    sounds.init();

    currentDifficulty = difficulty;
    if (difficulty === 'easy') {
        maxEnemies = 5;
        spawnIntervalMs = 4500;
        initialEnemies = 3;
    } else if (difficulty === 'medium') {
        maxEnemies = 8;
        spawnIntervalMs = 3200;
        initialEnemies = 5;
    } else if (difficulty === 'hard') {
        maxEnemies = 14;
        spawnIntervalMs = 2000;
        initialEnemies = 8;
    }

    initMapAssets();
    if (typeof updateCosmicSectors === 'function') {
        updateCosmicSectors(0, 0);
    }

    let pSpawn = getSpawn();
    entities = [new Mercenary(pSpawn.x, pSpawn.y, true)]; // Player

    let startPlayer = entities[0];
    camera.x = startPlayer.x + startPlayer.w/2 - canvas.width/2;
    camera.y = startPlayer.y + startPlayer.h/2 - canvas.height/2;

    // Reset game state
    score = 0;
    bullets = [];
    particles = [];
    crates = [];
    floatingTexts = [];
    lastFrameTime = 0;
    gameActive = true;
    gamePaused = false;

    initContinuousSpawning();
    updateUI();
    scheduleNextFrame();
}

document.querySelectorAll('.start-diff-btn').forEach(btn => {
    btn.addEventListener('click', (e) => startGame(e.target.getAttribute('data-diff')));
});

document.getElementById('restart-btn').addEventListener('click', () => location.reload());