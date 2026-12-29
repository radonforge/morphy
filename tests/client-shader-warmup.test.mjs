import assert from "node:assert/strict";
import { test } from "node:test";
import { compileDraws, programsReady } from "../packages/client/src/game/shaderWarmup.ts";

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
