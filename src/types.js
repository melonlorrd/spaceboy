// Shapes shared across the codebase, as JSDoc types for the type checker. This file has no code.

/**
 * A source of uniform random numbers in [0, 1), such as Math.random.
 * @typedef {() => number} Rng
 *
 * @typedef {{x: number, y: number}} Vec
 *
 * The visible canvas size in CSS pixels and the world-to-screen zoom.
 * @typedef {{width: number, height: number, scale: number}} View
 *
 * @typedef {'easy' | 'medium' | 'hard'} DifficultyName
 * @typedef {{maxEnemies: number, spawnIntervalMs: number, initialEnemies: number}} Difficulty
 *
 * A dot of light: field stars, parallax stars and stars seen through a wormhole throat use it.
 * @typedef {{x: number, y: number, size: number, alpha: number, color: string}} Speck
 *
 * Ambient dust that drifts and gets pulled by black holes and wormholes.
 * @typedef {{x: number, y: number, vx: number, vy: number, size: number, color: string, tint: string | null}} Debris
 *
 * A spark circling into a wormhole or black hole; distRatio goes from 1 (outside) to 0 (throat).
 * @typedef {{distRatio: number, angle: number, speed: number, size: number, color: string}} Inflow
 *
 * A star seen through a wormhole throat, placed by angle and fraction of the throat radius.
 * @typedef {{angle: number, radiusRatio: number, size: number, brightness: number, speed: number, color: string}} ThroatStar
 *
 * @typedef {'blue_supergiant' | 'yellow_main_sequence' | 'red_supergiant' | 'white_dwarf' | 'pulsar'} StarKind
 * @typedef {'terrestrial' | 'gas_giant' | 'ice' | 'lava'} PlanetKind
 *
 * A star or planet. Planet-only fields are null or zero on stars and the other way round.
 * @typedef {{
 *   type: 'star' | 'planet', subtype: StarKind | PlanetKind, name: string,
 *   x: number, y: number, radius: number, gravityRadius: number, gravityStrength: number,
 *   heatRadius: number, heatDmgMult: number,
 *   color: string, coreColor: string, coronaColor: string,
 *   bandColor: string | null, landColor: string | null, cloudColor: string | null, atmosphereColor: string | null,
 *   ringInner: number, ringOuter: number, ringColor: string | null, tilt: number,
 *   pulse: number, rotation: number, beamAngle: number,
 * }} Body
 *
 * One mouth of a traversable wormhole pair; targetId names the partner mouth.
 * @typedef {{
 *   id: string, targetId: string, name: string, x: number, y: number, targetX: number, targetY: number,
 *   throatRadius: number, shadowRadius: number, lensRadius: number, pullRadius: number,
 *   rotation: number, throatStars: ThroatStar[], inflow: Inflow[],
 * }} Wormhole
 *
 * A spinning black hole; spin is 1 or -1 and sets the swirl direction.
 * @typedef {{
 *   name: string, x: number, y: number, shadowRadius: number, ergosphereRadius: number, tidalRadius: number,
 *   gravityRadius: number, accretionRadius: number, spin: number, rotation: number, inflow: Inflow[],
 * }} BlackHole
 *
 * How far an object is stretched towards a black hole, and in which direction.
 * @typedef {{ratio: number, angle: number}} Stretch
 *
 * @typedef {{
 *   id: string, x: number, y: number, vx: number, vy: number, radius: number, angle: number, vRot: number,
 *   hp: number, maxHp: number, dead: boolean, vertices: Vec[], craters: {x: number, y: number, r: number}[],
 *   stretch: Stretch | null,
 * }} Asteroid
 *
 * @typedef {'pistol' | 'smg' | 'laser' | 'torpedo'} Weapon
 * @typedef {'grunt' | 'assault' | 'sniper'} AiClass
 *
 * The player or an enemy mercenary. x and y are the top-left corner of a w by h box.
 * @typedef {{
 *   isPlayer: boolean, aiClass: AiClass, x: number, y: number, w: number, h: number, vx: number, vy: number,
 *   hp: number, maxHp: number, fuel: number, maxFuel: number, bombs: number,
 *   weapons: [Weapon | null, Weapon | null], weaponIndex: number,
 *   speedMod: number, preferDist: number, aggroRange: number, color: string, shirtColor: string,
 *   aimAngle: number, thrustAngle: number, thrusting: boolean, boosting: boolean,
 *   deflector: boolean, deflectorTimer: number, flashTimer: number, showHealthTimer: number,
 *   fireCooldown: number, swapCooldown: number, bombCooldown: number, teleportCooldown: number,
 *   aiTimer: number, dodgeCooldown: number, wanderTimer: number, wanderAngle: number, stuckTimer: number,
 *   lastX: number, lastY: number, path: Vec[], stretch: Stretch | null,
 * }} Ship
 *
 * @typedef {{
 *   kind: 'normal' | 'torpedo' | 'bomb', x: number, y: number, px: number, py: number, vx: number, vy: number,
 *   owner: Ship, damage: number, size: number, timer: number, teleported: boolean,
 * }} Bullet
 *
 * The fading trace a laser shot leaves along its bent path.
 * @typedef {{kind: 'laser', path: Vec[], timer: number}} LaserTrail
 *
 * @typedef {Bullet | LaserTrail} Projectile
 *
 * @typedef {'durability' | 'deflector' | 'bomb' | Weapon} CrateKind
 * @typedef {{x: number, y: number, w: number, h: number, kind: CrateKind, bob: number, dead: boolean}} Crate
 *
 * A short-lived visual effect: sparks slow down, puffs keep their speed, exhaust streaks from px,py to x,y.
 * @typedef {{
 *   kind: 'spark' | 'puff' | 'exhaust', x: number, y: number, px: number, py: number, vx: number, vy: number,
 *   life: number, maxLife: number, size: number, color: string,
 * }} Particle
 *
 * @typedef {{x: number, y: number, vy: number, text: string, color: string, size: number, life: number, maxLife: number}} FloatingText
 *
 * Everything generated for one sector, so it can be removed again when the camera moves away.
 * @typedef {{key: string, sx: number, sy: number, stars: Speck[], bodies: Body[], blackHoles: BlackHole[], wormholes: Wormhole[], asteroids: Asteroid[]}} Sector
 *
 * @typedef {'shoot' | 'explosion' | 'hit' | 'deflect' | 'pickup' | 'wormholeEnter' | 'wormholeExit'} SoundName
 *
 * A sound the game wants played; variant picks a weapon sound or a large explosion.
 * @typedef {{name: SoundName, variant: string}} SoundCue
 *
 * The whole game. Core functions update it in place; ui reads it.
 * @typedef {{
 *   rng: Rng, difficulty: Difficulty, view: View, camera: Vec,
 *   shake: number, shakeOffset: Vec, radarSweep: number,
 *   score: number, highScore: number, kills: number, spawnTimerMs: number, crateTimerMs: number,
 *   ships: Ship[], projectiles: Projectile[], particles: Particle[], crates: Crate[], texts: FloatingText[],
 *   stars: Speck[], parallaxDeep: Speck[], parallaxMid: Speck[], debris: Debris[],
 *   bodies: Body[], blackHoles: BlackHole[], wormholes: Wormhole[], asteroids: Asteroid[],
 *   destroyedAsteroids: Set<string>, sectors: Map<string, Sector>, sounds: SoundCue[],
 * }} Game
 *
 * @typedef {'up' | 'down' | 'left' | 'right' | 'aimUp' | 'aimDown' | 'aimLeft' | 'aimRight'
 *   | 'boost' | 'fire' | 'swap' | 'weapon1' | 'weapon2' | 'bomb' | 'pause' | 'mute'} Action
 *
 * A virtual joystick: x and y are in [-1, 1].
 * @typedef {{x: number, y: number, active: boolean}} Stick
 *
 * Raw input as the platform reports it. pressed holds actions started since the last frame.
 * @typedef {{
 *   held: Set<Action>, pressed: Set<Action>,
 *   mouse: {x: number, y: number, down: boolean, movedAt: number | null},
 *   moveStick: Stick, aimStick: Stick,
 * }} InputState
 *
 * What the player asks the ship to do this frame. aimPointer is in screen pixels.
 * @typedef {{
 *   move: Vec, moveHeld: boolean, aimStick: Vec | null, aimKeys: Vec | null, aimPointer: Vec | null,
 *   fire: boolean, boost: boolean, swap: boolean, weapon1: boolean, weapon2: boolean, bomb: boolean,
 * }} Controls
 *
 * The HUD text core hands to ui; status is null when no effect is active.
 * @typedef {{health: string, fuel: string, speed: string, weapons: string, bombs: string, status: string | null, score: string, highScore: string}} HudView
 *
 * A dot on the radar, as an offset from the player in world units.
 * @typedef {{kind: 'blackHole' | 'star' | 'planet' | 'wormhole' | 'asteroid' | 'crate' | 'enemy', dx: number, dy: number, color: string}} Blip
 *
 * Which touch controls to show, and what the toggle button says.
 * @typedef {{sticks: boolean, actions: boolean, label: string}} TouchLayout
 */

export {};
