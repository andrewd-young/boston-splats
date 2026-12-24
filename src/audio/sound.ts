// SPDX-License-Identifier: MIT
import type { District } from "../generation/district.ts";
import { random } from "../generation/geography.ts";
import { surroundings, type Floor } from "./field.ts";
import { voices } from "./voices.ts";

export function sound(map: District, floor: (x: number, z: number, y: number) => Floor) {
  const button = document.querySelector<HTMLButtonElement>("#sound")!;
  const atlas = document.querySelector("dialog")!;
  const rand = random("Esplanade afternoon");
  let muted = false;
  try {
    muted = localStorage.getItem("boston-muted") === "yes";
  } catch {
    // A private or embedded viewer may block storage.
  }
  let ctx: AudioContext | undefined,
    master: GainNode | undefined,
    audio: ReturnType<typeof voices> | undefined;
  let listen: ReturnType<typeof surroundings> | undefined;
  let next = 0,
    bird = 0,
    car = 0;
  function label() {
    button.setAttribute("aria-pressed", String(!muted));
    button.title = muted ? "Enable sound (B)" : "Mute sound (B)";
    button
      .querySelector("path:last-child")!
      .setAttribute("d", muted ? "M16 9l6 6m0-6-6 6" : "M16 8q4 4 0 8m3-11q7 7 0 14");
  }
  function volume() {
    if (ctx && master)
      master.gain.setTargetAtTime(
        muted || document.hidden ? 0 : atlas.open ? 0.14 : 0.72,
        ctx.currentTime,
        0.045,
      );
  }
  function unlock() {
    if (muted || atlas.open) return;
    if (!ctx) {
      try {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        audio = voices(ctx, master);
        listen = surroundings(map);
        bird = 4.5;
        car = 5;
        volume();
      } catch {
        button.hidden = true;
        muted = true;
        return;
      }
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  }
  function toggle() {
    muted = !muted;
    label();
    unlock();
    volume();
    try {
      localStorage.setItem("boston-muted", muted ? "yes" : "no");
    } catch {
      // Keep the session preference even when browser storage is unavailable.
    }
  }
  if (!window.AudioContext) {
    button.hidden = true;
    return () => {};
  }
  label();
  button.onclick = toggle;
  window.addEventListener("keydown", (e) => {
    if (atlas.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === "KeyB") toggle();
    else if (/^Key[WASD]$/.test(e.code)) unlock();
  });
  document.querySelector("canvas")!.addEventListener("pointerdown", unlock);
  document.addEventListener("visibilitychange", volume);
  new MutationObserver(volume).observe(atlas, { attributes: true, attributeFilter: ["open"] });
  return (x: number, z: number, y: number, yaw: number, force: number, night: number) => {
    if (!ctx || !audio || !listen || muted || document.hidden || ctx.state !== "running") return;
    if (force) {
      // Probe the landing foot, so a stride along the edge can touch both surfaces.
      const side = 0.11 * Math.sign(force);
      const u = x + side * Math.cos(yaw),
        v = z - side * Math.sin(yaw);
      const material = floor(u, v, y);
      const damp = material === "leaves" ? map.terrain.shoreline(u, v) : 0;
      audio.step(material, force, damp);
    }
    const now = ctx.currentTime;
    if (now < next) return;
    next = now + 0.22;
    const field = listen(x, z, yaw);
    const { leaves, perch, other, traffic, road } = field;
    const day = 1 - night;
    audio.bed(field, day);
    if (now >= bird) {
      if (perch && day > 0.22) {
        const { song } = audio;
        const call = (tree: typeof perch, gain: number, delay: number) => {
          const dx = tree.x - x,
            dz = tree.z - z,
            d = Math.hypot(dx, dz);
          song(
            (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(6, d),
            (gain * day) / (1 + d * 0.075),
            delay,
          );
        };
        call(perch, 0.016, 0);
        if (other && Math.hypot(other.x - perch.x, other.z - perch.z) > 5 && rand() < 0.24 * leaves)
          call(other, 0.011, 0.75 + rand() * 0.85);
        bird = now + 13 + rand() * 19 + (1 - leaves) * 11 + traffic * 6;
      } else bird = now + 2;
    }
    if (now >= car) {
      if (traffic > 0.12) audio.pass(road, 0.054 * traffic * (0.55 + 0.45 * day));
      car = now + 6 + rand() * 12 + night * 11;
    }
  };
}
