// Frame scheduling: requestAnimationFrame, with a timer fallback for when the browser throttles animation frames.

const FALLBACK_MS = 22;

/**
 * Calls onFrame once with a timestamp in milliseconds, from whichever fires first.
 * @param {(timestamp: number) => void} onFrame
 * @returns {() => void} cancels the pending frame
 */
export function requestFrame(onFrame) {
    let done = false;
    const run = (/** @type {number} */ timestamp) => {
        if (!done) {
            done = true;
            cancel();
            onFrame(timestamp);
        }
    };
    const frameId = requestAnimationFrame(run);
    const timerId = setTimeout(() => run(performance.now()), FALLBACK_MS);
    const cancel = () => {
        cancelAnimationFrame(frameId);
        clearTimeout(timerId);
    };
    return () => {
        done = true;
        cancel();
    };
}
