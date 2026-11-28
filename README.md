# Spaceboy

A 2D top-down zero-gravity shooter in an endless, procedurally generated universe. It runs in the browser with no runtime dependencies.

## Playing

| Input                           | Action                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| W A S D, or arrow keys          | Thrust (arrow keys also aim)                                                                |
| Mouse, or Space / Enter / J / K | Aim and fire                                                                                |
| Shift                           | Afterburner (uses power)                                                                    |
| Q / X, 1 / 2, or scroll         | Swap weapons                                                                                |
| F / E / B                       | Drop a bomb (it explodes after 3 seconds and hurts everything within 120 px, including you) |
| P / Esc                         | Pause                                                                                       |
| M                               | Mute                                                                                        |
| Touch                           | Left half moves, right half aims and fires; SWP and BMB buttons                             |

On the start screen any key starts the game: 1 is easy, 3 is hard, anything else medium. The high score is kept in `localStorage`.

## Development

Tools are pinned in a Nix flake. Inside `nix develop`:

| Helper  | What it does                                                            |
| ------- | ----------------------------------------------------------------------- |
| `dev`   | Serves the game at http://localhost:8085 with caching off (`server.py`) |
| `check` | Biome lint and format check, `tsc -p .`, and all tests                  |
| `fmt`   | Biome format and safe fixes                                             |
| `build` | Copies the deployable files into `dist/`                                |

Each helper runs `npm ci` the first time, then the matching `npm run` script. ES modules need a server, so opening `index.html` from disk does not work.

Coding rules for people and agents are in `AGENTS.md`.

## Architecture

```mermaid
flowchart LR
    main["main.js and input.js (entry)"] --> platform["platform/ (browser APIs)"]
    main --> ui["ui/ (canvas and DOM)"]
    main --> core["core/ (game rules)"]
    ui --> core
```

- `core/` is pure: no DOM, clock, storage or `Math.random()`. The game state carries an injected `rng`, and `stepGame(game, controls, dt)` advances it by `dt` 60 Hz frames. Sounds are queued on `game.sounds` for the entry point to play.
- `ui/` draws the state handed to it and writes HUD text that `core/hud.js` has already worked out.
- `platform/` wraps storage, Web Audio, frame scheduling and device detection.
- `main.js` owns the loop: read input, step, play sounds, save the high score, render. `input.js` maps browser events onto the input state.
- `src/architecture.test.js` enforces these rules, and `src/ui/smoke.test.js` renders every screen in happy-dom.

| Core module                                                     | Responsibility                                                                                      |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `game.js`                                                       | Game creation, the frame step, accretion disks and other scenery, debris                            |
| `sectors.js`                                                    | Deterministic 2400 px sectors, loaded 3x3 around the camera and dropped beyond two; planet orbits   |
| `gravity.js`                                                    | The units, Newtonian and black hole gravity, frame dragging, tides, light bending, the integrator   |
| `motion.js`                                                     | Moving anything in free fall: through a wormhole throat or under gravity                            |
| `wormholes.js`                                                  | Ellis wormhole geodesics, mouth pairing, throat tides                                               |
| `blackbody.js`                                                  | Blackbody colour from temperature, accretion disk temperature                                       |
| `lensing.js`                                                    | Thin-lens images of background stars                                                                |
| `navigation.js`                                                 | Location and spectral class, orbit elements, thrust-to-weight, hull temperature, clocks, coast path |
| `sky.js`                                                        | The distant galaxy band, nebulae and far galaxies, the same in every game                           |
| `hazards.js`                                                    | Tides, event horizons, stellar heat, pulsar beams, lava worlds, wormhole transit                    |
| `ship.js`, `ai.js`, `weapons.js`                                | Ships and their flight computer, enemy behaviour, guns, the laser, bombs                            |
| `projectiles.js`, `asteroids.js`, `crates.js`                   | Bullets, destructible asteroids, supply crates                                                      |
| `spawning.js`, `camera.js`, `controls.js`, `hud.js`, `radar.js` | Enemy arrivals, view, input mapping, HUD text, radar blips                                          |

## Mechanics

### Time

Every update is scaled by `dt`, so the game plays the same at 60, 120 or 144 Hz. A long stall counts as at most four frames. `game.time` counts frames since the start and drives planet orbits.

### Flying

