export function timeControl(initial: number) {
  const panel = document.querySelector<HTMLElement>("#sun")!;
  const slider = panel.querySelector("input")!;
  const label = panel.querySelector("time")!;
  function set(minutes: number) {
    slider.valueAsNumber = (minutes + 1440) % 1440;
    const t = slider.valueAsNumber;
    label.textContent = [Math.floor(t / 60), t % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    slider.setAttribute("aria-valuetext", label.textContent);
  }
  set(initial);
  slider.oninput = () => set(slider.valueAsNumber);
  panel.querySelector("button")!.onclick = () => (panel.hidden = true);
  window.addEventListener("keydown", (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog")!.open) return;
    if (e.code === "KeyT" && !e.repeat) panel.hidden = !panel.hidden;
    if (e.code === "Escape") panel.hidden = true;
    if (e.code === "BracketLeft" || e.code === "BracketRight") {
      panel.hidden = false;
      set(slider.valueAsNumber + (e.code === "BracketLeft" ? -15 : 15));
    }
  });
  return () => slider.valueAsNumber;
}
