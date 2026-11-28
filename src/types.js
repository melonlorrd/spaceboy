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
 * Ambient dust that drifts under gravity and through wormholes.
 * @typedef {{x: number, y: number, vx: number, vy: number, size: number, color: string, tint: string | null, throat: Throat | null}} Debris
 *
 * Where something is inside a wormhole: proper radial distance l from the throat (l >= 0, on the side of mouth),
 * its rate dl, the world angle phi around the mouth and the conserved angular momentum h. crossed flips at each transit.
 * @typedef {{mouth: Vec, other: Vec, b0: number, l: number, dl: number, phi: number, h: number, crossed: boolean}} Throat
 *
 * A parcel of gas in a black hole's accretion disk, coloured by its temperature.
 * @typedef {{radius: number, angle: number, size: number, color: string}} DiskParcel
 *
 * A background star's image after lensing: tangential and radial are how much it is stretched along and across the arc.
 * @typedef {{x: number, y: number, tangential: number, radial: number, angle: number}} LensImage
 *
 * A star seen through a wormhole throat, placed by angle and fraction of the throat radius.
 * @typedef {{angle: number, radiusRatio: number, size: number, brightness: number, speed: number, color: string}} ThroatStar
 *
 * @typedef {'blue_supergiant' | 'yellow_main_sequence' | 'red_supergiant' | 'white_dwarf' | 'pulsar' | 'red_dwarf'} StarKind
 * @typedef {'terrestrial' | 'gas_giant' | 'ice' | 'lava'} PlanetKind
 *
 * A circular Kepler orbit around (cx, cy): angle = phase + rate * time, with rate = sqrt(GM / radius^3) in radians per frame.
 * @typedef {{cx: number, cy: number, radius: number, phase: number, rate: number}} Orbit
 *
 * A star or planet. mass is in solar masses and mu = G * mass. heatRadius is where radiated heat starts to hurt a hull.
 * Planet-only fields are null or zero on stars and the other way round.
 * @typedef {{
 *   type: 'star' | 'planet', subtype: StarKind | PlanetKind, name: string,
 *   x: number, y: number, vx: number, vy: number, radius: number, mass: number, mu: number, temperature: number,
 *   heatRadius: number, orbit: Orbit | null,
 *   color: string, coreColor: string, coronaColor: string,
 *   bandColor: string | null, landColor: string | null, cloudColor: string | null, atmosphereColor: string | null,
 *   ringInner: number, ringOuter: number, ringColor: string | null, tilt: number,
 *   pulse: number, rotation: number, beamAngle: number,
 * }} Body
 *
 * One mouth of an Ellis wormhole pair with throat radius b0 = throatRadius; targetId names the partner mouth.
 * @typedef {{
 *   id: string, targetId: string, name: string, x: number, y: number, targetX: number, targetY: number,
 *   throatRadius: number, rotation: number, throatStars: ThroatStar[],
 * }} Wormhole
 *
 * A black hole of mass solar masses with horizon rs = 2GM/c^2. spin is the signed dimensionless spin in (-1, 1).
 * photonSphere is 1.5 rs, shadowRadius (3 sqrt 3 / 2) rs, isco 3 rs; diskPeak is the hottest disk temperature in kelvin
 * and diskProfile the disk's colour as gradient stops from isco (0) to diskOuter (1).
 * @typedef {{
 *   name: string, x: number, y: number, mass: number, mu: number, rs: number, spin: number,
 *   photonSphere: number, shadowRadius: number, isco: number, diskOuter: number, diskPeak: number, diskProfile: [number, string][],
 *   rotation: number, disk: DiskParcel[],
 * }} BlackHole
 *
 * How far an object is stretched towards a black hole, and in which direction.
 * @typedef {{ratio: number, angle: number}} Stretch
 *
 * @typedef {{
 *   id: string, x: number, y: number, vx: number, vy: number, radius: number, angle: number, vRot: number,
 *   hp: number, maxHp: number, dead: boolean, vertices: Vec[], craters: {x: number, y: number, r: number}[],
 *   stretch: Stretch | null, throat: Throat | null,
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
 *   fireCooldown: number, swapCooldown: number, bombCooldown: number,
 *   aiTimer: number, dodgeCooldown: number, wanderTimer: number, wanderAngle: number, stuckTimer: number,
 *   lastX: number, lastY: number, path: Vec[], stretch: Stretch | null, throat: Throat | null,
 * }} Ship
 *
 * @typedef {{
 *   kind: 'normal' | 'torpedo' | 'bomb', x: number, y: number, px: number, py: number, vx: number, vy: number,
 *   owner: Ship, damage: number, size: number, timer: number, throat: Throat | null,
 * }} Bullet
 *
 * The fading trace a laser shot leaves along its bent path; a new path starts each time it goes through a wormhole.
 * @typedef {{kind: 'laser', paths: Vec[][], timer: number}} LaserTrail
 *
 * @typedef {Bullet | LaserTrail} Projectile
 *
 * @typedef {'durability' | 'deflector' | 'bomb' | Weapon} CrateKind
 * @typedef {{
 *   x: number, y: number, vx: number, vy: number, w: number, h: number, kind: CrateKind, bob: number, dead: boolean, throat: Throat | null,
 * }} Crate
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
 * The whole game. Core functions update it in place; ui reads it. time counts 60 Hz frames since the start far from any
 * mass; shipTime counts the frames the player's own clock has ticked, slowed by gravity and speed.
 * @typedef {{
 *   rng: Rng, difficulty: Difficulty, view: View, camera: Vec, time: number, shipTime: number,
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
 * A Kepler orbit worked out from position and velocity: distances in px, period in frames, and for an escape the speed
 * left over far away. apoapsisPoint is null for an escape.
 * @typedef {{
 *   bound: boolean, eccentricity: number, periapsis: number, apoapsis: number, period: number, excessSpeed: number,
 *   periapsisPoint: Vec, apoapsisPoint: Vec | null,
 * }} Conic
 *
 * The player's situation. distance is to the named place in px; unitSize is px per unit (an AU, or rs near a black hole).
 * twr is engine thrust over local gravity; the trajectory is the free fall with engines off, how it ends and after how many frames.
 * @typedef {{
 *   location: string, kind: string, sector: Vec, distance: number, unit: 'AU' | 'rs', unitSize: number,
 *   pull: number, twr: number, orbit: Conic | null, hullKelvin: number, tidalStress: number,
 *   clockRate: number, blueshift: number, shipTime: number, universeTime: number, blackHole: BlackHole | null,
 *   trajectory: Vec[], trajectoryEnd: 'coast' | 'horizon' | 'impact' | 'wormhole', trajectoryFrames: number,
 * }} Nav
 *
 * A soft patch of the distant sky, placed by fractions of the screen along and across the galactic band.
 * @typedef {{along: number, across: number, size: number, color: string}} SkyCloud
 *
 * The distant sky: the galactic band at angle, its glow, dust, nebulae and stars, and far galaxies placed by screen fraction.
 * @typedef {{
 *   angle: number, clouds: SkyCloud[], lanes: SkyCloud[], nebulae: SkyCloud[], stars: SkyCloud[],
 *   galaxies: {x: number, y: number, size: number, tilt: number, flatten: number, color: string}[],
 * }} Sky
 *
 * The HUD text core hands to ui; status is null when no effect is active. Fractions drive the gauges.
 * @typedef {{
 *   health: string, fuel: string, healthFraction: number, fuelFraction: number, speed: string, weapons: string,
 *   bombs: string, status: string | null, score: string, highScore: string,
 *   location: string, kind: string, sector: string, range: string, twr: string, orbit: string, hull: string,
 *   shipClock: string, universeClock: string, clockRate: string, warnings: string[],
 * }} HudView
 *
 * A dot on the radar, as an offset from the player in world units.
 * @typedef {{kind: 'blackHole' | 'star' | 'planet' | 'wormhole' | 'asteroid' | 'crate' | 'enemy', dx: number, dy: number, color: string}} Blip
 *
 * Which touch controls to show, and what the toggle button says.
 * @typedef {{sticks: boolean, actions: boolean, label: string}} TouchLayout
 */

export {};