There is no drag. The ship's flight computer fires the engines to reach cruise speed in the direction you steer, or to stop when you let go, and it cancels local gravity while doing so. It can only push as hard as the engines allow (0.6 px/frame², 1 with the afterburner), so close to a heavy star or a black hole the pull wins and you fall. Exhaust shows where the engines are pushing, including while the computer holds you still.

The afterburner (Shift) raises cruise speed and thrust and spends power (PWR) for every bit of velocity change it delivers, 2.5 per px/frame: speeding up, turning, braking and fighting gravity all cost, while coasting in a straight line is free, as in real space. Power only recharges while Shift is released, and once the tank runs dry the afterburner stays off until power is back to 25%. The laser needs a full tank, so boosting and lasering compete for the same power.

Every shot pushes the ship backwards, and shots and bombs leave with the ship's own velocity added to their muzzle speed.

### Universe

- Sector (0, 0) is the home system: a Sun-like star, an earth-like planet and a ringed gas giant on Kepler orbits, an asteroid belt between them and wormhole Alpha.
- Sector (1, 1) holds Gargantua, a 25 solar mass black hole with asteroids on circular orbits. Sector (1, -1) holds wormhole Omega, Alpha's exit, and the blue supergiant Rigel Cygni.
- Other sectors roll for a black hole of 6 to 20 solar masses (12.5%) or a star system (52.5%) with one planet. Stars are red dwarfs (40%), Sun-like (30%), white dwarfs (12%), red supergiants (8%), blue supergiants (5%) or pulsars (5%). Red dwarfs really are the most common stars; the giants and remnants are far rarer in reality and are over-represented so a run meets them.
- Every sector has an asteroid field. Near a star or black hole the asteroids start on circular orbits around it.
- A sector is the same every time it is generated, and asteroids you destroy stay destroyed.

### Hazards

| Hazard      | Effect                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Gravity     | Pulls everything the same way: ships, enemies, asteroids, crates, bullets, bombs and dust                                       |
| Star        | Flying into one vaporises you. Its light heats the hull out to its heat reach, harder the closer you get; a faint haze shows it |
| Tides       | The difference in pull across the hull. Past the hull's tolerance it does damage; neutron stars and black holes shred ships     |
| Black hole  | Wide pull, frame dragging in the spin direction, no stable orbit inside 3 rs, and crossing the horizon at rs is fatal           |
| Pulsar      | Two sweeping beams that damage anything they cross, weaker with distance                                                        |
| Lava planet | Its hot atmosphere burns ships that skim it                                                                                     |
| Wormhole    | No pull at all. Aim within the throat radius to pass through; the throat's tides hurt more the faster you go                    |

Solid planets and asteroids bounce you off. A deflector shield, picked up from a crate, cuts hazard damage and bounces bullets other than torpedoes back.

### Combat

| Weapon  | Behaviour                                                                                                 |
| ------- | --------------------------------------------------------------------------------------------------------- |
| Pistol  | Steady single shots                                                                                       |
| SMG     | Fast, slightly spread shots                                                                               |
| Laser   | Needs full power; a beam of light that bends around masses, goes through wormholes and pierces every ship |
| Torpedo | Slow, heavy, single use; the slot reverts to the pistol                                                   |

Enemies come in three classes: grunts, assaults that charge, and long-range snipers. They fly with the same flight computer as you, dodge incoming fire, and more of them arrive as your kill count grows. Asteroids pay a bounty or drop a crate (health, deflector, bombs or a weapon).

### Instruments

The HUD reads like ship instruments, all worked out from the physics:

