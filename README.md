# Spaceboy

A 2D top-down zero-gravity shooter in an endless, procedurally generated universe. It runs in the browser with no runtime dependencies.

## Playing

| Input                           | Action                                                                    |
| ------------------------------- | ------------------------------------------------------------------------- |
| W A S D, or arrow keys          | Thrust (arrow keys also aim)                                              |
| Mouse, or Space / Enter / J / K | Aim and fire: hold for a steady laser beam, or launch a torpedo           |
| Shift                           | Afterburner (spends delta-v and heats the hull)                           |
| R                               | Deploy or stow the radiators                                              |
| T                               | Switch between active radar and passive infrared                          |
| C, or click the alarm           | Acknowledge the master caution or warning                                 |
| Q / X, 1 / 2, or scroll         | Switch between the laser and torpedoes                                    |
| P / Esc                         | Pause                                                                     |
| M                               | Mute                                                                      |
| Touch                           | Left half moves, right half aims and fires; RAD, SNS, FLT and SWP buttons |

On the start screen any key starts the game: 0 is explore, 1 easy, 3 hard, anything else medium. The high score is kept in `localStorage`. The HUD fits desktops and phones held either way: on a phone in portrait the sensor plot moves up beside the ship panel, and in landscape the ship panel shrinks to its gauges and switches so the middle of the screen stays clear.

## Development

Tools are pinned in a Nix flake: Node 22, Python and git. With direnv, `direnv allow` once and the shell loads whenever you enter the folder (`.envrc` is `use flake`); without it, run `nix develop`. Inside the shell:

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

- `core/` is pure: no DOM, clock, storage or `Math.random()`. The game state carries an injected `rng`, and `stepGame(game, controls, dt)` advances it by `dt` frames of the pilot's own time. Sounds are queued on `game.sounds` for the entry point to play. Surfaces that should look like photographs are worked out pixel by pixel in core, into plain byte arrays.
- `ui/` draws the state handed to it and writes HUD text that `core/hud.js` has already worked out. It makes no canvases of its own: the entry point hands it a factory, and `ui/sprites.js` keeps the offscreen canvases it paints once and reuses.
- `platform/` wraps storage, Web Audio, frame scheduling and device detection.
- `main.js` owns the loop: read input, step, work out navigation, fire control and alarms, play sounds, save the high score, render. `input.js` maps browser events onto the input state.
- `src/architecture.test.js` enforces these rules, and `src/ui/smoke.test.js` renders every screen in happy-dom.

| Core module                                         | Responsibility                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `game.js`                                           | Game creation, the frame step and time dilation, accretion disks and other scenery, debris         |
| `sectors.js`                                        | Deterministic 2400 px sectors, loaded 3x3 around the camera and dropped beyond two; planet orbits  |
| `gravity.js`                                        | The units, Newtonian and black hole gravity, frame dragging, tides, light bending, the integrator  |
| `motion.js`                                         | Moving anything in free fall: through a wormhole throat or under gravity                           |
| `wormholes.js`                                      | Ellis wormhole geodesics, mouth pairing, throat tides                                              |
| `blackbody.js`                                      | Blackbody colour from temperature, accretion disk temperature                                      |
| `lensing.js`                                        | Thin-lens images of background stars                                                               |
| `light.js`                                          | Starlight: direction, brightness and colour of the brightest stars, and planet shadows             |
| `thermal.js`                                        | Hull temperature: absorbed starlight, waste heat, radiation as T⁴, radiators, overheating          |
| `sensors.js`, `radar.js`                            | Heat signatures, detection ranges, light delay, and what the sensor plot shows                     |
| `navigation.js`                                     | Location and spectral class, orbit elements, thrust-to-weight, the Oberth gain, clocks, coast path |
| `targeting.js`                                      | Target lock, closing speed, closest approach, the lead pip and the predicted shot path             |
| `alarms.js`                                         | Master caution and warning: the ranked alarm list, acknowledging and tones                         |
| `contracts.js`                                      | Jobs at named places with deadlines on the universe clock                                          |
| `sky.js`                                            | The distant galaxy band, nebulae and far galaxies, the same in every game                          |
| `hazards.js`                                        | Tides, event horizons, stars, pulsar beams, lava worlds, wormhole transit                          |
| `ship.js`, `ai.js`, `weapons.js`                    | Ships, subsystems and their flight computer, enemy behaviour, the laser beam, torpedoes            |
| `projectiles.js`, `asteroids.js`, `crates.js`       | Guided torpedoes, point defense, asteroids and their compositions, cargo containers                |
| `effects.js`                                        | Particles, explosions in vacuum, floating text, sound cues                                         |
| `noise.js`, `surfaces.js`                           | Seeded noise, and per-pixel planets, rings, stars and asteroids                                    |
| `spawning.js`, `camera.js`, `controls.js`, `hud.js` | Enemy arrivals, view and exposure, input mapping, HUD text                                         |

