import type { WebGLProgram, WebGLRenderer } from "three";

/** What this module drives of a renderer: `WebGLRenderer` satisfies it structurally. */
type Renderer = Pick<WebGLRenderer, "render" | "compile" | "getContext"> & {
  info: { programs: WebGLProgram[] | null };
};

const PARALLEL_COMPILE = "KHR_parallel_shader_compile";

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
 *
 * Returns a check for the frames that follow: whether they can all be drawn with at no wait.
 */
export function compileDraws(gl: Renderer, draw: () => void): () => boolean {
  const render = gl.render;
  gl.render = (scene, camera) => {
    gl.compile(scene, camera);
  };
  try {
    draw();
  } finally {
    gl.render = render;
  }
  const context = gl.getContext() as WebGL2RenderingContext;
  return context.getExtension(PARALLEL_COMPILE)
    ? () => (gl.info.programs ?? []).every((program) => (program as LinkingProgram).isReady())
    : fencePassed(context);
}

/**
 * Whether the driver has got past everything asked of it so far, for a browser that cannot tell
 * when a program is linked (Firefox): it works through its commands in order, so a fence set
 * behind the compiles is reached once they are done, and asking after it waits for nothing. A
 * lost context has no answer to give, and counts as past it.
 */
function fencePassed(context: WebGL2RenderingContext): () => boolean {
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return () => true;
  context.flush();
  let passed = false;
  return () => {
    if (passed) return true;
    if (context.getSyncParameter(fence, context.SYNC_STATUS) === context.UNSIGNALED) return false;
    context.deleteSync(fence);
    passed = true;
    return true;
  };
}

/** The longest a new look keeps the last picture up: past it, a slow network or driver shows. */
const HOLD_MAX_MS = 4_000;
/** Frames without a load in flight before the models count as in: React mounts them a beat later. */
const SETTLED_FRAMES = 3;

/** What {@link createHold}'s check reads of the frame it is asked about. */
export interface HeldFrame {
  gl: Renderer;
  /** Names what the scene is drawn as; another name means other shaders. */
  look: string;
  /** Whether any model is still on its way. */
  loading: boolean;
  /** `performance.now()`. */
  now: number;
  /** Draws the frame, as the caller will once it is let through. */
  draw: () => void;
}

/**
 * A check for each frame of a scene that changes looks (a match loading, then turning to night):
 * true while the frame should be left out, which keeps the last picture on the canvas. A new look
 * waits for its models, then for its shaders through {@link compileDraws}, and never for longer
 * than {@link HOLD_MAX_MS}. The page answers all along, where drawing at once froze it.
 */
export function createHold(): (frame: HeldFrame) => boolean {
  let current: string | null = null;
  let since = 0;
  let settled = 0;
  let stage: "loading" | "compiling" | "open" = "open";
  let ready = () => true;
  return ({ gl, look, loading, now, draw }) => {
    if (look !== current) {
      current = look;
      since = now;
      settled = 0;
      stage = "loading";
    }
    if (stage === "open") return false;
    if (now - since >= HOLD_MAX_MS) {
      stage = "open";
      return false;
    }
    if (stage === "loading") {
      settled = loading ? 0 : settled + 1;
      if (settled < SETTLED_FRAMES) return true;
      ready = compileDraws(gl, draw);
      stage = "compiling";
      return true;
    }
    if (!ready()) return true;
    stage = "open";
    return false;
  };
}
