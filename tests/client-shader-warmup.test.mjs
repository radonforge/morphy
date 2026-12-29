import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compileDraws,
  createHold,
  programsReady,
} from "../packages/client/src/game/shaderWarmup.ts";

function fakeRenderer(programs = []) {
  const calls = [];
  const gl = {
    calls,
    target: null,
    info: { programs },
    render: (scene) => calls.push(["render", scene, gl.target]),
    compile: (scene) => calls.push(["compile", scene, gl.target]),
  };
  return gl;
}

test("every draw of a frame is compiled, for the target it would have drawn to", () => {
  const gl = fakeRenderer();
  compileDraws(gl, () => {
    gl.target = "buffer";
    gl.render("world");
    gl.target = null;
    gl.render("post pass");
  });
  assert.deepEqual(gl.calls, [
    ["compile", "world", "buffer"],
    ["compile", "post pass", null],
  ]);
});

test("the renderer draws again afterwards, even when the frame throws", () => {
  const gl = fakeRenderer();
  const { render } = gl;
  compileDraws(gl, () => {});
  assert.equal(gl.render, render);
  assert.throws(() =>
    compileDraws(gl, () => {
      throw new Error("lost context");
    }),
  );
  assert.equal(gl.render, render);
});

test("the programs are ready only once the last of them is", () => {
  const linking = { isReady: () => false };
  const linked = { isReady: () => true };
  assert.equal(programsReady(fakeRenderer([linked, linking])), false);
  assert.equal(programsReady(fakeRenderer([linked, linked])), true);
  assert.equal(programsReady(fakeRenderer(null)), true);
});

const SETTLED_FRAMES = 3;
const HOLD_MAX_MS = 4_000;

/** A hold asked frame by frame, 16 ms apart, over a renderer whose one program links on demand. */
function heldScene() {
  const program = { ready: false, isReady: () => program.ready };
  const gl = fakeRenderer([program]);
  const holds = createHold();
  let now = 1_000;
  const frame = (look, loading = false) => {
    now += 16;
    return holds({ gl, look, loading, now, draw: () => gl.render(look) });
  };
  return { gl, program, frame, wait: (ms) => (now += ms) };
}

test("a new look is held through its models, then its shaders, compiled once", () => {
  const { gl, program, frame } = heldScene();
  for (let i = 0; i < 10; i++) assert.equal(frame("day", true), true);
  assert.deepEqual(gl.calls, []);
  for (let i = 0; i < SETTLED_FRAMES + 5; i++) assert.equal(frame("day"), true);
  assert.deepEqual(gl.calls, [["compile", "day", null]]);
  program.ready = true;
  assert.equal(frame("day"), false);
  program.ready = false;
  assert.equal(frame("day", true), false);
});

test("a load that starts as the last one ends keeps the look held", () => {
  const { gl, frame } = heldScene();
  frame("day", true);
  frame("day");
  frame("day", true);
  for (let i = 1; i < SETTLED_FRAMES; i++) frame("day");
  assert.deepEqual(gl.calls, []);
});

test("turning to night holds again, day having been let through", () => {
  const { gl, program, frame } = heldScene();
  program.ready = true;
  while (frame("day"));
  assert.equal(frame("night"), true);
  while (frame("night"));
  assert.deepEqual(
    gl.calls.map(([call, look]) => `${call} ${look}`),
    ["compile day", "compile night"],
  );
});

test("nothing is held past the limit, neither a load nor a shader that never ends", () => {
  const { frame, wait } = heldScene();
  assert.equal(frame("day", true), true);
  wait(HOLD_MAX_MS);
  assert.equal(frame("day", true), false);
  for (let i = 0; i <= SETTLED_FRAMES; i++) assert.equal(frame("night"), true);
  wait(HOLD_MAX_MS);
  assert.equal(frame("night"), false);
});