## Mechanics

### Difficulty

| Level   | Enemies                    | Their hits | Their aim      | They notice you | Hull repair |
| ------- | -------------------------- | ---------- | -------------- | --------------- | ----------- |
| Explore | None                       | None       |                |                 | Full        |
| Easy    | 1 at the start, at most 3  | 40%        | 2.5x the error | At 60% range    | Fast        |
| Medium  | 3 at the start, at most 6  | 70%        | 1.5x the error | At 85% range    | Slow        |
| Hard    | 6 at the start, at most 12 | Full       | Full accuracy  | At full range   | None        |

Explore is a spectator mode, away from this reality: no enemies, no hunting jobs and no damage of any kind. Gravity still pulls, so you start on an orbit and can circle any star, planet or black hole with the engines off, but you can drift into a star unharmed, and a black hole's pull eases off inside 1.5 horizon radii so you fall through and out the other side instead of being caught. Shift and a direction fly the flight computer against gravity with eight times the thrust and no cost in power or heat, so you can climb out of any star. Wormholes still carry you, the instruments still read the physics around you, and orbit and transit jobs are still offered. Spaceboy's suit holds 200 hull points, twice a mercenary's, and on every level but hard damage control slowly patches it back.

### Time

Every update is scaled by `dt`, so the game plays the same at 60, 120 or 144 Hz. A long stall counts as at most four frames. Frames are the pilot's own time: `game.shipTime` counts them. Deep in a gravity well or at high speed the pilot's clock runs slow against the universe's, so each frame moves the universe on by `1 / rate` frames, at most two. Everything is stepped by that universe time, and `game.time` counts it: near Gargantua the universe visibly runs ahead and contract deadlines come sooner.

### Flying

There is no drag. While you steer, the jetpack pushes you towards the stick until you move that way at cruise speed, and trims sideways drift; it leaves gravity alone, so a dive into a well keeps every bit of speed the well gives it. Let go and the engines rest: you coast, and fall under the pull of everything around you. The game starts you on a circular orbit around Sol, so doing nothing means going round it. Press G (FLT on touch) to switch the flight computer to hold mode instead: it cancels local gravity and keeps you at cruise speed while you steer, and brings you to a stop and holds you there when you let go. Either way it can only push as hard as the engines allow (0.8 px/frame², 1.3 with the afterburner, less with a damaged engine), so close to a heavy star or a black hole the pull wins and you fall. The push is split between the jetpack's main nozzles behind you, which glow as they heat and leave a faint violet plasma plume, and its small thrusters, whose cold-gas puffs show how the computer is braking or side-stepping, as on a real Manned Maneuvering Unit.

The afterburner (Shift) raises cruise speed and thrust and spends power for every bit of velocity change it delivers, 1.6 per px/frame. The HUD shows what is left as delta-v. Speeding up, turning, braking and fighting gravity all cost, while coasting in a straight line is free, as in real space. Power only recharges while Shift is released, more slowly with a damaged reactor, and once the tank runs dry the afterburner stays off until power is back to 25%. Burns gain the most energy where the ship is fastest: near periapsis of an eccentric orbit the nav panel says how many times more.

A torpedo launch pushes the ship backwards, and a torpedo leaves the tube with the ship's own velocity added to its launch speed. Ships that collide bounce apart, and anything faster than a gentle bump does damage that grows as the closing speed squared, to both, up to 40 hull points for any one crash.

### Gravity assists

A slingshot needs a moving body to steal speed from. Planets move along their orbits, and so do Gargantua and Pantagruel, so a coasting pass close behind one flings you on faster, and a pass in front of it brakes you. A pass by a fixed star or a lone black hole bends your path but gives back exactly the speed you came in with; the energy to gain there comes from burning at periapsis (the Oberth effect).

