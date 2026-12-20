// Resolve depth alongside the existing colour copy. Keep both depth frames
// to keep newly revealed surfaces from inheriting the foreground object's colour.
export function temporalHistory(g: WebGL2RenderingContext, program: WebGLProgram) {
  const target = g.createFramebuffer();
  const texture = (unit: number, filter: number) => {
    g.activeTexture(g.TEXTURE0 + unit);
    const handle = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, handle);
    for (const axis of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, axis, g.CLAMP_TO_EDGE);
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, param, filter);
    return handle;
  };
  const depth = [texture(7, g.NEAREST), texture(8, g.NEAREST)];
  texture(9, g.LINEAR);
  const uniform = (name: string) => g.getUniformLocation(program, name);
  const current = uniform("currentDepth"),
    past = uniform("pastDepth"),
    weight = uniform("historyWeight");
  const basis = uniform("basis");
  const rotation = uniform("previousBasis"),
    offset = uniform("translation");
  g.uniform1i(uniform("history"), 9);
  let index = 0,
    valid = false,
    supported = !!target;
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
      for (const unit of [7, 8]) {
        g.activeTexture(g.TEXTURE0 + unit);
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
      g.activeTexture(g.TEXTURE9);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, w, h, 0, g.RGB, g.UNSIGNED_BYTE, null);
    },
    resolve(w: number, h: number, pose: typeof previous, enabled: boolean) {
      const dx = pose.x - previous.x,
        dz = pose.z - previous.z;
      const cut =
        Math.hypot(dx, dz) > 1 ||
        Math.hypot(pose.yaw - previous.yaw, pose.pitch - previous.pitch) > 0.2;
      g.uniform1i(current, 7 + index);
      g.uniform1i(past, 8 - index);
      if (enabled && supported) {
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, target);
        g.framebufferTexture2D(
          g.DRAW_FRAMEBUFFER,
          g.DEPTH_STENCIL_ATTACHMENT,
          g.TEXTURE_2D,
          depth[index],
          0,
        );
        g.drawBuffers([g.NONE]);
        g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.DEPTH_BUFFER_BIT, g.NEAREST);
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
        // Some drivers cannot resolve the default depth buffer. Keep spatial AA there.
        if (!valid && g.getError() !== g.NO_ERROR) supported = false;
      }
      g.uniform1f(weight, valid && supported && enabled && !cut ? 0.58 : 0);
      g.uniformMatrix3fv(basis, false, pose.basis);
      g.uniformMatrix3fv(rotation, false, previous.basis);
      g.uniform3f(offset, dx, pose.eye - previous.eye, dz);
      g.drawArrays(g.TRIANGLES, 0, 3);
      valid = enabled && supported;
      if (valid) {
        g.activeTexture(g.TEXTURE9);
        g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
        index = 1 - index;
        previous = pose;
      }
    },
  };
}
