const MS_PER_S = 1000;

/** How much early a display's refresh may come and still count: its timestamps wobble and round. */
const EARLY_SLACK_MS = 2;
/** The resolution of those timestamps, so a whole number of intervals is not read as one short. */
const TIMESTAMP_STEP_MS = 0.1;

/**
 * Paces drawing at `fps` over a display's own refreshes. Returns the mark to pass as `last` next
 * time when a frame is due at `now`, or null when it is too soon. The mark keeps the cap's phase
 * rather than the frame's own time, so a 144 Hz display lands on 60 instead of 48, and a refresh
 * a hair early is drawn rather than left for the next one, a whole refresh later.
 */
export function frameDue(now: number, last: number, fps: number): number | null {
  const interval = MS_PER_S / fps;
  const since = now - last;
  if (since < interval - EARLY_SLACK_MS) return null;
  return last + Math.max(1, Math.floor((since + TIMESTAMP_STEP_MS) / interval)) * interval;
}
