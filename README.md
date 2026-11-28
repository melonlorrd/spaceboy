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

| Core module                                                                   | Responsibility                                                                             |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `game.js`                                                                     | Game creation, the frame step, scenery animation, debris                                   |
| `sectors.js`                                                                  | Deterministic 2400 px sectors, loaded 3x3 around the camera and dropped beyond two sectors |
| `gravity.js`                                                                  | Pull and swirl strength for every attractor and object kind                                |
| `hazards.js`                                                                  | Wormhole transit, black hole tides and horizons, stellar heat, pulsar beams, lava worlds   |
| `ship.js`, `ai.js`, `weapons.js`                                              | Ships, enemy behaviour, guns, the bent laser, bombs                                        |
| `projectiles.js`, `asteroids.js`, `crates.js`                                 | Bullets, destructible asteroids, supply crates                                             |
| `spawning.js`, `camera.js`, `controls.js`, `hud.js`, `radar.js`, `lensing.js` | Enemy arrivals, view, input mapping, HUD text, radar blips, gravitational lensing          |

## Mechanics

### Time

Every update is scaled by `dt`, so the game plays the same at 60, 120 or 144 Hz. A long stall counts as at most four frames.

### Universe

- Sector (0, 0) is the home system: a yellow star, an earth-like planet, a ringed gas giant, an asteroid belt and wormhole Alpha.
- Sector (1, 1) holds the Gargantua black hole with orbiting asteroids. Sector (1, -1) holds wormhole Omega, Alpha's exit.
- Other sectors roll for a black hole (12.5%) or a star system (52.5%): a blue supergiant, yellow star, red supergiant, white dwarf or pulsar, with one gas giant, terrestrial, ice or lava planet. Every one of them has an asteroid field.
- A sector is the same every time it is generated, and asteroids you destroy stay destroyed.

### Hazards

| Hazard                  | Effect                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Star and planet gravity | Pulls ships, asteroids and shots; surfaces and asteroids are solid and bounce you off                                                                                         |
| Star corona             | Heat damage that rises towards the surface                                                                                                                                    |
| Pulsar                  | Two sweeping beams that damage anything they cross                                                                                                                            |
| Lava planet             | Heat damage close to the surface                                                                                                                                              |
| Black hole              | Wide pull plus a swirl in the spin direction; inside the tidal radius ships are stretched and damaged; crossing the horizon is fatal; shots that come too close are swallowed |
| Wormhole                | Gentle pull; flying into the throat costs 10 HP (4 with a deflector) and throws you out of the partner mouth with 25% extra speed                                             |

A deflector shield, picked up from a crate, cuts hazard damage and bounces bullets other than torpedoes back.

### Combat

| Weapon  | Behaviour                                                                            |
| ------- | ------------------------------------------------------------------------------------ |
| Pistol  | Steady single shots                                                                  |
| SMG     | Fast, slightly spread shots                                                          |
| Laser   | Needs full power; a beam that bends around masses and pierces every ship in its path |
| Torpedo | Slow, heavy, single use; the slot reverts to the pistol                              |

Every shot pushes the ship backwards. Enemies come in three classes: grunts, assaults that charge, and long-range snipers. They dodge incoming fire, and more of them arrive as your kill count grows. Asteroids pay a bounty or drop a crate (health, deflector, bombs or a weapon).

### Rendering

Two parallax star layers, culling to the view, gravitational lensing of background stars, a vignette around the player and a radar with a 2600 px range.
