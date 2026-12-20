import type { Timeline } from "./timeline.ts";

// Rebuild only at actual changes to the caster population. Quantization
// lets the shadow dissolve in steps without a second scene draw every frame.
export function shadowKey(timeline: Timeline, dates: readonly number[]) {
  return dates.map((year) => Math.round(timeline.weightAt(year) * 4)).join("");
}

export function createShadows(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  count: number,
  dates: readonly number[],
) {
  const resolution = 1536;
  gl.activeTexture(gl.TEXTURE1);
  const depth = gl.createTexture();
  const target = gl.createFramebuffer();
  if (!depth || !target) throw Error("Shadow allocation failed");
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, resolution, resolution);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error("Incomplete shadow map");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
  const events = gl.getUniformLocation(program, "events[0]");
  const size = gl.getUniformLocation(program, "shadowResolution");
  let previous: string | undefined;
  return (timeline: Timeline) => {
    const key = shadowKey(timeline, dates);
    if (previous === key) return;
    previous = key;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, resolution, resolution);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1f(size, resolution);
    gl.uniform4fv(events, timeline.weights);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  };
}
