// Master caution and warning: what is wrong, ranked, with a tone that repeats for warnings until the pilot acknowledges.

import {playSound} from './effects.js';
import {TIDAL_TOLERANCE} from './hazards.js';
import {HULL_MELTING_K} from './sectors.js';

/**
 * @typedef {import('../types.js').Game} Game
 * @typedef {import('../types.js').Nav} Nav
 * @typedef {import('../types.js').Alarm} Alarm
 */

const FRAMES_PER_SECOND = 60;
/** Warn about a coast path that hits something only when the impact is this many frames away or less. */
const IMPACT_WARNING_FRAMES = 120;
const HOT_HULL = 0.9;
const WARM_HULL = 0.8;
const SLOW_CLOCK = 0.97;
const LOW_HULL = 0.3;
const FAILED_SYSTEM = 0.25;
const WARNING_REPEAT = 60;

/**
 * Everything the pilot should know about right now, most urgent first: warnings before cautions. A spectator, whom
 * nothing can hurt, gets none.
 * @param {Game} game
 * @param {Nav} nav
 * @returns {Alarm[]}
 */
export function alarmList(game, nav) {
    const ship = game.ships[0];
    if (game.difficulty.spectator) {
        return [];
    }
    /** @type {Alarm[]} */
    const list = [];
    const warn = (/** @type {string} */ id, /** @type {string} */ text) => list.push({id, level: 'warning', text});
    const caution = (/** @type {string} */ id, /** @type {string} */ text) => list.push({id, level: 'caution', text});

    if (nav.trajectoryEnd === 'horizon') {
        warn('horizon', 'COAST PATH CROSSES THE EVENT HORIZON');
    } else if (nav.trajectoryEnd === 'impact' && nav.trajectoryFrames <= IMPACT_WARNING_FRAMES) {
        warn('impact', `IMPACT IN ${(nav.trajectoryFrames / FRAMES_PER_SECOND).toFixed(1)} s WITH ENGINES OFF`);
    }
    if (nav.hullKelvin > HULL_MELTING_K * HOT_HULL) {
        warn('heat', `HULL ${Math.round(nav.hullKelvin)} K OF ${HULL_MELTING_K} K LIMIT`);
    }
    if (nav.tidalStress > TIDAL_TOLERANCE * 0.8) {
        warn('tides', `TIDAL STRESS ${Math.round((nav.tidalStress / TIDAL_TOLERANCE) * 100)}% OF HULL LIMIT`);
    }
    if (ship.hp > 0 && ship.hp / ship.maxHp < LOW_HULL) {
        warn('hull', `HULL INTEGRITY ${Math.max(0, Math.round((ship.hp / ship.maxHp) * 100))}%`);
    }
    if (nav.twr < 1) {
        caution('twr', `ENGINES CANNOT HOLD POSITION, TWR ${nav.twr.toFixed(2)}`);
    }
    if (nav.hullKelvin <= HULL_MELTING_K * HOT_HULL && nav.equilibriumKelvin > HULL_MELTING_K * WARM_HULL) {
        caution('heating', `HULL HEADING FOR ${Math.round(nav.equilibriumKelvin)} K`);
    }
    if (nav.tidalStress > TIDAL_TOLERANCE / 2 && nav.tidalStress <= TIDAL_TOLERANCE * 0.8) {
        caution('tides-rising', `TIDAL STRESS ${Math.round((nav.tidalStress / TIDAL_TOLERANCE) * 100)}% OF HULL LIMIT`);
    }
    for (const [name, label] of /** @type {const} */ ([
        ['engine', 'ENGINE'],
        ['sensors', 'SENSORS'],
        ['radiators', 'RADIATORS'],
        ['reactor', 'REACTOR'],
        ['weapons', 'WEAPONS'],
    ])) {
        if (ship.systems[name] < FAILED_SYSTEM) {
            caution(`system-${name}`, `${label} FAILING, ${Math.round(ship.systems[name] * 100)}%`);
        }
    }
    if (nav.clockRate < SLOW_CLOCK) {
        caution('dilation', `TIME DILATION, CLOCK AT ${Math.round(nav.clockRate * 100)}%`);
    }
    return list;
}

/**
 * Keeps the acknowledged set in step with what is still active and acknowledges everything on ack. A caution sounds
 * once when it appears; a warning sounds every second until acknowledged.
 * @param {Game} game
 * @param {Alarm[]} alarms
 * @param {boolean} ack
 * @param {number} dt
 */
export function updateAlarms(game, alarms, ack, dt) {
    const ids = alarms.map((a) => a.id);
    const fresh = alarms.filter((a) => !game.alarmIds.includes(a.id));
    game.alarmIds = ids;
    game.acknowledged = ack ? ids : game.acknowledged.filter((id) => ids.includes(id));
    game.alarmTimer = Math.max(0, game.alarmTimer - dt);
    const loud = alarms.filter((a) => !game.acknowledged.includes(a.id));
    if (loud.some((a) => a.level === 'warning') && game.alarmTimer <= 0) {
        playSound(game, 'alarm', 'warning');
        game.alarmTimer = WARNING_REPEAT;
    } else if (fresh.some((a) => a.level === 'caution' && loud.includes(a))) {
        playSound(game, 'alarm', 'caution');
    }
}

/**
 * Whether every active alarm has been acknowledged.
 * @param {Game} game
 * @param {Alarm[]} alarms
 */
export function allAcknowledged(game, alarms) {
    return alarms.every((a) => game.acknowledged.includes(a.id));
}
