/** CORE SETUP & SHARED GLOBALS */
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const mmCanvas = document.getElementById('minimapCanvas');
const mmCtx = mmCanvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Safe storage wrapper protecting against SecurityError on file:/// or disabled storage
const storage = {
    _data: {},
    getItem(key) {
        try {
            return window.localStorage ? window.localStorage.getItem(key) : (this._data[key] || null);
        } catch (e) {
            return this._data[key] !== undefined ? this._data[key] : null;
        }
    },
    setItem(key, val) {
        try {
            if (window.localStorage) window.localStorage.setItem(key, String(val));
        } catch (e) {
            this._data[key] = String(val);
        }
    }
};

const TILE_SIZE = 40, SECTOR_SIZE = 2400;
const GRAVITY = 0, FRICTION = 0.85; // Zero gravity for space feel
let score = 0;
let highScore = parseInt(storage.getItem('spaceboy_highscore') || '0', 10);
let camera = { x: 0, y: 0 };
let screenShake = 0;
let gameScale = 1;
let gameActive = false; // Prevents loop running until 'Start'
let gamePaused = false;
let currentDifficulty = 'medium';
let maxEnemies = 8;
let spawnIntervalMs = 3500;
let initialEnemies = 5;

// Continuous Combat & Ambient Spawning
let enemiesKilledTotal = 0;
let enemySpawnAccumulator = 0;
let crateAccumulator = 0;

// Infinite Universe & Environment shared pools
let map = []; // Legacy compatibility
let stars = [];
let debris = [];
let parallaxStarsDeep = [];
let parallaxStarsMid = [];
let touchCleanMode = false;
let entities = [];
let particles = [];
let bullets = [];
let crates = [];
let floatingTexts = [];
let wormholes = [];
let blackHoles = [];
let celestialBodies = [];
let asteroids = [];
let destroyedAsteroids = new Set();
let loadedSectors = new Map();

let keys = { 
    a: false, d: false, w: false, s: false, 
    space: false, enter: false, j: false, k: false,
    q: false, f: false, e: false, x: false, 
    1: false, 2: false, p: false, shift: false 
};
let justPressed = {
    space: false, enter: false, j: false, k: false,
    q: false, f: false, e: false, x: false,
    1: false, 2: false
};
let arrowKeys = { up: false, down: false, left: false, right: false };
let mouse = { x: 0, y: 0, down: false };
let mouseMoved = false;
let lastMouseMoveTime = 0;
let isTouchUI = () => document.getElementById('touch-joystick') && document.getElementById('touch-joystick').style.display !== 'none';
let touchJoystick = { active: false, x: 0, y: 0 };
let touchAimJoystick = { active: false, x: 0, y: 0 };

let lastFrameTime = 0;
let radarSweepAngle = 0;

function updateScale() {
    gameScale = Math.max(0.4, Math.min(1, window.innerWidth / 1280));
}

function addFloatingText(x, y, text, color = '#f1c40f', size = 14) {
    floatingTexts.push({
        x, y, text, color, size,
        vy: -1.2,
        life: 50,
        maxLife: 50
    });
}