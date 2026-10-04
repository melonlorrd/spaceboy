/** INPUT HANDLING & UI TOGGLES (BULLETPROOF HYBRID: DESKTOP & MOBILE) */

// Helper to ensure canvas has focus for keyboard input without blurring active buttons
function ensureGameFocus() {
    let canvas = document.getElementById('gameCanvas');
    if (canvas && document.activeElement !== canvas && document.activeElement?.tagName !== 'BUTTON') {
        try { canvas.focus(); } catch (_) {}
    }
}

// 1. KEYBOARD CONTROLS (WASD, ARROW KEYS, DEDICATED ACTIONS)
function handleKeyDown(e) {
    let k = e.key ? e.key.toLowerCase() : '';
    let code = e.code || '';

    // Start Screen launch: ANY keypress starts the game!
    let loader = document.getElementById('loader-screen');
    if (loader && loader.style.display !== 'none' && !gameActive) {
        let diff = (k === '1' || code === 'Digit1') ? 'easy' : ((k === '3' || code === 'Digit3') ? 'hard' : 'medium');
        startGame(diff);
        e.preventDefault();
        return;
    }

    // Death Screen restart: R, Enter, Space
    let restartBtn = document.getElementById('restart-btn');
    if (restartBtn && restartBtn.style.display !== 'none') {
        if (k === 'r' || k === 'enter' || e.key === ' ' || code === 'Space') {
            location.reload();
            e.preventDefault();
            return;
        }
    }

    // Pause toggle: P or Escape
    if (k === 'p' || code === 'KeyP' || k === 'escape' || code === 'Escape') {
        togglePause();
        e.preventDefault();
        return;
    }

    // Audio toggle: M
    if (k === 'm' || code === 'KeyM') {
        let btn = document.getElementById('sound-toggle');
        if (btn) btn.click();
        e.preventDefault();
        return;
    }

    // Thruster Vector Movement (WASD + Arrows)
    let isMoveKey = false;
    if (k === 'w' || code === 'KeyW' || k === 'z' || code === 'KeyZ') { keys.w = true; isMoveKey = true; }
    if (k === 's' || code === 'KeyS') { keys.s = true; isMoveKey = true; }
    if (k === 'a' || code === 'KeyA') { keys.a = true; isMoveKey = true; }
    if (k === 'd' || code === 'KeyD') { keys.d = true; isMoveKey = true; }

    // Dedicated Arrow Keys (for movement AND dual-stick keyboard aiming!)
    if (k === 'arrowup' || code === 'ArrowUp') { keys.w = true; arrowKeys.up = true; isMoveKey = true; }
    if (k === 'arrowdown' || code === 'ArrowDown') { keys.s = true; arrowKeys.down = true; isMoveKey = true; }
    if (k === 'arrowleft' || code === 'ArrowLeft') { keys.a = true; arrowKeys.left = true; isMoveKey = true; }
    if (k === 'arrowright' || code === 'ArrowRight') { keys.d = true; arrowKeys.right = true; isMoveKey = true; }

    // Afterburner Boost: Shift
    if (k === 'shift' || code === 'ShiftLeft' || code === 'ShiftRight') {
        keys.shift = true;
    }

    // Fire / Shoot: Space, Enter, J, K
    if (e.key === ' ' || code === 'Space') {
        keys.space = true;
        justPressed.space = true;
        e.preventDefault();
    }
    if (k === 'enter' || code === 'Enter' || code === 'NumpadEnter') {
        keys.enter = true;
        justPressed.enter = true;
        e.preventDefault();
    }
    if (k === 'j' || code === 'KeyJ') { keys.j = true; justPressed.j = true; }
    if (k === 'k' || code === 'KeyK') { keys.k = true; justPressed.k = true; }

    // Weapon swap: Q, X, 1, 2
    if (k === 'q' || code === 'KeyQ' || k === 'x' || code === 'KeyX') {
        keys.q = true;
        justPressed.q = true;
    }
    if (k === '1' || code === 'Digit1' || code === 'Numpad1') {
        keys['1'] = true;
        justPressed['1'] = true;
    }
    if (k === '2' || code === 'Digit2' || code === 'Numpad2') {
        keys['2'] = true;
        justPressed['2'] = true;
    }

    // Deploy Demolition Bomb: F, E, B
    if (k === 'f' || code === 'KeyF' || k === 'e' || code === 'KeyE' || k === 'b' || code === 'KeyB') {
        keys.f = true;
        justPressed.f = true;
    }

    if (isMoveKey) e.preventDefault();
}

