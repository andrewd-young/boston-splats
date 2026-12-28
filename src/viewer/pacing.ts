// Hold every frame for the same number of screen refreshes. A view that takes
// one and a half refreshes would otherwise alternate between one and two, and
// a steady walk would lurch between half and double speed.
const slowest = 34, // ms. Below 30 FPS, show each frame as soon as it is ready.
  batch = 40,
  patience = 120;

export function pacing() {
  let hold = 1,
    last: number | undefined,
    previous: number | undefined,
    ready: boolean | undefined,
    late = 0,
    early = 0,
    frames = 0,
    trial = patience,
    attempt = false;
  let refresh = Infinity;
  const intervals: number[] = [];
  function change(next: number) {
    hold = next;
    late = early = frames = 0;
  }
  return {
    reset() {
      last = previous = ready = undefined;
    },
    // Call on every refresh. finished tells whether the GPU has completed the
    // last frame. The result is whether to draw a new one now.
    due(time: number, finished: () => boolean) {
      if (previous !== undefined && time - previous > 3) {
        intervals.push(time - previous);
        if (intervals.length === patience) {
          // Skip a few of the shortest, which can be timer noise.
          refresh = intervals.sort((a, b) => a - b)[6];
          intervals.length = 0;
          // A window can move to a slower display without losing visibility.
          if (hold > 1 && hold * refresh > slowest) change(1);
        }
      }
      previous = time;
      if (last === undefined || refresh === Infinity) {
        last = time;
        return true;
      }
      const held = Math.round((time - last) / refresh);
      // Would this frame have been ready one refresh sooner?
      if (hold > 1 && held === hold - 1) ready = finished();
      if (held < hold) return false;
      last = time;
      frames++;
      if (held > hold) late++;
      if (ready) early++;
      ready = undefined;
      if (frames % batch === 0) {
        if (late > batch * 0.15 && (hold + 1) * refresh <= slowest) {
          // Wait longer before another attempt each time a faster rate fails.
          if (attempt) trial = Math.min(trial * 2, 16 * patience);
          attempt = false;
          change(hold + 1);
        } else if (frames >= trial) {
          if (early > frames * 0.97) {
            attempt = true;
            change(hold - 1);
          } else early = frames = 0;
        }
        late = 0;
      }
      return true;
    },
  };
}

// Poll a fence instead of timing the GPU. It needs no extension.
export function gpuFence(gl: WebGL2RenderingContext) {
  let sync: WebGLSync | null = null;
  return {
    mark() {
      if (sync) gl.deleteSync(sync);
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
    passed: () => !!sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED,
  };
}
