/**
 * "Time is running out" logic for the exam timer. Pure functions so the
 * threshold and the show-once behaviour can be tested without a browser.
 */

/** The warning starts when this fraction of the total time is left. */
export const WARNING_FRACTION = 1 / 5;

/**
 * True while the timer is in its last fifth. `totalSeconds` is the whole
 * quiz duration, or the per-question limit in per-question mode.
 */
export function isTimeLow(remainingSeconds: number, totalSeconds: number): boolean {
  if (!(totalSeconds > 0) || !(remainingSeconds > 0)) return false;
  return remainingSeconds <= totalSeconds * WARNING_FRACTION;
}

/** Human wording for the banner, e.g. "4 minutes", "1 minute", "45 seconds". */
export function describeTimeLeft(seconds: number): string {
  if (seconds < 60) {
    const s = Math.max(1, Math.round(seconds));
    return `${s} second${s === 1 ? "" : "s"}`;
  }
  const m = Math.max(1, Math.round(seconds / 60));
  return `${m} minute${m === 1 ? "" : "s"}`;
}

export interface WarningStep {
  /** Remember between calls: has the warning already been raised for this low period? */
  raised: boolean;
  action: "show" | "hide" | "none";
  message: string | null;
}

/**
 * Decides what the banner should do when the "low" state changes.
 *  - entering the last fifth shows it once;
 *  - staying low never re-shows it after the student dismisses it;
 *  - leaving the last fifth (e.g. the admin extended the time) clears it, so
 *    it can appear again if the student runs low a second time.
 */
export function stepTimeWarning(raised: boolean, low: boolean, remainingSeconds: number): WarningStep {
  if (!low) return { raised: false, action: raised ? "hide" : "none", message: null };
  if (raised) return { raised: true, action: "none", message: null };
  return { raised: true, action: "show", message: describeTimeLeft(remainingSeconds) };
}