function handleKeyUp(e) {
    let k = e.key ? e.key.toLowerCase() : '';
    let code = e.code || '';

    // Thruster Vector Movement
    if (k === 'w' || code === 'KeyW' || k === 'z' || code === 'KeyZ') keys.w = false;
    if (k === 's' || code === 'KeyS') keys.s = false;
    if (k === 'a' || code === 'KeyA') keys.a = false;
    if (k === 'd' || code === 'KeyD') keys.d = false;

    // Dedicated Arrow Keys
    if (k === 'arrowup' || code === 'ArrowUp') { keys.w = false; arrowKeys.up = false; }
    if (k === 'arrowdown' || code === 'ArrowDown') { keys.s = false; arrowKeys.down = false; }
    if (k === 'arrowleft' || code === 'ArrowLeft') { keys.a = false; arrowKeys.left = false; }
    if (k === 'arrowright' || code === 'ArrowRight') { keys.d = false; arrowKeys.right = false; }

    // Afterburner Boost
    if (k === 'shift' || code === 'ShiftLeft' || code === 'ShiftRight') {
        keys.shift = false;
    }

    // Fire
    if (e.key === ' ' || code === 'Space') keys.space = false;
    if (k === 'enter' || code === 'Enter' || code === 'NumpadEnter') keys.enter = false;
    if (k === 'j' || code === 'KeyJ') keys.j = false;
    if (k === 'k' || code === 'KeyK') keys.k = false;

    // Weapon swap
    if (k === 'q' || code === 'KeyQ' || k === 'x' || code === 'KeyX') keys.q = false;
    if (k === '1' || code === 'Digit1' || code === 'Numpad1') keys['1'] = false;
    if (k === '2' || code === 'Digit2' || code === 'Numpad2') keys['2'] = false;

    // Bombs
    if (k === 'f' || code === 'KeyF' || k === 'e' || code === 'KeyE' || k === 'b' || code === 'KeyB') keys.f = false;
}

window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', handleKeyUp);

// 2. MOUSE AIM & SHOOT (DESKTOP)
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouseMoved = true;
    lastMouseMoveTime = Date.now();
});

// Helper to check if event target is an interactive UI control
function isUIElement(target) {
    if (!target) return false;
    if (typeof target.closest !== 'function') return false;
    return !!(
        target.closest('#top-left-controls') || 
        target.closest('#pause-overlay') || 
        target.closest('#loader-screen') || 
        target.closest('#mobile-actions') || 
        target.closest('#minimap-panel') ||
        target.closest('.ctrl-btn') || 
        target.closest('.mob-btn') ||
        target.tagName === 'BUTTON'
    );
}

window.addEventListener('mousedown', e => {
    if (isUIElement(e.target)) return;
    sounds.init();
    ensureGameFocus();
    if (e.button === 0) {
        mouse.down = true;
        justPressed.space = true;
    }
});

window.addEventListener('mouseup', e => {
    if (e.button === 0) mouse.down = false;
});

window.addEventListener('wheel', e => {
    let p = (typeof entities !== 'undefined' && entities[0]) ? entities[0] : null;
    if (p && p.isPlayer && p.swapCooldown <= 0) {
        p.weaponIndex = (p.weaponIndex + 1) % 2;
        if (!p.weapons[p.weaponIndex]) p.weaponIndex = (p.weaponIndex + 1) % 2;
        p.swapCooldown = 15;
        if (typeof updateUI === 'function') updateUI();
    }
}, { passive: true });

window.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('blur', () => {
    for (let k in keys) keys[k] = false;
    for (let k in arrowKeys) arrowKeys[k] = false;
    mouse.down = false;
    resetStick('left');
    resetStick('right');
});

// Canvas Focus on pointer interaction
const gameCanvas = document.getElementById('gameCanvas');
if (gameCanvas) {
    gameCanvas.addEventListener('pointerdown', () => ensureGameFocus());
}

// 3. BULLETPROOF MULTI-TOUCH VIRTUAL JOYSTICKS (MOBILE)
const joyBase = document.getElementById('touch-joystick');
const joyKnob = document.getElementById('touch-knob');
const aimJoyBase = document.getElementById('touch-aim-joystick');
const aimJoyKnob = document.getElementById('touch-aim-knob');

let joyPointerId = null, joyCenter = { x: 0, y: 0 };
let aimPointerId = null, aimJoyCenter = { x: 0, y: 0 };

