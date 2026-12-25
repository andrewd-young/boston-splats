// Average whole intervals over half a second, so one slow frame reads as a
// dip instead of a flicker. Timestamps come from the animation loop.
export function frameCounter() {
  let start: number | undefined,
    frames = 0;
  return {
    reset() {
      start = undefined;
    },
    tick(time: number) {
      if (start === undefined) {
        start = time;
        frames = 0;
        return;
      }
      frames++;
      const span = time - start;
      if (span < 500) return;
      const rate = Math.round((frames * 1000) / span);
      start = time;
      frames = 0;
      return rate;
    },
  };
}

export function framerate() {
  const button = document.querySelector<HTMLButtonElement>("#framerate")!;
  const label = button.querySelector("span")!;
  const atlas = document.querySelector("dialog")!;
  const counter = frameCounter();
  function toggle() {
    button.hidden = !button.hidden;
    counter.reset();
    label.textContent = "– FPS";
  }
  button.onclick = toggle;
  window.addEventListener("keydown", (e) => {
    if (atlas.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === "KeyF") toggle();
  });
  return {
    reset: counter.reset,
    tick(time: number) {
      if (button.hidden) return;
      const rate = counter.tick(time);
      if (rate !== undefined) label.textContent = rate + " FPS";
    },
  };
}
