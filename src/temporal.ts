// Resolve colour and depth together. Reproject the previous raw frame
// so filtering never accumulates blur or requires a second colour copy.
export function temporalHistory(g: WebGL2RenderingContext, program: WebGLProgram) {
  const attach = (unit: number, filter: number, slot: number) => {
    g.activeTexture(g.TEXTURE0 + unit);
    const handle = g.createTexture();
    if (!handle) throw Error("Frame texture allocation failed");
    g.bindTexture(g.TEXTURE_2D, handle);
    for (const axis of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, axis, g.CLAMP_TO_EDGE);
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, param, filter);
    g.framebufferTexture2D(g.DRAW_FRAMEBUFFER, slot, g.TEXTURE_2D, handle, 0);
  };
  const targets = [0, 1].map((i) => {
    const target = g.createFramebuffer();
    if (!target) throw Error("Frame allocation failed");
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, target);
    attach(6 + i, g.LINEAR, g.COLOR_ATTACHMENT0);
    attach(8 + i, g.NEAREST, g.DEPTH_STENCIL_ATTACHMENT);
    return target;
  });
  g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
  const uniform = (name: string) => g.getUniformLocation(program, name);
  const current = uniform("currentDepth"),
    past = uniform("pastDepth"),
    weight = uniform("historyWeight");
  const basis = uniform("basis");
  const rotation = uniform("previousBasis"),
    offset = uniform("translation");
  const scene = uniform("scene"),
    history = uniform("history");
  let index = 0,
    valid = false,
    supported = true;
  let previous = { eye: 1.8, x: 0, z: 0, yaw: 0, pitch: 0, basis: new Float32Array(9) };
  return {
    get supported() {
      return supported;
    },
    reset() {
      valid = false;
    },
    resize(w: number, h: number) {
      valid = false;
      for (const unit of [6, 7]) {
        g.activeTexture(g.TEXTURE0 + unit);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGB8, w, h, 0, g.RGB, g.UNSIGNED_BYTE, null);
        g.activeTexture(g.TEXTURE0 + unit + 2);

        g.texImage2D(
          g.TEXTURE_2D,
          0,
          g.DEPTH24_STENCIL8,
          w,
          h,
          0,
          g.DEPTH_STENCIL,
          g.UNSIGNED_INT_24_8,
          null,
        );
      }
    },
    resolve(w: number, h: number, pose: typeof previous, enabled: boolean) {
      const dx = pose.x - previous.x,
        dz = pose.z - previous.z;
      const cut =
        Math.hypot(dx, dz) > 1 ||
        Math.hypot(pose.yaw - previous.yaw, pose.pitch - previous.pitch) > 0.2;
      g.uniform1i(scene, 6 + index);
      g.uniform1i(history, 7 - index);
      g.uniform1i(current, 8 + index);
      g.uniform1i(past, 9 - index);
      if (enabled && supported) {
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, targets[index]);
        const mask = g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT;
        g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, mask, g.NEAREST);
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
        // Some default framebuffers cannot resolve matching colour and depth.
        if (!valid && g.getError() !== g.NO_ERROR) supported = false;
      }
      if (!enabled || !supported) {
        g.activeTexture(g.TEXTURE6 + index);
        g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
      }
      g.uniform1f(weight, valid && supported && enabled && !cut ? 0.45 : 0);
      g.uniformMatrix3fv(basis, false, pose.basis);
      g.uniformMatrix3fv(rotation, false, previous.basis);
      g.uniform3f(offset, dx, pose.eye - previous.eye, dz);
      g.drawArrays(g.TRIANGLES, 0, 3);
      valid = enabled && supported;
      if (valid) {
        index = 1 - index;
        previous = pose;
      }
    },
  };
}