function updateStickVisual(stick, dx, dy) {
    let knob = (stick === 'left') ? joyKnob : aimJoyKnob;
    if (knob) {
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
}

function handleStickMove(stick, clientX, clientY) {
    let maxDist = 44;
    let center = (stick === 'left') ? joyCenter : aimJoyCenter;
    let dx = clientX - center.x;
    let dy = clientY - center.y;
    let dist = Math.hypot(dx, dy);

    if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
    }

    updateStickVisual(stick, dx, dy);

    if (stick === 'left') {
        touchJoystick.x = dx / maxDist;
        touchJoystick.y = dy / maxDist;
        touchJoystick.active = (dist > 3);
    } else {
        touchAimJoystick.x = dx / maxDist;
        touchAimJoystick.y = dy / maxDist;
        touchAimJoystick.active = (dist > 5);
    }
}

function resetStick(stick) {
    if (stick === 'left') {
        joyPointerId = null;
        updateStickVisual('left', 0, 0);
        touchJoystick.x = 0;
        touchJoystick.y = 0;
        touchJoystick.active = false;
        if (joyBase) {
            if (touchCleanMode) {
                joyBase.style.display = 'none';
            } else {
                joyBase.style.left = '';
                joyBase.style.top = '';
                joyBase.style.bottom = '';
                joyBase.style.opacity = '1';
            }
        }
    } else if (stick === 'right') {
        aimPointerId = null;
        updateStickVisual('right', 0, 0);
        touchAimJoystick.x = 0;
        touchAimJoystick.y = 0;
        touchAimJoystick.active = false;
        if (aimJoyBase) {
            if (touchCleanMode) {
                aimJoyBase.style.display = 'none';
            } else {
                aimJoyBase.style.left = '';
                aimJoyBase.style.top = '';
                aimJoyBase.style.bottom = '';
                aimJoyBase.style.right = '';
                aimJoyBase.style.opacity = '1';
            }
        }
    }
}

window.addEventListener('pointerdown', e => {
    // Check if target is an interactive UI button or overlay - DO NOT intercept!
    if (isUIElement(e.target)) return;

    sounds.init();
    ensureGameFocus();

    let hasTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || 
                         window.matchMedia('(pointer: coarse)').matches;
    let isTouch = (e.pointerType === 'touch') || (!touchCleanMode && hasTouchDevice) || 
                  (joyBase && joyBase.style.display !== 'none');

    if (!isTouch && e.pointerType !== 'touch') {
        // Desktop mouse aim & fire
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouseMoved = true;
        lastMouseMoveTime = Date.now();
        if (e.button === 0) {
            mouse.down = true;
            justPressed.space = true;
        }
        return;
    }

    // Touch Zone Handling: Left half = Movement Stick, Right half = Aim/Fire Stick
    let isLeftZone = e.clientX < window.innerWidth * 0.5;

    if (isLeftZone && joyPointerId === null) {
        joyPointerId = e.pointerId;
        joyCenter = { x: e.clientX, y: e.clientY };
        if (joyBase) {
            let rect = joyBase.getBoundingClientRect();
            let bw = rect.width || 90;
            let bh = rect.height || 90;
            joyBase.style.left = `${e.clientX - bw / 2}px`;
            joyBase.style.top = `${e.clientY - bh / 2}px`;
            joyBase.style.bottom = 'auto';
            joyBase.style.opacity = '0.9';
            joyBase.style.display = 'block';
        }
        handleStickMove('left', e.clientX, e.clientY);
    } else if (!isLeftZone && aimPointerId === null) {
        aimPointerId = e.pointerId;
        aimJoyCenter = { x: e.clientX, y: e.clientY };
        if (aimJoyBase) {
            let rect = aimJoyBase.getBoundingClientRect();
            let bw = rect.width || 90;
            let bh = rect.height || 90;
            aimJoyBase.style.left = `${e.clientX - bw / 2}px`;
            aimJoyBase.style.top = `${e.clientY - bh / 2}px`;
            aimJoyBase.style.bottom = 'auto';
            aimJoyBase.style.right = 'auto';
            aimJoyBase.style.opacity = '0.9';
            aimJoyBase.style.display = 'block';
        }
        handleStickMove('right', e.clientX, e.clientY);
    }
});

window.addEventListener('pointermove', e => {
    if (e.pointerId === joyPointerId) {
        handleStickMove('left', e.clientX, e.clientY);
    } else if (e.pointerId === aimPointerId) {
        handleStickMove('right', e.clientX, e.clientY);
    } else if (e.pointerType !== 'touch') {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouseMoved = true;
        lastMouseMoveTime = Date.now();
    }
});

window.addEventListener('pointerup', e => {
    if (e.pointerId === joyPointerId) resetStick('left');
    if (e.pointerId === aimPointerId) resetStick('right');
    if (e.pointerType !== 'touch' && e.button === 0) mouse.down = false;
});

window.addEventListener('pointercancel', e => {
    if (e.pointerId === joyPointerId) resetStick('left');
    if (e.pointerId === aimPointerId) resetStick('right');
});

