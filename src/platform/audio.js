// Procedural sound effects synthesised with the Web Audio API.

const MASTER_VOLUME = 0.3;
const NOISE_SECONDS = 2;

/**
 * One oscillator note: a frequency sweep and a gain envelope that fades to silence.
 * @typedef {{wave: OscillatorType, from: number, to: number | null, seconds: number, volume: number, delay?: number}} Note
 */

/**
 * The game's sounds. Nothing plays until init() runs inside a user gesture, as browsers require.
 * @returns {{init(): void, toggle(): boolean, play(name: string, variant: string): void}}
 */
export function createAudio() {
    /** @type {AudioContext | null} */
    let ctx = null;
    /** @type {AudioBuffer | null} */
    let noise = null;
    let enabled = true;

    return {
        init() {
            if (ctx) {
                return;
            }
            try {
                ctx = new AudioContext();
                noise = noiseBuffer(ctx);
            } catch (err) {
                console.warn('Web Audio not supported:', err);
            }
        },
        toggle() {
            enabled = !enabled;
            return enabled;
        },
        play(name, variant) {
            if (!enabled || !ctx) {
                return;
            }
            if (ctx.state === 'suspended') {
                ctx.resume();
            }
            if (name === 'explosion') {
                if (noise) {
                    playExplosion(ctx, noise, variant === 'large');
                }
                return;
            }
            for (const note of notesFor(name, variant)) {
                playNote(ctx, note);
            }
        },
    };
}

/**
 * @param {string} name
 * @param {string} variant
 * @returns {Note[]}
 */
function notesFor(name, variant) {
    switch (name) {
        case 'shoot':
            return [shootNote(variant)];
        case 'hit':
            return [{wave: 'sawtooth', from: 180, to: 50, seconds: 0.09, volume: 0.35}];
        case 'deflect':
            return [{wave: 'sine', from: 1200, to: 1800, seconds: 0.15, volume: 0.4}];
        case 'pickup':
            return [440, 660, 880].map((from, i) => ({wave: 'sine', from, to: null, seconds: 0.1, volume: 0.3, delay: i * 0.06}));
        case 'wormholeEnter':
            return [
                {wave: 'sawtooth', from: 320, to: 45, seconds: 0.35, volume: 0.5},
                {wave: 'sine', from: 90, to: 30, seconds: 0.4, volume: 0.7},
            ];
        case 'wormholeExit':
            return [{wave: 'sine', from: 100, to: 850, seconds: 0.22, volume: 0.45}];
        case 'alarm':
            return variant === 'warning'
                ? [
                      {wave: 'square', from: 880, to: null, seconds: 0.12, volume: 0.22},
                      {wave: 'square', from: 660, to: null, seconds: 0.12, volume: 0.22, delay: 0.16},
                  ]
                : [{wave: 'triangle', from: 520, to: null, seconds: 0.18, volume: 0.3}];
        case 'contract':
            return (variant === 'complete' ? [523, 659, 784] : [392, 330, 262]).map((from, i) => ({
                wave: 'sine',
                from,
                to: null,
                seconds: 0.14,
                volume: 0.3,
                delay: i * 0.1,
            }));
        default:
            throw new Error(`unknown sound "${name}"`);
    }
}

/**
 * @param {string} weapon
 * @returns {Note}
 */
function shootNote(weapon) {
    if (weapon === 'laser') {
        return {wave: 'sawtooth', from: 880, to: 110, seconds: 0.25, volume: 0.5};
    }
    if (weapon === 'torpedo') {
        return {wave: 'triangle', from: 150, to: 60, seconds: 0.3, volume: 0.7};
    }
    if (weapon === 'smg') {
        return {wave: 'square', from: 1300, to: 260, seconds: 0.08, volume: 0.22};
    }
    return {wave: 'sawtooth', from: 1600, to: 220, seconds: 0.14, volume: 0.3};
}

/**
 * @param {AudioContext} ctx
 * @param {Note} note
 */
function playNote(ctx, note) {
    const start = ctx.currentTime + (note.delay ?? 0);
    const end = start + note.seconds;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.wave;
    osc.frequency.setValueAtTime(note.from, start);
    if (note.to !== null) {
        osc.frequency.exponentialRampToValueAtTime(note.to, end);
    }
    gain.gain.setValueAtTime(MASTER_VOLUME * note.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end);
}

/**
 * Low-passed white noise whose cutoff falls away, like a blast dying out.
 * @param {AudioContext} ctx
 * @param {AudioBuffer} noise
 * @param {boolean} large
 */
function playExplosion(ctx, noise, large) {
    const now = ctx.currentTime;
    const seconds = large ? 0.8 : 0.4;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(large ? 400 : 800, now);
    filter.frequency.exponentialRampToValueAtTime(40, now + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(MASTER_VOLUME * (large ? 0.8 : 0.5), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + seconds);
}

/** @param {AudioContext} ctx */
function noiseBuffer(ctx) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return buffer;
}
