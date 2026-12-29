import assert from "node:assert/strict";
import { test } from "node:test";
import { frameDue } from "../packages/client/src/ui/stagePace.ts";

const SECONDS = 20;

/** The gaps between drawn frames on a display of `hz`, with the 0.1 ms timestamps browsers give. */
function drawnGaps(hz, fps) {
  const drawn = [];
  let last = 0;
  for (let refresh = 1; refresh <= hz * SECONDS; refresh++) {
    const now = Math.round((refresh * 10_000) / hz) / 10;
    const mark = frameDue(now, last, fps);
    if (mark === null) continue;
    last = mark;
    drawn.push(now);
  }
  return drawn.slice(1).map((at, index) => at - drawn[index]);
}

test("a 60 Hz display at 60 fps draws every refresh, rounded timestamps or not", () => {
  for (const hz of [59.94, 60]) {
    const gaps = drawnGaps(hz, 60);
    assert.ok(Math.max(...gaps) < 17, `${hz} Hz: longest gap ${Math.max(...gaps)}`);
  }
});

test("a 60 Hz display at 30 fps draws every other refresh", () => {
  const gaps = drawnGaps(60, 30);
  assert.ok(Math.min(...gaps) > 33 && Math.max(...gaps) < 34);
});

test("a faster display keeps the cap's rate without two frames in a burst", () => {
  for (const hz of [75, 120, 144, 165, 240]) {
    const gaps = drawnGaps(hz, 60);
    const rate = gaps.length / SECONDS;
    assert.ok(Math.abs(rate - 60) < 0.5, `${hz} Hz: ${rate} fps`);
    assert.ok(Math.min(...gaps) > 12, `${hz} Hz: shortest gap ${Math.min(...gaps)}`);
  }
});

test("after a stall one frame is due, not a backlog of them", () => {
  const mark = frameDue(5_000, 0, 60);
  assert.notEqual(mark, null);
  assert.equal(frameDue(5_001, mark, 60), null);
});