Planets are heavy enough for this: each one's pull reaches several of its radii out. The coast path follows the planets and the binary as they move, looks 16 seconds ahead, marks the closest pass by a moving body, and the nav panel reads out the flyby, how close it passes in the body's radii, and the speed you will leave with compared with now. A black hole is a harsh partner: anything slow or close is captured, so its slingshots are fast, wide passes thousands of pixels out.

### Heat

Heat is the real limit. The hull absorbs starlight and radiates as T⁴, so it heads for an equilibrium temperature that the HUD marks on the heat gauge. Guns, point defense, the afterburner and above all the laser add waste heat. A hot hull sheds heat quickly and a cold one barely at all. Deploying the radiators (R) triples the radiating area, but they are large and fragile targets. A planet's shadow cuts off its star's light, so hiding behind one cools you. Above titanium's melting point, 1941 K, the hull burns.

### Sensors

Ships see each other by their heat. A ship's infrared signature is its radiating area times (T / 1000 K)⁴, plus the glow of a burning engine, and the range it can be seen from grows as the square root of that. An active radar (the default; T switches it) sees everything within 2600 px, less with damaged sensors, but gives you away to anyone within 650 px. Passive infrared only shows ships whose heat reaches you. Light takes time, so contacts on the sensor plot are where their light left them, or their radar echo, which takes twice as long. Enemies hunt you only once they have detected you, and remember you for five seconds after.

### Universe

- Sector (0, 0) is the home system: a Sun-like star, an earth-like planet and a ringed gas giant on Kepler orbits, an asteroid belt between them and wormhole Alpha.
- Sector (1, 1) holds Gargantua, a 25 solar mass black hole, in a binary with Pantagruel, a 10 solar mass red supergiant: the two circle their centre of mass every 20 seconds or so, the hole at about 8 px/frame and the star at about 20, with a ring of asteroids following the hole. Sector (1, -1) holds wormhole Omega, Alpha's exit, and the blue supergiant Rigel Cygni.
- Other sectors roll for a black hole of 6 to 20 solar masses (12.5%), a binary (10%) or a star system (42.5%) with one planet. Two in three binaries are two stars, the rest a black hole and a star; the pair circle their centre of mass, the lighter one further out and faster, so every binary is a slingshot partner, and its asteroids orbit the pair as a whole, at least two separations out. Stars are red dwarfs (40%), Sun-like (30%), white dwarfs (12%), red supergiants (8%), blue supergiants (5%) or pulsars (5%). Red dwarfs really are the most common stars; the giants and remnants are far rarer in reality and are over-represented so a run meets them.
- Every sector has an asteroid field. Near a star or black hole the asteroids start on circular orbits around it, never inside its Roche limit.
- Everything is drawn four times larger than in early versions around Spaceboy (`WORLD_SCALE`): the Sun is about five times his size, Gargantua's horizon 80 px across and its disk 1200 px. Each mass pulls only within its sphere of influence, fading out between half and 0.7 of a sector away.

### Asteroids

Asteroids are rubble piles. Inside a body's Roche limit tides pull them apart: after a moment a big one breaks into three smaller rocks strung out along the tide, and small rubble into a stream of dust that keeps orbiting. The limit comes from real densities for stars and planets (2.2 radii for the Sun, 3.4 for an Earth, 2.1 for a Jupiter, whose rings sit inside it as Saturn's do) and from the tide for white dwarfs, pulsars and black holes, so Gargantua shreds rock about 1250 px out, far beyond its horizon. A red supergiant is so thin that rock reaches its surface whole.

Near a star rock heats towards the temperature starlight holds it at. It glows dull red, then white, and above 1800 K boils off into a vapour tail pointing away from the star, shrinking until nothing is left. Only what survives to the photosphere is swallowed, with a flash.

- A sector is the same every time it is generated, and asteroids you destroy stay destroyed.

### Hazards

