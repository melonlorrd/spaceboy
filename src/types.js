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
 * @typedef {'peaceful' | 'easy' | 'medium' | 'hard'} DifficultyName
 *
 * How hard a game is. hostile is false for peaceful exploration with no enemies, and spectator makes the player a
 * ghost: no damage, no pull of gravity, free to fly through stars and black holes. Enemy hits on the player are scaled by
 * enemyDamage, their gunnery error by enemyAimError, how often they pull the trigger by enemyFireRate, and how far away
 * they notice the player by enemyAwareness;
 * hullRepair is the hull points per frame the player's damage control patches back.
 * @typedef {{
 *   hostile: boolean, spectator: boolean, maxEnemies: number, spawnIntervalMs: number, initialEnemies: number,
 *   enemyDamage: number, enemyAimError: number, enemyFireRate: number, enemyAwareness: number, hullRepair: number,
 * }} Difficulty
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
 * A black hole of mass solar masses with horizon rs = 2GM/c^2. spin is the signed dimensionless spin in (-1, 1). A black
 * hole in a binary moves on orbit around the pair's centre of mass at velocity (vx, vy); a lone one has no orbit.
 * photonSphere is 1.5 rs, shadowRadius (3 sqrt 3 / 2) rs, isco 3 rs; diskPeak is the hottest disk temperature in kelvin
 * and diskProfile the disk's colour as gradient stops from isco (0) to diskOuter (1).
 * @typedef {{
 *   name: string, x: number, y: number, vx: number, vy: number, orbit: Orbit | null, mass: number, mu: number, rs: number, spin: number,
 *   photonSphere: number, shadowRadius: number, isco: number, diskOuter: number, diskPeak: number, diskProfile: [number, string][],
 *   rotation: number, disk: DiskParcel[],
 * }} BlackHole
 *
 * How far an object is stretched towards a black hole, and in which direction.
 * @typedef {{ratio: number, angle: number}} Stretch
 *
 * Asteroid composition: C is dark carbonaceous rock, S grey-brown silicate and M shiny metal, which pays more.
 * @typedef {'C' | 'S' | 'M'} AsteroidKind
 *
 * An asteroid: temp is its surface temperature in kelvin, which melts and boils it near a star, and breakup how many
 * frames it has spent inside a Roche limit, pulling apart.
 *
 * @typedef {{
 *   id: string, kind: AsteroidKind, x: number, y: number, vx: number, vy: number, radius: number, angle: number, vRot: number,
 *   temp: number, breakup: number,
 *   hp: number, maxHp: number, dead: boolean, vertices: Vec[], craters: {x: number, y: number, r: number}[],
 *   stretch: Stretch | null, throat: Throat | null,
 * }} Asteroid
 *
 * @typedef {'pistol' | 'smg' | 'laser' | 'torpedo'} Weapon
 * @typedef {'grunt' | 'assault' | 'sniper'} AiClass
 *
 * The ship's subsystems, each from 1 (working) to 0 (wrecked).
 * @typedef {{engine: number, sensors: number, radiators: number, reactor: number, weapons: number}} Systems
 * @typedef {keyof Systems} SystemName
 *
 * How the engines are firing this frame, each as a fraction of full thrust: main pushes along the bow, reverse is the
 * nose thrusters braking, and lateral the side thrusters (positive pushes to the ship's right).
 * @typedef {{main: number, reverse: number, lateral: number}} Burn
 *
 * Where a ship was at universe time t, so sensors can show it where its light or radar echo left it.
 * @typedef {{t: number, x: number, y: number, vx: number, vy: number}} TrackPoint
 *
 * The player or an enemy mercenary. x and y are the top-left corner of a w by h box. fuel is reactor power for the
 * afterburner; temp is the hull temperature in kelvin; radiators says whether the radiator panels are deployed, and
 * laserLocked that the laser has overheated and waits for the hull to cool. holding is the flight computer's hold mode:
 * with no input it holds position against gravity instead of letting the engines rest and the ship coast.
 * hitArcs are the directions recent hits came from, shown on the HUD ring.
 * @typedef {{
 *   isPlayer: boolean, aiClass: AiClass, x: number, y: number, w: number, h: number, vx: number, vy: number,
 *   hp: number, maxHp: number, fuel: number, maxFuel: number, bombs: number,
 *   weapons: [Weapon | null, Weapon | null], weaponIndex: number,
 *   speedMod: number, preferDist: number, aggroRange: number, color: string,
 *   aimAngle: number, thrusting: boolean, boosting: boolean, burn: Burn, engineHeat: number,
 *   temp: number, radiators: boolean, holding: boolean, laserLocked: boolean, activeSensors: boolean, systems: Systems,
 *   beam: boolean, beamTimer: number, pdCooldown: number, hitArcs: {angle: number, life: number}[], track: TrackPoint[],
 *   deflector: boolean, deflectorTimer: number, flashTimer: number,
 *   fireCooldown: number, swapCooldown: number, bombCooldown: number,
 *   aiTimer: number, alertTimer: number, dodgeCooldown: number, wanderTimer: number, wanderAngle: number, stuckTimer: number,
 *   lastX: number, lastY: number, stretch: Stretch | null, throat: Throat | null,
 * }} Ship
 *
 * A blaster bolt (kind 'normal'), torpedo or bomb. A bolt is a packet of plasma that does the same damage whatever
 * its speed; a torpedo
 * steers towards target with the delta-v it has left in fuel.
 * @typedef {{
 *   kind: 'normal' | 'torpedo' | 'bomb', x: number, y: number, px: number, py: number, vx: number, vy: number,
 *   owner: Ship, damage: number, size: number, timer: number, throat: Throat | null,
 *   target: Ship | null, fuel: number,
 * }} Bullet
 *
 * One frame of a laser beam along its bent path; a new path starts each time it goes through a wormhole. hits are the
 * points where it burns something, and own is true for the player's beam.
 * @typedef {{kind: 'laser', paths: Vec[][], hits: Vec[], own: boolean, timer: number}} LaserTrail
 *
 * @typedef {Bullet | LaserTrail} Projectile
 *
 * @typedef {'durability' | 'deflector' | 'bomb' | Weapon} CrateKind
 * A cargo container drifting and tumbling: spin is its angle.
 * @typedef {{
 *   x: number, y: number, vx: number, vy: number, w: number, h: number, kind: CrateKind, spin: number, dead: boolean, throat: Throat | null,
 * }} Crate
 *
 * A short-lived visual effect. Sparks slow down and puffs keep their speed; exhaust and tracers streak from px,py to
 * x,y; a flash is an explosion's first light; fragments are hot debris cooling from temperature kelvin; gas is a
 * thinning cloud.
 * @typedef {{
 *   kind: 'spark' | 'puff' | 'exhaust' | 'tracer' | 'flash' | 'fragment' | 'gas', x: number, y: number, px: number, py: number,
 *   vx: number, vy: number, life: number, maxLife: number, size: number, color: string, temperature: number,
 * }} Particle
 *
 * @typedef {{x: number, y: number, vy: number, text: string, color: string, size: number, life: number, maxLife: number}} FloatingText
 *
 * Everything generated for one sector, so it can be removed again when the camera moves away.
 * @typedef {{key: string, sx: number, sy: number, stars: Speck[], bodies: Body[], blackHoles: BlackHole[], wormholes: Wormhole[], asteroids: Asteroid[]}} Sector
 *
 * @typedef {'shoot' | 'explosion' | 'hit' | 'deflect' | 'pickup' | 'wormholeEnter' | 'wormholeExit' | 'alarm' | 'contract'} SoundName
 *
 * A sound the game wants played; variant picks a weapon sound or a large explosion.
 * @typedef {{name: SoundName, variant: string}} SoundCue
 *
 * A job on offer: hunt (destroy count hostiles near the target), orbit (hold a bound orbit around it with apoapsis
 * inside limit for count seconds) or transit (go through the target wormhole, whose far mouth is at exitX, exitY).
 * deadline is in universe frames; progress counts towards count.
 * @typedef {{
 *   kind: 'hunt' | 'orbit' | 'transit', target: string, x: number, y: number, exitX: number, exitY: number,
 *   count: number, progress: number, reward: number, deadline: number, startKills: number, startTransits: number, limit: number,
 * }} Contract
 *
 * The contract board: the current job, and frames until the next is offered. result is the last outcome, shown briefly.
 * @typedef {{current: Contract | null, nextIn: number, result: string | null, resultTimer: number}} ContractBoard
 *
 * An alarm the pilot should know about. Warnings are red and repeat their tone until acknowledged; cautions are amber.
 * @typedef {{id: string, level: 'warning' | 'caution', text: string}} Alarm
 *
 * The whole game. Core functions update it in place; ui reads it. time counts universe frames, the clock of an observer
 * far from any mass; shipTime counts the frames the player's own clock has ticked, which is real time for the player.
 * @typedef {{
 *   rng: Rng, difficulty: Difficulty, view: View, camera: Vec, time: number, shipTime: number,
 *   shake: number, shakeOffset: Vec, radarSweep: number,
 *   score: number, highScore: number, kills: number, transits: number, spawnTimerMs: number, crateTimerMs: number,
 *   contracts: ContractBoard, alarmIds: string[], acknowledged: string[], alarmTimer: number,
 *   ships: Ship[], projectiles: Projectile[], particles: Particle[], crates: Crate[], texts: FloatingText[],
 *   stars: Speck[], parallaxDeep: Speck[], parallaxMid: Speck[], debris: Debris[],
 *   bodies: Body[], blackHoles: BlackHole[], wormholes: Wormhole[], asteroids: Asteroid[],
 *   destroyedAsteroids: Set<string>, sectors: Map<string, Sector>, sounds: SoundCue[],
 * }} Game
 *
 * @typedef {'up' | 'down' | 'left' | 'right' | 'aimUp' | 'aimDown' | 'aimLeft' | 'aimRight'
 *   | 'boost' | 'fire' | 'swap' | 'weapon1' | 'weapon2' | 'bomb' | 'radiators' | 'sensors' | 'hold' | 'ack' | 'pause' | 'mute'} Action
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
 *   radiators: boolean, sensors: boolean, hold: boolean, ack: boolean,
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
 * hullKelvin is the hull's temperature now and equilibriumKelvin where it is heading; oberth is how much more energy a
 * burn gains here than at the other end of the orbit, or 0 away from periapsis.
 * @typedef {{
 *   location: string, kind: string, sector: Vec, distance: number, unit: 'AU' | 'rs', unitSize: number,
 *   pull: number, twr: number, orbit: Conic | null, hullKelvin: number, equilibriumKelvin: number, oberth: number, tidalStress: number,
 *   clockRate: number, blueshift: number, shipTime: number, universeTime: number, blackHole: BlackHole | null,
 *   trajectory: Vec[], trajectoryEnd: 'coast' | 'horizon' | 'impact' | 'wormhole', trajectoryFrames: number,
 *   flyby: Flyby | null,
 * }} Nav
 *
 * A gravity assist the coast path is set up for: the moving body it swings past, where and how close it passes
 * (centre to centre), and how much faster (or, if negative, slower) the ship leaves than it arrived.
 * @typedef {{name: string, point: Vec, distance: number, radius: number, gain: number}} Flyby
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
 * What the player's guns see: the locked target with its range, closing speed (positive when closing) and time to
 * closest approach in frames; lead is where to aim to hit it; shotPath is where the current weapon's shot would go and
 * shotEnd how that path ends. prograde is the direction of travel, or null when still; thrust the engine push, or null.
 * @typedef {{
 *   target: Ship | null, range: number, closing: number, closestFrames: number, lead: Vec | null,
 *   shotPath: Vec[], shotEnd: 'clear' | 'impact' | 'horizon', prograde: number | null, speed: number, thrust: number | null,
 * }} Targeting
 *
 * One subsystem cell on the HUD.
 * @typedef {{name: string, state: 'ok' | 'caution' | 'fail'}} SystemCell
 *
 * How a gauge is coloured: normal, amber or red.
 * @typedef {'' | 'caution' | 'warning'} GaugeLevel
 *
 * The HUD text core hands to ui. A null field hides its row. Fractions drive the gauges: heatTarget is where the hull
 * temperature is heading. glitch (0 to 1) scrambles the display under radiation and jitter shakes it under tides.
 * @typedef {{
 *   hull: string, hullFraction: number, hullLevel: GaugeLevel, heat: string, heatFraction: number, heatTarget: number, heatLevel: GaugeLevel,
 *   deltaV: string, deltaVFraction: number, speed: string, weapons: string, bombs: string,
 *   radiators: string, sensors: string, flight: string, systems: SystemCell[], status: string | null, score: string, highScore: string,
 *   location: string, kind: string, sector: string, range: string, twr: string | null, orbit: string | null,
 *   oberth: string | null, flyby: string | null, shipClock: string | null, universeClock: string | null, clockRate: string | null, navSummary: string,
 *   contract: string | null, contractStatus: string | null,
 *   alarm: Alarm | null, alarmCount: string | null, acknowledged: boolean,
 *   target: {name: string, range: string, closing: string, closest: string, hull: number, hullLevel: GaugeLevel, signature: string} | null,
 *   glitch: number, jitter: Vec,
 * }} HudView
 *
 * A dot on the radar, as an offset from the player in world units, with its velocity for the leader line.
 * @typedef {{
 *   kind: 'blackHole' | 'star' | 'planet' | 'wormhole' | 'asteroid' | 'crate' | 'enemy', dx: number, dy: number, vx: number, vy: number, color: string,
 * }} Blip
 *
 * What the radar shows besides the blips: its range, whether it is transmitting, how far away the player can be seen,
 * and how noisy a damaged set is (0 is clean).
 * @typedef {{range: number, active: boolean, signature: number, noise: number}} SensorView
 *
 * One star's light at a point: which way it comes from, how bright it is (1 is the home star seen from the home
 * planet) and the star's temperature, which sets its colour.
 * @typedef {{angle: number, intensity: number, kelvin: number}} LightSource
 *
 * Starlight at a point: the direction to the brightest star, the total brightness, and the two brightest sources for
 * surfaces lit by more than one star. flux is the absorbed sum T^4 R^2 / 4 d^2 that sets the hull's temperature.
 * @typedef {{angle: number, intensity: number, flux: number, sources: LightSource[]}} Light
 *
 * Pixels for a canvas: width by height, four bytes per pixel.
 * @typedef {{width: number, height: number, data: Uint8ClampedArray}} Pixels
 *
 * A planet's surface maps, width by height texels over longitude and latitude: albedo as RGB, and one byte each for
 * how shiny it is (oceans and ice), what glows (city lights at night, lava always) and the cloud cover.
 * @typedef {{width: number, height: number, albedo: Uint8ClampedArray, shine: Uint8Array, glow: Uint8Array, clouds: Uint8Array}} PlanetSurface
 *
 * An asteroid's relief, size by size pixels: a unit surface normal (three floats), albedo as linear RGB (three floats),
 * coverage from 0 to 1 and how much of each pixel is a crack that glows when tides melt the rock.
 * @typedef {{size: number, normals: Float32Array, albedo: Float32Array, alpha: Float32Array, cracks: Float32Array}} Relief
 *
 * Which touch controls to show, and what the toggle button says.
 * @typedef {{sticks: boolean, actions: boolean, label: string}} TouchLayout
 */

export {};
