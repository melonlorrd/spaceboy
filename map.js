/**
 * INFINITE PROCEDURAL COSMOS & CELESTIAL GENERATOR
 * Unconfined, ever-expanding universe with stars of different lifecycles,
 * ringed gas giants, terrestrial planets, asteroid belts, escapable wormholes,
 * and spinning Kerr black holes with frame dragging and spaghettification.
 */

function sectorHash(sx, sy, seed = 0) {
    let h = (sx * 73856093 ^ sy * 19349663 ^ seed * 83492791) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function initMapAssets() {
    stars = [];
    debris = [];
    parallaxStarsDeep = [];
    parallaxStarsMid = [];
    celestialBodies = [];
    blackHoles = [];
    wormholes = [];
    asteroids = [];
    if (typeof destroyedAsteroids !== 'undefined') destroyedAsteroids.clear();
    if (typeof loadedSectors !== 'undefined') loadedSectors.clear();

    // Parallax Deep Stars (Slow Parallax 0.08)
    for (let i = 0; i < 220; i++) {
        parallaxStarsDeep.push({
            x: Math.random() * 2500,
            y: Math.random() * 2500,
            size: Math.random() * 1.4 + 0.4,
            alpha: Math.random() * 0.4 + 0.25,
            color: Math.random() > 0.4 ? '#ffffff' : (Math.random() > 0.5 ? '#b8d8ff' : '#ffe8c2')
        });
    }

    // Parallax Mid Stars (Parallax 0.28)
    for (let i = 0; i < 160; i++) {
        parallaxStarsMid.push({
            x: Math.random() * 2500,
            y: Math.random() * 2500,
            size: Math.random() * 2.2 + 0.7,
            alpha: Math.random() * 0.5 + 0.4,
            color: Math.random() > 0.35 ? '#ffffff' : (Math.random() > 0.5 ? '#d0e6ff' : '#fff0d0')
        });
    }

    // Ambient micro-debris
    for (let i = 0; i < 140; i++) {
        debris.push({
            x: (Math.random() - 0.5) * 5000,
            y: (Math.random() - 0.5) * 5000,
            vx: (Math.random() - 0.5) * 0.35,
            vy: (Math.random() - 0.5) * 0.35,
            size: Math.random() * 2.2 + 0.8,
            color: Math.random() > 0.5 ? '#94a3b8' : '#64748b'
        });
    }
}

function createBridgeMouth(id, targetId, x, y, name, targetX = null, targetY = null) {
    let celestialStars = [];
    for (let i = 0; i < 35; i++) {
        let angle = Math.random() * Math.PI * 2;
        let radiusRatio = Math.sqrt(Math.random());
        celestialStars.push({
            angle,
            radiusRatio,
            size: Math.random() * 1.6 + 0.6,
            brightness: Math.random() * 0.6 + 0.4,
            speed: (Math.random() - 0.5) * 0.005,
            color: Math.random() > 0.4 ? '#ffffff' : (Math.random() > 0.5 ? '#cfe8ff' : '#ffe8b8')
        });
    }

    return {
        id,
        targetId,
        name,
        x,
        y,
        targetX: targetX !== null ? targetX : x,
        targetY: targetY !== null ? targetY : y,
        throatRadius: 36,
        shadowRadius: 36,
        lensRadius: 220,
        pullRadius: 140, // Gentle, escapable pull!
        primaryColor: '#ffffff',
        secondaryColor: '#d6ecff',
        rotation: 0,
        pulse: 0,
        celestialStars
    };
}

function generateSector(sx, sy) {
    let key = `${sx},${sy}`;
    if (loadedSectors.has(key)) return;

    let secObjects = {
        key,
        sx,
        sy,
        stars: [],
        celestialBodies: [],
        blackHoles: [],
        wormholes: [],
        asteroids: []
    };

    let wx = sx * SECTOR_SIZE;
    let wy = sy * SECTOR_SIZE;
    let scx = wx + SECTOR_SIZE / 2;
    let scy = wy + SECTOR_SIZE / 2;

    // 1. World-space field stars in this sector (for gravitational deflection & atmosphere)
    let starCount = 35 + Math.floor(sectorHash(sx, sy, 1) * 30);
    for (let i = 0; i < starCount; i++) {
        let stX = wx + sectorHash(sx, sy, 100 + i) * SECTOR_SIZE;
        let stY = wy + sectorHash(sx, sy, 200 + i) * SECTOR_SIZE;
        let sType = sectorHash(sx, sy, 300 + i);
        let sCol = sType > 0.4 ? '#ffffff' : (sType > 0.65 ? '#d8ecff' : (sType > 0.85 ? '#ffd8a8' : '#e0c3fc'));
        let sObj = {
            x: stX,
            y: stY,
            size: sectorHash(sx, sy, 400 + i) * 1.8 + 0.6,
            alpha: sectorHash(sx, sy, 500 + i) * 0.5 + 0.4,
            color: sCol
        };
        secObjects.stars.push(sObj);
        stars.push(sObj);
    }

    // 2. Cosmic Archetype Determination
    let archetype = sectorHash(sx, sy, 2);

    // SECTOR (0, 0): Starting System (Sol-like, Earth-like planet, Ringed Gas Giant, Asteroid Belt, Wormhole Alpha)
    if (sx === 0 && sy === 0) {
        // Star: Yellow Main Sequence (Sol)
        let star = {
            type: 'star',
            subtype: 'yellow_main_sequence',
            name: 'SOL PRIME',
            x: scx - 220,
            y: scy - 180,
            radius: 46,
            gravityRadius: 420,
            gravityStrength: 1.0,
            heatRadius: 190,
            heatDmgMult: 1.0,
            color: '#f59e0b',
            coreColor: '#ffffff',
            coronaColor: 'rgba(251, 191, 36, 0.45)',
            pulse: 0
        };
        secObjects.celestialBodies.push(star);
        celestialBodies.push(star);

        // Planet 1: Terrestrial (Earth-like)
        let earth = {
            type: 'planet',
            subtype: 'terrestrial',
            name: 'TERRA NOVA',
            x: scx + 360,
            y: scy - 120,
            radius: 34,
            gravityRadius: 240,
            gravityStrength: 0.45,
            color: '#0284c7',
            landColor: '#16a34a',
            cloudColor: 'rgba(255, 255, 255, 0.55)',
            atmosphereColor: 'rgba(56, 189, 248, 0.35)',
            rotation: 0
        };
        secObjects.celestialBodies.push(earth);
        celestialBodies.push(earth);

        // Planet 2: Ringed Gas Giant
        let gasGiant = {
            type: 'planet',
            subtype: 'gas_giant',
            name: 'KRONOS IX',
            x: scx + 750,
            y: scy + 400,
            radius: 52,
            gravityRadius: 360,
            gravityStrength: 0.65,
            color: '#d97706',
            bandColor: '#b45309',
            ringInner: 68,
            ringOuter: 105,
            ringColor: 'rgba(217, 119, 6, 0.45)',
            atmosphereColor: 'rgba(245, 158, 11, 0.25)',
            tilt: -0.38,
            rotation: 0
        };
        secObjects.celestialBodies.push(gasGiant);
        celestialBodies.push(gasGiant);

        // Starting Asteroid Belt
        for (let i = 0; i < 14; i++) {
            let aAng = (i / 14) * Math.PI * 2 + Math.random() * 0.2;
            let aDist = 520 + Math.random() * 220;
            let ax = (scx - 220) + Math.cos(aAng) * aDist;
            let ay = (scy - 180) + Math.sin(aAng) * aDist;
            let aId = `ast_0_0_${i}`;
            if (!destroyedAsteroids.has(aId)) {
                let ast = new Asteroid(ax, ay, 20 + Math.random() * 24, null, null, aId);
                secObjects.asteroids.push(ast);
                asteroids.push(ast);
            }
        }

        // Wormhole Alpha (connected to Omega in Sector (1, -1))
        let whAlpha = createBridgeMouth('alpha', 'omega', scx - 650, scy + 450, 'EINSTEIN-ROSEN ALPHA', 3800, -1400);
        secObjects.wormholes.push(whAlpha);
        wormholes.push(whAlpha);
    }
    // SECTOR (1, 1): Rotating Kerr Black Hole with Spaghettification!
    else if (sx === 1 && sy === 1) {
        let bh = {
            type: 'black_hole',
            name: 'GARGANTUA SINGULARITY',
            x: scx,
            y: scy,
            shadowRadius: 46,      // Event Horizon
            ergosphereRadius: 110, // Ergosphere boundary
            tidalRadius: 280,      // Spaghettification Zone
            gravityRadius: 1150,   // Vast Gravitational Reach - visible and pulling from afar
            accretionRadius: 360,  // Accretion disk radius
            spin: 1,               // Angular momentum direction
            rotation: 0,
            pulse: 0
        };
        secObjects.blackHoles.push(bh);
        blackHoles.push(bh);

        // Asteroids orbiting the black hole accretion zone
        for (let i = 0; i < 12; i++) {
            let aAng = (i / 12) * Math.PI * 2;
            let aDist = 260 + Math.random() * 180;
            let ax = scx + Math.cos(aAng) * aDist;
            let ay = scy + Math.sin(aAng) * aDist;
            let spd = 1.8;
            let vx = -Math.sin(aAng) * spd;
            let vy = Math.cos(aAng) * spd;
            let aId = `ast_bh_${sx}_${sy}_${i}`;
            if (!destroyedAsteroids.has(aId)) {
                let ast = new Asteroid(ax, ay, 18 + Math.random() * 22, vx, vy, aId);
                secObjects.asteroids.push(ast);
                asteroids.push(ast);
            }
        }
    }
    // SECTOR (1, -1): Wormhole Omega Destination
    else if (sx === 1 && sy === -1) {
        let whOmega = createBridgeMouth('omega', 'alpha', scx + 200, scy - 200, 'EINSTEIN-ROSEN OMEGA', 550, 1650);
        secObjects.wormholes.push(whOmega);
        wormholes.push(whOmega);

        // Surrounding Blue Supergiant Star
        let star = {
            type: 'star',
            subtype: 'blue_supergiant',
            name: 'RIGEL CYGNI',
            x: scx - 400,
            y: scy + 300,
            radius: 56,
            gravityRadius: 520,
            gravityStrength: 1.35,
            heatRadius: 250,
            heatDmgMult: 1.5,
            color: '#38bdf8',
            coreColor: '#ffffff',
            coronaColor: 'rgba(56, 189, 248, 0.5)',
            pulse: 0
        };
        secObjects.celestialBodies.push(star);
        celestialBodies.push(star);
    }
    // GENERAL PROCEDURAL SECTORS:
    else {
        // 1. Black Hole Generation (Chance: ~12.5% of sectors)
        if (archetype < 0.125) {
            let bh = {
                type: 'black_hole',
                name: `KERR SINGULARITY ${Math.abs(sx * 31 + sy)}`,
                x: scx + (sectorHash(sx, sy, 5) - 0.5) * 800,
                y: scy + (sectorHash(sx, sy, 6) - 0.5) * 800,
                shadowRadius: 42 + sectorHash(sx, sy, 7) * 10,
                ergosphereRadius: 100,
                tidalRadius: 260,
                gravityRadius: 1100,
                accretionRadius: 340,
                spin: sectorHash(sx, sy, 8) > 0.5 ? 1 : -1,
                rotation: 0,
                pulse: 0
            };
            secObjects.blackHoles.push(bh);
            blackHoles.push(bh);
        }
        // 2. Star Systems with Different Lifecycles & Planets (Chance: ~50% of sectors)
        else if (archetype < 0.65) {
            let starTypeRoll = sectorHash(sx, sy, 10);
            let subtype, radius, color, coronaColor, name, heatRadius, heatDmgMult, gravityRadius, gravityStrength;

            if (starTypeRoll < 0.20) {
                // Blue Supergiant (Hottest, young massive star)
                subtype = 'blue_supergiant';
                name = `CYGNUS-O ${Math.abs(sx + sy * 7)}`;
                radius = 54;
                color = '#38bdf8';
                coronaColor = 'rgba(56, 189, 248, 0.45)';
                heatRadius = 250;
                heatDmgMult = 1.5;
                gravityRadius = 520;
                gravityStrength = 1.35;
            } else if (starTypeRoll < 0.48) {
                // Yellow Main Sequence (Sol-like)
                subtype = 'yellow_main_sequence';
                name = `HELIOS-${Math.abs(sx * 13 + sy)}`;
                radius = 42;
                color = '#f59e0b';
                coronaColor = 'rgba(251, 191, 36, 0.4)';
                heatRadius = 190;
                heatDmgMult = 1.0;
                gravityRadius = 420;
                gravityStrength = 1.0;
            } else if (starTypeRoll < 0.72) {
                // Red Supergiant (Colossal dying star)
                subtype = 'red_supergiant';
                name = `BETELGEUSE-${Math.abs(sx * 3 + sy * 5)}`;
                radius = 70;
                color = '#dc2626';
                coronaColor = 'rgba(239, 68, 68, 0.4)';
                heatRadius = 280;
                heatDmgMult = 0.9;
                gravityRadius = 600;
                gravityStrength = 1.2;
            } else if (starTypeRoll < 0.88) {
                // White Dwarf (Ultra-dense stellar remnant)
                subtype = 'white_dwarf';
                name = `SIRIUS-B ${Math.abs(sx * 11 + sy)}`;
                radius = 16;
                color = '#ffffff';
                coronaColor = 'rgba(192, 132, 252, 0.35)';
                heatRadius = 130;
                heatDmgMult = 1.25;
                gravityRadius = 380;
                gravityStrength = 1.3;
            } else {
                // Pulsar / Neutron Star (Spinning lighthouse beams!)
                subtype = 'pulsar';
                name = `PULSAR PSR-${Math.abs(sx * 17 + sy)}`;
                radius = 12;
                color = '#00f0ff';
                coronaColor = 'rgba(6, 182, 212, 0.6)';
                heatRadius = 150;
                heatDmgMult = 1.4;
                gravityRadius = 450;
                gravityStrength = 1.45;
            }

            let starX = scx + (sectorHash(sx, sy, 11) - 0.5) * 700;
            let starY = scy + (sectorHash(sx, sy, 12) - 0.5) * 700;
            let star = {
                type: 'star',
                subtype,
                name,
                x: starX,
                y: starY,
                radius,
                gravityRadius,
                gravityStrength,
                heatRadius,
                heatDmgMult,
                color,
                coreColor: '#ffffff',
                coronaColor,
                pulse: 0,
                beamAngle: sectorHash(sx, sy, 13) * Math.PI * 2 // For pulsar sweeping beam
            };
            secObjects.celestialBodies.push(star);
            celestialBodies.push(star);

            // Orbiting Planet
            let planetRoll = sectorHash(sx, sy, 14);
            let pType = planetRoll < 0.35 ? 'gas_giant' : (planetRoll < 0.6 ? 'terrestrial' : (planetRoll < 0.8 ? 'ice' : 'lava'));
            let pDist = 360 + sectorHash(sx, sy, 15) * 350;
            let pAngle = sectorHash(sx, sy, 16) * Math.PI * 2;
            let pX = starX + Math.cos(pAngle) * pDist;
            let pY = starY + Math.sin(pAngle) * pDist;

            let planetRadius = pType === 'gas_giant' ? 48 : (pType === 'lava' ? 28 : 34);
            let pGravRadius = pType === 'gas_giant' ? 360 : (pType === 'terrestrial' ? 240 : (pType === 'ice' ? 220 : 220));
            let pGravStrength = pType === 'gas_giant' ? 0.65 : (pType === 'terrestrial' ? 0.45 : (pType === 'ice' ? 0.40 : 0.45));

            let planet = {
                type: 'planet',
                subtype: pType,
                name: `${name} ${pType.toUpperCase()}`,
                x: pX,
                y: pY,
                radius: planetRadius,
                gravityRadius: pGravRadius,
                gravityStrength: pGravStrength,
                heatRadius: pType === 'lava' ? 55 : 0,
                heatDmgMult: pType === 'lava' ? 0.5 : 0,
                color: pType === 'gas_giant' ? '#d97706' : (pType === 'terrestrial' ? '#0284c7' : (pType === 'ice' ? '#38bdf8' : '#ea580c')),
                bandColor: pType === 'gas_giant' ? '#b45309' : (pType === 'lava' ? '#f59e0b' : null),
                landColor: pType === 'terrestrial' ? '#16a34a' : null,
                cloudColor: pType === 'terrestrial' ? 'rgba(255, 255, 255, 0.5)' : null,
                atmosphereColor: pType === 'gas_giant' ? 'rgba(245, 158, 11, 0.25)' : (pType === 'terrestrial' ? 'rgba(56, 189, 248, 0.35)' : (pType === 'ice' ? 'rgba(186, 230, 253, 0.3)' : 'rgba(239, 68, 68, 0.25)')),
                ringInner: pType === 'gas_giant' ? 62 : 0,
                ringOuter: pType === 'gas_giant' ? 95 : 0,
                ringColor: pType === 'gas_giant' ? 'rgba(217, 119, 6, 0.4)' : null,
                tilt: -0.3,
                rotation: 0
            };
            secObjects.celestialBodies.push(planet);
            celestialBodies.push(planet);
        }

        // 3. Asteroid Fields (in all sectors to provide exploration, resources, cover)
        let numAsteroids = 8 + Math.floor(sectorHash(sx, sy, 20) * 12);
        for (let i = 0; i < numAsteroids; i++) {
            let ax = wx + sectorHash(sx, sy, 30 + i) * SECTOR_SIZE;
            let ay = wy + sectorHash(sx, sy, 40 + i) * SECTOR_SIZE;
            let aId = `ast_${sx}_${sy}_${i}`;
            if (!destroyedAsteroids.has(aId)) {
                let ast = new Asteroid(ax, ay, 18 + sectorHash(sx, sy, 50 + i) * 26, null, null, aId);
                secObjects.asteroids.push(ast);
                asteroids.push(ast);
            }
        }
    }

    loadedSectors.set(key, secObjects);
}

function updateCosmicSectors(camX, camY) {
    let curSx = Math.floor(camX / SECTOR_SIZE);
    let curSy = Math.floor(camY / SECTOR_SIZE);

    // Keep 3x3 sectors active around camera
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            generateSector(curSx + dx, curSy + dy);
        }
    }

    // Clean up distant sectors (> 2 sectors away) to ensure ultra-smooth performance
    for (let [key, sec] of loadedSectors.entries()) {
        if (Math.abs(sec.sx - curSx) > 2 || Math.abs(sec.sy - curSy) > 2) {
            stars = stars.filter(s => !sec.stars.includes(s));
            celestialBodies = celestialBodies.filter(c => !sec.celestialBodies.includes(c));
            blackHoles = blackHoles.filter(b => !sec.blackHoles.includes(b));
            wormholes = wormholes.filter(w => !sec.wormholes.includes(w));
            asteroids = asteroids.filter(a => !sec.asteroids.includes(a));
            loadedSectors.delete(key);
        }
    }
}

function generateMap() {
    // Legacy stub for initialization compatibility
    initCosmos();
}

function initCosmos() {
    updateCosmicSectors(0, 0);
}

function getSpawn(w = 38, h = 38) {
    let spawnX = SECTOR_SIZE / 2;
    let spawnY = SECTOR_SIZE / 2 + 150;
    return { x: spawnX, y: spawnY };
}

function checkCollision(x, y, w, h) {
    let cx = x + w / 2;
    let cy = y + h / 2;
    let r = Math.max(w, h) / 2;

    // Check collision with Asteroids
    if (typeof asteroids !== 'undefined') {
        for (let ast of asteroids) {
            if (!ast.dead) {
                let dist = Math.hypot(cx - ast.x, cy - ast.y);
                if (dist < r + ast.radius - 2) {
                    return true;
                }
            }
        }
    }

    // Check collision with Planets & Star cores
    if (typeof celestialBodies !== 'undefined') {
        for (let body of celestialBodies) {
            let dist = Math.hypot(cx - body.x, cy - body.y);
            if (dist < r + body.radius * 0.85) {
                return true;
            }
        }
    }

    return false;
}

function findPath(startX, startY, endX, endY) {
    // Open cosmos direct-path vector
    return [{ x: endX, y: endY }];
}