| Hazard      | Effect                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Gravity     | Pulls everything the same way: ships, enemies, asteroids, crates, torpedoes, dust and explosion debris                             |
| Star        | Flying into one vaporises you. Its light heats the hull towards melting out to its heat reach; a faint haze shows it               |
| Tides       | The difference in pull across the hull. Past the hull's tolerance it does damage; neutron stars and black holes shred ships        |
| Black hole  | Wide pull, frame dragging in the spin direction, no stable orbit inside 3 rs, and crossing the horizon at rs is fatal              |
| Pulsar      | Two sweeping beams that damage anything they cross, weaker with distance, and scramble the instruments                             |
| Lava planet | Its hot atmosphere burns ships that skim it                                                                                        |
| Wormhole    | No pull at all. Aim within the throat radius to pass through; the throat's tides grow with speed, but a throat this wide is gentle |

Solid planets and asteroids bounce you off, and hurt if you hit them fast. A deflector shield, picked up from a crate, cuts hazard damage and bounces bullets other than torpedoes back.

### Combat

| Weapon        | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Laser         | The main weapon, fired in pulses: light arrives at once, so each pulse is a single line that flashes and fades. Holding fire repeats a pulse every 18 frames. A pulse bends around masses, goes through wormholes and hits every ship on its line for 18 hull, less beyond 350 px as the spot spreads. Each pulse heats the hull 110 K, and near melting the laser shuts off until the hull cools to 85% |
| Torpedo       | Spaceboy carries 4, up to 6; crates bring 2 more. Its seeker locks on the nearest hostile ahead and steers by proportional navigation until its 30 px/frame of delta-v runs out                                                                                                                                                                                                                          |
| Point defense | Automatic: shoots at hostile torpedoes within 220 px a few times a second                                                                                                                                                                                                                                                                                                                                |

Every shot warms the hull, the laser above all; a deflector shield scatters half of a beam that hits you; and a damaged weapons system weakens the beam and reloads torpedoes slower. The laser also burns asteroids for mining.

You are Spaceboy, an astronaut on a jetpack; the enemies are spacemen like you, in three classes with their own suits: grunts in worn tan suits, assaults in bulky armour who charge and sometimes carry a torpedo, and snipers in slim suits with a slit visor who hang back. They fly with the same flight computer as you, intercept and then match your velocity at their preferred range, lead their shots with some gunnery error, dodge incoming fire, and deploy radiators when hot. More arrive as your kill count grows. Destroyed ships sometimes leave a salvage container.

Asteroids are dark carbon C-types, grey-brown S-types or shiny metal M-types, which pay twice the bounty, or drop a crate (repair, deflector or torpedoes).

### Damage

Hits from a direction damage the subsystem facing them as well as the hull: the bow holds the sensors and guns, the stern the engine and reactor, and the flanks the radiators while they are deployed. The engine sets thrust, the sensors radar range and noise, the radiators cooling, the reactor power recharge, and the weapons fire rate and accuracy. Damage control slowly patches every system, and a repair crate restores them all.

### Contracts

A job is offered a few seconds into the game, and another after each one ends: hunt a number of hostiles near a named star or black hole, hold a close bound orbit around one for 20 seconds, or fly through a wormhole. Deadlines run on the universe clock, so time spent deep in a well costs more than it feels like.

### Instruments

The HUD reads like a spacecraft's displays: one ink colour on dark glass, amber for caution and red for warning, tick-marked gauges with limit bands, and readouts that appear only when they matter.

| Panel        | What it shows                                                                                                                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ship         | HULL; HEAT with a marker where it is heading; delta-v left with the afterburner's relight line; speed in c; weapons; radiators; sensor mode; the five subsystems                                                                                                                       |
| Master alarm | The most urgent caution or warning, the count of the rest, a tone that repeats for warnings until acknowledged, then lit but quiet                                                                                                                                                     |
| Target       | The locked enemy's class, hull, range, closing speed, time to closest approach and heat signature                                                                                                                                                                                      |
| Nav          | Location and class, range; TWR only below 3, the orbit only while bound (relative to the body, even a moving one), the Oberth gain at periapsis, the flyby the coast path is set up for and its speed gain, the clocks only when dilation shows; a dim line for the rest; the contract |
| Sensor plot  | Light-delayed contacts with velocity leaders, the ring out to which you can be seen, noise from damaged sensors                                                                                                                                                                        |
| In the world | A ring round the ship with prograde and retrograde markers, the thrust direction and hit directions; the predicted shot path; the lead pip; a bracket on the target                                                                                                                    |

