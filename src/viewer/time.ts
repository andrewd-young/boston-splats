export function timeControl(initial: number) {
  const panel = document.querySelector<HTMLElement>("#sun")!;
  const slider = panel.querySelector("input")!;
  const label = document.querySelector("time")!;
  const button = document.querySelector<HTMLButtonElement>("#clock")!;
  function show(open: boolean) {
    if (open && document.pointerLockElement) document.exitPointerLock();
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement) show(false);
  });
  button.onclick = () => show(panel.hidden);
  function set(minutes: number) {
    slider.valueAsNumber = (minutes + 1440) % 1440;
    const t = slider.valueAsNumber;
    slider.style.setProperty("--time", (t / 1439) * 100 + "%");
    label.textContent = [Math.floor(t / 60), t % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    slider.setAttribute("aria-valuetext", label.textContent);
  }
  set(initial);
  slider.oninput = () => set(slider.valueAsNumber);
  panel.querySelector("button")!.onclick = () => show(false);
  window.addEventListener("keydown", (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog")!.open) return;
    if (e.code === "KeyT" && !e.repeat) show(panel.hidden);
    if (e.code === "Escape") show(false);
    if (e.code === "BracketLeft" || e.code === "BracketRight") {
      show(true);
      set(slider.valueAsNumber + (e.code === "BracketLeft" ? -15 : 15));
    }
  });
  return () => slider.valueAsNumber;
}