// UI Toggles & Actions
const touchToggleBtn = document.getElementById('touch-toggle');

function updateTouchToggleUI() {
    let hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || 
                   window.matchMedia('(pointer: coarse)').matches;
    let joy = document.getElementById('touch-joystick');
    let aimJoy = document.getElementById('touch-aim-joystick');
    let actions = document.getElementById('mobile-actions');

    if (!hasTouch && window.innerWidth > 1024) {
        // Desktop PC mode
        if (!touchCleanMode) {
            if (joy) joy.style.display = 'none';
            if (aimJoy) aimJoy.style.display = 'none';
            if (actions) actions.style.display = 'none';
            if (touchToggleBtn) touchToggleBtn.innerText = 'DESKTOP';
        } else {
            if (joy) joy.style.display = 'block';
            if (aimJoy) aimJoy.style.display = 'block';
            if (actions) actions.style.display = 'flex';
            if (touchToggleBtn) touchToggleBtn.innerText = 'TOUCH: ON';
        }
    } else {
        // Touchscreen / Mobile device
        if (touchCleanMode) {
            // Floating clean mode: sticks appear dynamically under thumbs
            if (joy) joy.style.display = 'none';
            if (aimJoy) aimJoy.style.display = 'none';
            if (actions) actions.style.display = 'flex';
            if (touchToggleBtn) touchToggleBtn.innerText = 'TOUCH: FLOAT';
        } else {
            // Fixed sticks visible
            if (joy) joy.style.display = 'block';
            if (aimJoy) aimJoy.style.display = 'block';
            if (actions) actions.style.display = 'flex';
            if (touchToggleBtn) touchToggleBtn.innerText = 'TOUCH: ON';
        }
    }
}

if (touchToggleBtn) {
    touchToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        touchCleanMode = !touchCleanMode;
        storage.setItem('spaceboy_touchClean', touchCleanMode ? 'true' : 'false');
        updateTouchToggleUI();
        ensureGameFocus();
    });
}

function initTouchDetection() {
    let hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || 
                   window.matchMedia('(pointer: coarse)').matches || (window.innerWidth <= 1024);
    let saved = storage.getItem('spaceboy_touchClean');
    if (saved !== null) {
        touchCleanMode = (saved === 'true');
    } else {
        // On desktop: default clean (no sticks). On mobile: default fixed sticks (not clean).
        touchCleanMode = !hasTouch;
    }
    updateTouchToggleUI();
}
initTouchDetection();

// Audio Toggle
const soundBtn = document.getElementById('sound-toggle');
if (soundBtn) {
    soundBtn.addEventListener('click', () => {
        sounds.init();
        let enabled = sounds.toggle();
        soundBtn.innerText = enabled ? 'AUDIO: ON' : 'AUDIO: MUTED';
        soundBtn.blur();
        ensureGameFocus();
    });
}

// Pause Toggles
const pauseBtn = document.getElementById('pause-toggle');
if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
        togglePause();
        pauseBtn.blur();
    });
}
const resumeBtn = document.getElementById('resume-btn');
if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
        togglePause();
        resumeBtn.blur();
        ensureGameFocus();
    });
}

// Mobile Quick Action Buttons (Immediate touch response)
const swpBtn = document.getElementById('swp-btn');
if (swpBtn) {
    const doSwap = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        sounds.init();
        justPressed.q = true;
        keys.q = true;
        let p = (typeof entities !== 'undefined' && entities[0]) ? entities[0] : null;
        if (p && p.isPlayer) {
            p.weaponIndex = (p.weaponIndex + 1) % 2;
            if (!p.weapons[p.weaponIndex]) p.weaponIndex = (p.weaponIndex + 1) % 2;
            p.swapCooldown = 15;
            if (typeof updateUI === 'function') updateUI();
        }
        setTimeout(() => keys.q = false, 150);
        ensureGameFocus();
    };
    swpBtn.addEventListener('pointerdown', doSwap);
    swpBtn.addEventListener('click', doSwap);
}

const bmbBtn = document.getElementById('bmb-btn');
if (bmbBtn) {
    const doBomb = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        sounds.init();
        justPressed.f = true;
        keys.f = true;
        setTimeout(() => keys.f = false, 150);
        ensureGameFocus();
    };
    bmbBtn.addEventListener('pointerdown', doBomb);
    bmbBtn.addEventListener('click', doBomb);
}

// Fullscreen
const fullscreenBtn = document.getElementById('fullscreen-toggle');
if (fullscreenBtn) {
    fullscreenBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => console.log(err));
        } else {
            document.exitFullscreen();
        }
        fullscreenBtn.blur();
        ensureGameFocus();
    });
}