Alarms cover a coast path into a horizon or an impact within 2 seconds, a hull near melting or low on integrity, tidal stress near the hull's limit, engines that cannot hold, a hull heading for high temperature, failing subsystems and strong time dilation. Tides shake the panels and pulsar radiation scrambles them.

### Rendering

Everything is drawn as a camera would see it: light only from stars, so shadows are black; brightness falling as the inverse square; no outlines. Planets and asteroids are lit by the two brightest stars, each in its own blackbody colour. The exposure is set by the brightest star near the middle of the view, so background stars fade near a star, as they vanish from daylight photographs. A bloom pass draws only the bright things, small, and scales them up so they glow; there are no per-object glows.

Behind everything is the distant sky, as a long exposure would show it, worked out per pixel from seeded noise: our galaxy's disc as a band of unresolved star clouds mottled at several scales, with a warm bulge and a bluer outer disc, split by a dark rift and branching dust filaments that redden the light at their edges, and dotted with red hydrogen nebulae, some with teal oxygen cores; thousands of resolved stars crowding towards the band, most faint and a few bright; and a few small far galaxies. Away from the band space is black. The sky is too far away to shift as you travel, but light does: by the aberration of light the whole sky tips towards your direction of travel by asin(v / c), up to 300 px on screen, and Doppler shift and beaming make it bluer and brighter ahead and redder and dimmer behind. It is painted once per screen size and never moves, because it is effectively at infinity. In front of it are two parallax star layers, gravitational lensing of background stars and a vignette. Surface detail comes from noise seeded by each object's name, so it looks the same every frame and every visit. Surfaces are worked out per pixel once, baked into sprites and redrawn only when they turn or their light moves.

In the world, planets show their orbits, and stars, planets, black holes and wormholes carry their name and class. Your coast path (where you would go with the engines off) is a thin solid line with its periapsis and apoapsis, green when it is safe, blue into a wormhole and red when it ends in a horizon or an impact, labelled at its end with how many seconds away that is. The fine dotted line is different: where a shot from your current weapon would go. Near a black hole its horizon, photon sphere and innermost stable orbit are marked; deeper in its well the sky turns blue and the hole's side of the screen darkens. A hull heating towards its melting point glows at the screen edges.

| Object                    | Look                                                                                                                                                                                                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spaceboy and the spacemen | Suited astronauts seen from above: helmet with a gold sun visor for Spaceboy and tinted glass for the spacemen, suit with folds, arms on the gun, a jetpack with thruster blocks and fold-out radiator fins, lit from the nearest star; scorched by damage                          |
| Stars                     | A photosphere overexposed to white at the centre with its colour at the limb, convection cells (a few giant ones on a red supergiant) and sunspots; corona, prominences, the same diffraction spikes as every bright point                                                          |
| Remnants                  | White dwarfs and pulsars as hard points with long spikes; pulsars add beams as wide as their damage cone and dipole field lines                                                                                                                                                     |
| Planets                   | Lit spheres seen from above the orbital plane: oceans with sun glint, continents, deserts, ice caps, clouds with shadows and city lights at night; banded gas giants turning at different rates with a storm; cracked ice; lava glowing through crust. Atmospheres glow at the limb |
| Rings                     | A thin sheet of ringlets with a dark gap, crossed by the planet's shadow, and casting their own shadow on the planet                                                                                                                                                                |
| Black holes               | Disk shaded from its temperature profile with bright and dark filaments sheared by orbital speed, the shadow, photon ring and subring                                                                                                                                               |
| Wormholes                 | Rings at equal proper distance in the throat geometry, the other side's sky in the throat and an Einstein ring at its edge                                                                                                                                                          |
| Asteroids                 | Lumpy dark rock in their composition's colour, cratered, with a hard terminator; glowing through cracks when tides stretch them or a star heats them, with a vapour tail as they boil                                                                                               |
| Shots                     | The laser, invisible but for a faint line and a white-hot spot where it burns; torpedoes with a bright motor                                                                                                                                                                        |
| Explosions                | A brief flash, a shell of fragments that keep the wreck's velocity, fall under gravity and cool from white to dark red, and a thinning gas cloud. No fireball and no smoke                                                                                                          |

## Physics

