import type { WebGLProgram, WebGLRenderer } from "three";

/** What this module drives of a renderer: `WebGLRenderer` satisfies it structurally. */
type Renderer = Pick<WebGLRenderer, "render" | "compile"> & {
  info: { programs: WebGLProgram[] | null };
};

/** `isReady` is on every program three links, but missing from its types. */
type LinkingProgram = WebGLProgram & { isReady(): boolean };

/**
 * Runs `draw` with each scene it would render only compiled, so every shader the frame needs
 * starts compiling at once and nothing waits for any of them.
 *
 * Three asks for a program's errors the first time it draws with it, which blocks the page until
 * the driver has linked that one program. A first frame therefore compiled its shaders one after
 * another: 34 of them froze the menu for about 4 s on an M4 Pro whose shader cache was cold.
 *
 * Going through the real `draw` rather than a list of materials is what keeps this complete: a
 * post chain's own passes compile too, each for the render target it draws to, and the target is
 * part of a program's identity. Shadow depth shaders are the one thing it leaves out.
 */
export function compileDraws(gl: Renderer, draw: () => void): void {
  const render = gl.render;
  gl.render = (scene, camera) => {
    gl.compile(scene, camera);
  };
  try {
    draw();
  } finally {
    gl.render = render;
  }
}

/**
 * Whether every program started so far can be drawn with at no wait. Always true where the browser
 * cannot say (no `KHR_parallel_shader_compile`): the first draw then waits, as it always did, but
 * for programs that have all been compiling since {@link compileDraws}.
 */
export function programsReady(gl: Renderer): boolean {
  return (gl.info.programs ?? []).every((program) => (program as LinkingProgram).isReady());
}