| Readout    | What it shows                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| HULL, PWR  | Segmented gauges that pulse red below 30%                                                                           |
| VEL        | Speed as a fraction of the speed of light                                                                           |
| Location   | The wormhole or planet you are at, else the star or black hole pulling hardest, else interstellar space             |
| Class      | Morgan–Keenan spectral type for stars (the Sun is G2V), white dwarf class, black hole mass and spin                 |
| RANGE      | Distance in AU (1 AU is Terra Nova's orbit, 583 px), or in rs near a black hole                                     |
| TWR        | Engine thrust over local gravity; below 1 the flight computer cannot hold you                                       |
| Orbit      | Periapsis, apoapsis and period of the Kepler orbit you are on, or an escape with its speed at infinity, or a plunge |
| HULL K     | The temperature the hull settles at from starlight and the 2.7 K cosmic background                                  |
| SHIP, UNIV | Your own clock against the universe's, and the rate yours runs at, slowed by gravity and speed                      |

Alarms appear for a coast path into a horizon or an impact within 2 seconds, engines that cannot hold, a hull near its melting point, tidal stress near the hull's limit and strong time dilation. The nav panel shrinks to the location on phones and hides on short landscape screens.

### Rendering

Behind everything is the distant sky: our galaxy's disc as a faint band with dust lanes, red hydrogen-alpha and teal oxygen nebulae, and far galaxies. It is painted once per screen size and never moves, because it is effectively at infinity. In front of it are two parallax star layers, gravitational lensing of background stars, a vignette around the player and a radar with a 2600 px range. Surface detail is seeded from each object's name, so it looks the same every frame and every visit.

In the world, planets show their orbits, and stars, planets, black holes and wormholes carry their name and class. Your coast path (where you would go with the engines off) is drawn with its periapsis and apoapsis, green when it is safe and red when it ends in a horizon or an impact. Near a black hole its horizon, photon sphere and innermost stable orbit are marked; deeper in its well the sky turns blue and the hole's side of the screen darkens, as its shadow takes up more of the sky. A hull heating towards its melting point glows at the screen edges.

| Object      | Look                                                                                                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stars       | Blackbody colour, limb-darkened photosphere with granulation and spots, prominences, coronal streamers, a heat haze out to its reach                                   |
| Remnants    | White dwarfs and pulsars as hard points with diffraction spikes; pulsars add beams as wide as their damage cone and dipole field lines                                 |
| Planets     | Lit from their own star with a day and night side; continents, clouds and a polar cap, banded gas giants with a storm and ringlets, cracked ice, glowing lava fissures |
| Black holes | Disk shaded from its temperature profile with bright and dark filaments sheared by orbital speed, the shadow, photon ring and subring                                  |
| Wormholes   | Rings at equal proper distance in the throat geometry, the other side's sky in the throat and an Einstein ring at its edge                                             |
| Asteroids   | Smooth rock lit from the nearest star with shaded craters; molten when tides stretch them                                                                              |
| Background  | Background and field stars in blackbody colours from 3000 K to 25000 K                                                                                                 |

## Physics

The rule is the one from the space-sandbox course: keep the laws, change the constants. Every behaviour comes from a real equation; the universe is compressed so it is dense enough to play in.

### Units

Lengths are px, time is 60 Hz frames, and masses are solar masses. The two constants live in `src/core/gravity.js`:

| Constant | Value             | Chosen so that                                                    |
| -------- | ----------------- | ----------------------------------------------------------------- |
| `MU_SUN` | 2000 px³ / frame² | The home planet, 583 px from its star, orbits in about 33 seconds |
| `C`      | 70 px / frame     | A 25 solar mass black hole has a 20 px horizon                    |

Ship speeds are about 0.1 c. Star and planet masses are realistic (an Earth is 3 × 10⁻⁶ suns, a Jupiter 10⁻³), so planets barely pull at all.

### Laws

| What              | Model                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| Stars and planets | Newton, GM / r², with a uniform sphere inside a body                                                                |
| Black holes       | Paczyński–Wiita, GM / (r − rs)², which puts the innermost stable orbit at 3 rs and the marginally bound one at 2 rs |
| Frame dragging    | Weak-field Lense–Thirring, angular velocity 2GJ / (c² r³) with J = spin × GM² / c                                   |
| Motion            | Velocity Verlet, with substeps that resolve the local dynamical time and never step over a horizon                  |
| Planets           | Circular Kepler orbits at rate √(G(M + m) / a³)                                                                     |
| Light             | The Schwarzschild photon orbit u″ + u = 3/2 rs u², summed over every mass                                           |
| Lensing           | Thin-lens images, deflection 2 rs / b for masses and π b0² / 4b² for wormholes                                      |
| Wormholes         | Ellis geodesics, ℓ″ = ℓ h² / (b0² + ℓ²)², through a throat of radius b0 = 36 px                                     |
| Tides             | 2GM / r³ across the ship's length; 2GM / (r − rs)³ at black holes; v² b0² / r⁴ in a wormhole throat                 |
| Heat              | Stefan–Boltzmann and the inverse-square law; a hull fails above titanium's melting point, 1941 K                    |
| Colour            | Planck spectrum through the CIE 1931 colour-matching functions to sRGB                                              |
| Hull temperature  | Radiative balance: T⁴ = 2.7⁴ + Σ T★⁴ R² / 4d², which reaches the melting point exactly at a star's heat reach       |
| Clocks            | dτ/dt = √(1 − Σ rs / r − v² / c²); a still observer sees the sky blueshifted by 1 / √(1 − Σ rs / r)                 |
| Orbit readout     | Osculating Kepler elements from position and velocity around the mass pulling hardest                               |
| Accretion disks   | Shakura–Sunyaev temperature with gravitational redshift; the peak scales as M^(−1/4) from 10⁷ K at 10 suns          |

### Approximation ledger

Each departure from the real equations, why it is there, and when it shows.

| Approximation                                                   | Real physics                                                                       | Why                                            | When it breaks                                                                                   |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Scale compression                                               | Stars are ~10⁵ star radii apart; ships are ~10⁻⁸ of a star                         | A 1:1 universe is empty darkness               | Ships are almost star-sized, so stellar tides on them are large                                  |
| 2D plane with 3D gravity                                        | 3D space                                                                           | Top-down game                                  | No inclined orbits                                                                               |
| Test particles                                                  | Everything pulls everything                                                        | Cost                                           | Ships never perturb planets or each other                                                        |
| Kepler rails for planets                                        | N-body                                                                             | Determinism and cost                           | No perturbations or resonances; orbits are circular                                              |
| Gravity only from loaded sectors                                | Gravity has infinite range                                                         | Cost                                           | A small jump in force when a distant sector loads, under 0.01 px/frame²                          |
| Paczyński–Wiita and Lense–Thirring                              | The Kerr metric                                                                    | Simple, gets the ISCO right                    | The innermost stable orbit does not shrink with spin                                             |
| Newtonian kinematics                                            | Special relativity                                                                 | Speeds stay near 0.1 c                         | Plunges near a horizon reach 0.5 c with no time dilation                                         |
| Superposed photon bending                                       | Null geodesics in the combined spacetime                                           | Lenses are far apart                           | Two masses close together                                                                        |
| Thin lens, strongest lens only                                  | Full ray tracing                                                                   | One star at a time on a canvas                 | No photon ring images; overlapping lenses                                                        |
| Lens distance `LENS_DISTANCE` = 1500 px                         | The real observer distance                                                         | A viewing choice, not a physical claim         | It sets how large lensing looks on screen                                                        |
| Static wormhole mouths, no gravity inside the transition radius | Mouths would orbit and feel gravity                                                | Simplicity                                     | Near a star the throat region ignores its pull                                                   |
| Hull damage and tolerances                                      | Material failure                                                                   | A game needs hit points                        | Tolerances are chosen, not derived                                                               |
| Flight computer                                                 | A real autopilot with sensors and lag                                              | Playable controls without drag                 | It knows gravity exactly                                                                         |
| Unlimited reaction mass for cruising                            | The rocket equation                                                                | Arcade play                                    | The main drive never runs dry; the afterburner pays power per delta-v and the reactor refills it |
| Star mix                                                        | Red dwarfs ~75%, giants and remnants under 1%                                      | A run should meet every kind                   | Giants, pulsars and white dwarfs are far too common                                              |
| Neutron star thermal glow left out                              | ~10⁶ K at a 10 km radius                                                           | At its compressed size it would fry everything | Pulsars do not heat the hull, only their beams hurt                                              |
| Lava world atmosphere                                           | Convective and radiative heating                                                   | Gameplay hazard                                | Damage profile is chosen, not derived                                                            |
| Disk gas drift and tone curve                                   | Viscous inflow is far slower; brightness spans T⁴                                  | Keeps the disk visibly alive and visible       | Gas spirals in in seconds                                                                        |
| Hot hulls near stars                                            | A star's size is about 17 times larger next to its planets' orbits than in reality | Stars big enough to see and fly around         | The hull is about 1150 K at the home planet's distance, where Earth sits at about 280 K          |
| Kepler readout near black holes                                 | The full relativistic orbit                                                        | One readable orbit                             | Close to a hole the integrated coast path takes over and the readout says plunging               |
| Fixed galaxy backdrop                                           | Parallax across many light years                                                   | The ship never travels that far                | Never visible in play                                                                            |