The rule is the one from the space-sandbox course: keep the laws, change the constants. Every behaviour comes from a real equation; the universe is compressed so it is dense enough to play in.

### Units

Lengths are px, time is 60 Hz frames, and masses are solar masses. The two constants live in `src/core/gravity.js`:

| Constant      | Value                  | Chosen so that                                                                       |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------ |
| `WORLD_SCALE` | 4                      | Celestial bodies dwarf Spaceboy; every celestial length is 4 times its original size |
| `MU_SUN`      | 2000 × 4³ px³ / frame² | The home planet, 2332 px from its star, orbits in about 33 seconds                   |
| `C`           | 70 × 4 px / frame      | A 25 solar mass black hole has an 80 px horizon                                      |

Scaling gravity as the cube and light speed in proportion keeps every period, temperature, tide and clock rate the same at the same place in a system.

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
| Hull heating      | dT/dt ∝ T_env⁴ − A T⁴ in units of the melting point, plus waste heat; A is 1 stowed and 3 with radiators            |
| Shadows           | A planet blocks a star's light where the line to the star passes within its radius, softened at the edge            |
| Signatures        | Infrared luminosity A T⁴; detection range ∝ √luminosity, as received flux falls as 1 / d²                           |
| Light delay       | Contacts seen d / c ago, radar echoes 2d / c ago                                                                    |
| Collision damage  | ½ m v² of the closing speed, above a gentle bump and capped per crash                                               |
| Guidance          | Proportional navigation, a = N V_c λ̇ with N = 4, limited by the torpedo's delta-v                                   |
| Laser             | Diffraction: the beam's spot grows with distance, so burn rate falls as (focus / d)² beyond the focal range         |
| Oberth effect     | Energy gained per delta-v is v, so a periapsis burn gains (1 + e) / (1 − e) times an apoapsis burn                  |
| Colour            | Planck spectrum through the CIE 1931 colour-matching functions to sRGB                                              |
| Hull temperature  | Radiative balance: T⁴ = 2.7⁴ + Σ T★⁴ R² / 4d², which reaches the melting point exactly at a star's heat reach       |
| Clocks            | dτ/dt = √(1 − Σ rs / r − v² / c²); a still observer sees the sky blueshifted by 1 / √(1 − Σ rs / r)                 |
| Time dilation     | The universe advances dt / rate per frame of the pilot's own time                                                   |
| Aberration        | The distant sky tips towards the direction of travel by asin(v / c); Doppler shift and beaming tint it              |
| Orbit readout     | Osculating Kepler elements from position and velocity around the mass pulling hardest                               |
| Accretion disks   | Shakura–Sunyaev temperature with gravitational redshift; the peak scales as M^(−1/4) from 10⁷ K at 10 suns          |

### Approximation ledger

Each departure from the real equations, why it is there, and when it shows.

