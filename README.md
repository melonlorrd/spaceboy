# Spaceboy: Game Architecture & Mechanics

This document outlines the inner workings of **Spaceboy**, a 2D top-down zero-gravity shooter. It covers the core systems, algorithms, and architectural decisions used to build the game.

## 1. Game Loop & Frame-Rate Independence (`game.js`)
The game operates on a continuous `requestAnimationFrame` loop with **Delta Time (`dt`)** scaling.

### Delta Time Normalization
To ensure consistent physics, timers, bullet velocities, and cooldowns across all screen refresh rates (60Hz, 120Hz, 144Hz, 240Hz), update cycles calculate frame elapsed time clamped to prevent spiral-of-death drops:
```javascript
let dt = deltaTime / (1000 / 60);
this.vx *= Math.pow(FRICTION, dt);
this.x += this.vx * dt;
```

### Smooth Camera System
The camera uses **Linear Interpolation (Lerp)** scaled by delta time to smoothly pan towards the player's position:
```javascript
camera.x += ((player.x + player.w/2 - (canvas.width/gameScale)/2) - camera.x) * Math.min(1, 0.1 * dt);
```

### Frustum Culling & Atmospheric Lighting
To maintain high framerates despite the large 80x60 tile map, the rendering engine checks if a tile is within the camera's current viewport before drawing it. A radial gradient vignette centered on the player creates deep-space atmospheric lighting.

---

## 2. Infinite Procedural Cosmos & Celestial Evolution (`map.js`)
Spaceboy features an unconfined, ever-expanding infinite universe $(X, Y) \in (-\infty, +\infty)$ generated via deterministic seeded hash sectors ($2400 \times 2400\text{ px}$):

1. **Stellar Lifecycles & Gravitational Dynamics**:
   - **Gravitational Wells**: Stars and planets exert mass-proportional Newtonian gravitational pull, curving flight paths, enabling slingshot orbital trajectories, and dragging debris.
   - **Thermal & Radiation Hazards**:
     - Entering a star's corona inflicts progressive thermal ablation damage to hull and shields.
     - Pulsars sweep twin relativistic radiation beams across space that deliver high-energy EMP radiation bursts when intercepted.
     - Direct impact with a star core results in complete stellar vaporization.
     - Black holes impart frame-dragging Kerr swirl, quadratic tidal shear damage, and event horizon singularity collapse.
   - **Lifecycles**: Blue Supergiants, Yellow Main Sequence (Sol), Red Supergiants, White Dwarfs, and Pulsars.
2. **Planetary Systems**:
   - **Gas Giants**: Massive atmospheric worlds with storm bands, tilted 3D concentric dust/ice rings, and deep gravitational wells.
   - **Terrestrial Worlds**: Earth-like worlds with blue oceans, landmasses, cloud cover, and orbital gravity.
   - **Lava & Ice Worlds**: Volcanic molten fissures (with atmospheric re-entry heat hazards) and crystalline azure glaciers.
3. **Drifting Asteroid Belts**:
   - Procedural irregular polygons with craters that experience gravitational pull from nearby stars, planets, and black holes. Fully destructible: shattering into smaller child fragments when blasted, dropping mineral credits (`W$`) or supply crates.

---

## 3. Artificial Intelligence & Dynamic Space Combat (`entities.js`)
Enemy Mercenaries roam deep space with state-machine logic, class specializations (Grunts, Assaults, Snipers), and dynamic evasion:
- Classes dynamically avoid gravitational hazard zones and evade incoming projectile vectors.
- Mercenary patrols ambiently deploy across sectors based on player position and bounty escalation.

---

## 4. Continuous Ambient Combat & Cosmic Telemetry (`game.js`, `entities.js`)
- **Seamless Continuous Play**: No wave transitions or intermission freezes. Infinite deep-space roaming.
- **Speed Telemetry in Light-Hours (`LH`)**: Speed HUD calibrated in Light-Hours (`LH`), dynamically measuring interstellar flight velocities.
- **Tactical Deep-Space Radar**: $360^\circ$ circular scanner centered on the ship with concentric range rings, rotating sweep line, and distinct blips for black holes (vortex), stars (colored by lifecycle), planets, asteroids, wormholes, and hostile mercenaries.

---

## 5. Web Audio API Procedural Synthesizer (`sound.js`)
Zero-dependency procedural sound system generating retro sci-fi audio effects:
- **Weapon SFX**: Snappy square/triangle wave bullet shots, pitch-swept lasers, and low-frequency torpedo launches.
- **Explosions & Impacts**: Filtered white/brown noise buffer synthesis with exponential frequency decay.
- **Tactile Feedback**: Shield deflection chimes, pickup fanfares, and wormhole transit audio.

---

## 6. Input, Kinematics & Toroidal Plasma Ring Propulsion (`input.js`, `entities.js`)
- **Newtonian Kinematics & True 2D Recoil**:
  - Weapons apply rigorous 2D vector recoil impulse ($\vec{v}_{\text{recoil}} = -F_{\text{recoil}} \cdot [\cos\theta, \sin\theta]$) across both axes. Firing North-East pushes the ship strictly South-West.
- **Toroidal Fusion Accelerator Plasma Ring**:
  - Eliminates mechanical nozzle bells in favor of a magnetic confinement plasma torus mounted on aft pylons ($x = 24\text{ px}$).
  - Cohesive color palettes: pure white fusion core (`#ffffff`) with electric cyan aura (`#38bdf8`) for cruising, and solar amber aura (`#f59e0b`) for boost overdrive.
  - Relativistic exhaust wake with concentric magnetic pinch rings (Mach ripples) and collimated streak particles (`FusionParticle`).
- **Cross-Platform Controls**:
  - **Desktop**: Layout-agnostic WASD/Arrows thruster vectoring, mouse targeting, and hotkeys.
  - **Mobile Twin-Stick**: Dual analog touchsticks with dynamic clean floating modes.
- **Responsive Layout**: Zero-collision grid architecture across all device aspect ratios.

---

## 7. Wormholes vs. Kerr Rotating Black Holes (`game.js`, `map.js`, `entities.js`)

### Traversable Wormholes (Einstein-Rosen Bridges)
- Connects far-flung cosmic sectors with instantaneous space folding.
- **Escapable Gravity Well**: Pull radius capped at $140\text{ px}$ with gentle acceleration ($0.45\text{ px/f}$), easily overpowered by thrusters ($1.2\text{ px/f}$).
- **Exterior Ejection**: Emerging entities are safely ejected $38\text{ px}$ outside the throat with outward velocity ($5.5\text{ px/f}$) and grant a 1-second immunity window to prevent portal trapping.

### Supermassive Kerr Rotating Black Holes
- **Frame Dragging (Ergosphere Swirl)**: Rotating spacetime imparts tangential swirl velocity $(\vec{v}_{\text{tangential}} = \vec{v}_{\text{swirl}} \cdot \text{spin})$ dragging matter into an accretion vortex.
- **Tidal Spaghettification**: Inside the tidal radius ($r < 200\text{ px}$), differential gravity stretches entities radially ($1.2\times - 3.8\times$) and compresses them tangentially.
- **Tidal Strain**: Quadratic tidal shear damage inflicts escalating hull damage as ships approach the horizon.
- **Singularity Infall**: Crossing the event horizon ($r \le 42\text{ px}$) causes complete singularity collapse.
- **Doppler-Beamed Accretion Disk**: Approaching matter streams are blueshifted (bright cyan-white), while receding streams are redshifted (amber-crimson).