| Approximation                                                   | Real physics                                                                        | Why                                                            | When it breaks                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Scale compression                                               | Stars are ~10⁵ star radii apart; ships are ~10⁻⁸ of a star                          | A 1:1 universe is empty darkness                               | Ships are almost star-sized, so stellar tides on them are large                                  |
| 2D plane with 3D gravity                                        | 3D space                                                                            | Top-down game                                                  | No inclined orbits                                                                               |
| Test particles                                                  | Everything pulls everything                                                         | Cost                                                           | Ships never perturb planets or each other                                                        |
| Kepler rails for planets and the binary                         | N-body                                                                              | Determinism and cost                                           | No perturbations or resonances; orbits are circular; a slingshot never slows the planet          |
| Heavy planets                                                   | A Jupiter is 1/1000 of the Sun, an Earth 1/330000                                   | A real planet's pull barely reaches past its compressed radius | Planets weigh 1 to 3% of their star, so each one's pull reaches several radii out for assists    |
| Spheres of influence                                            | Gravity has infinite range, and a neighbour star pulls a star and its planets alike | Stars are pinned a sector apart, not light years               | A mass's pull fades out between 4800 and 6800 px; nothing beyond is felt                         |
| Paczyński–Wiita and Lense–Thirring                              | The Kerr metric                                                                     | Simple, gets the ISCO right                                    | The innermost stable orbit does not shrink with spin                                             |
| Newtonian kinematics                                            | Special relativity                                                                  | Speeds stay near 0.1 c                                         | Plunges near a horizon reach 0.5 c with no time dilation                                         |
| Superposed photon bending                                       | Null geodesics in the combined spacetime                                            | Lenses are far apart                                           | Two masses close together                                                                        |
| Thin lens, strongest lens only                                  | Full ray tracing                                                                    | One star at a time on a canvas                                 | No photon ring images; overlapping lenses                                                        |
| Lens distance `LENS_DISTANCE` = 1500 px                         | The real observer distance                                                          | A viewing choice, not a physical claim                         | It sets how large lensing looks on screen                                                        |
| Static wormhole mouths, no gravity inside the transition radius | Mouths would orbit and feel gravity                                                 | Simplicity                                                     | Near a star the throat region ignores its pull                                                   |
| Hull damage and tolerances                                      | Material failure                                                                    | A game needs hit points                                        | Tolerances are chosen, not derived                                                               |
| Flight computer                                                 | A real autopilot with sensors and lag                                               | Playable controls without drag                                 | It knows gravity exactly                                                                         |
| Unlimited reaction mass for cruising                            | The rocket equation                                                                 | Arcade play                                                    | The main drive never runs dry; the afterburner pays power per delta-v and the reactor refills it |
| Star mix                                                        | Red dwarfs ~75%, giants and remnants under 1%                                       | A run should meet every kind                                   | Giants, pulsars and white dwarfs are far too common                                              |
| Neutron star thermal glow left out                              | ~10⁶ K at a 10 km radius                                                            | At its compressed size it would fry everything                 | Pulsars do not heat the hull, only their beams hurt                                              |
| Lava world atmosphere                                           | Convective and radiative heating                                                    | Gameplay hazard                                                | Damage profile is chosen, not derived                                                            |
| Disk gas drift and tone curve                                   | Viscous inflow is far slower; brightness spans T⁴                                   | Keeps the disk visibly alive and visible                       | Gas spirals in in seconds                                                                        |
| Hot hulls near stars                                            | A star's size is about 17 times larger next to its planets' orbits than in reality  | Stars big enough to see and fly around                         | The hull is about 1150 K at the home planet's distance, where Earth sits at about 280 K          |
| Kepler readout near black holes                                 | The full relativistic orbit                                                         | One readable orbit                                             | Close to a hole the integrated coast path takes over and the readout says plunging               |
| Fixed galaxy backdrop                                           | Parallax across many light years                                                    | The ship never travels that far                                | Never visible in play                                                                            |
| Side thrusters as strong as the main nozzles                    | Thrusters are far weaker than the main drive, so ships turn to burn                 | Twin-stick controls aim and move separately                    | The ship can accelerate sideways or backwards as hard as forwards                                |
| The screen shows the present                                    | You see a ship where its light left it                                              | Aiming at where things were is no fun                          | Only the sensor plot shows light delay                                                           |
| Time dilation applies to everything, the pilot included         | Only the outside universe should speed up                                           | One clock steps the whole simulation                           | Deep in a well your own guns and engines run up to twice as fast too; capped at 2x               |
| Hull heat capacity and radiator area                            | Set by the ship's materials and design                                              | Heat should build in seconds, not hours                        | Chosen, not derived                                                                              |
| Detection ranges                                                | Telescopes see a warm hull across a solar system                                    | Fights happen within a screen or two                           | The 300 px signature scale and 650 px radar giveaway are chosen                                  |
| Rubble Roche limit                                              | Depends on each asteroid's strength and spin                                        | One rule for every rock                                        | Every asteroid is a strengthless rubble pile of density 2 g/cm³                                  |
| Ablation rate                                                   | Set by the rock's latent heat and the stellar wind                                  | Rock should boil off in seconds                                | Chosen, not derived; the onset at 1800 K is real                                                 |
| Laser focus at 350 px and no recoil                             | Spot size λd / D for the real aperture; photon pressure is tiny but not zero        | A readable falloff                                             | The focal range is chosen                                                                        |
| Two brightest stars light surfaces                              | Every star lights everything                                                        | Cost                                                           | Faint third stars add no light to planets and asteroids                                          |
| One viewing angle for every planet                              | Spin axes point every which way                                                     | Rings and bands read at once                                   | Every planet is tipped 68° from the line of sight                                                |
