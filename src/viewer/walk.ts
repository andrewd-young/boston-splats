import { streetMap } from "./map.ts";
import { xyz } from "../generation/geography.ts";
import type { District } from "../generation/district.ts";
import type { PerspectiveCamera } from "three";
export function walk(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  map: District,
  start: { x: number; z: number; yaw: number; pitch: number },
  prepare: (x: number, z: number) => void,
) {
  let { x, z, yaw, pitch } = start,
    level = map.walkFloor(x, z, 0) ?? 0;
  let eyeLevel = level;
  const keys = new Set<string>();
  const atlas = streetMap(
    map,
    () => ({ x, z, yaw }),
    (u, v, y) => {
      x = u;
      z = v;
      level = eyeLevel = y;
      pitch = start.pitch;
      prepare(x, z);
    },
  );
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyM" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      keys.clear();
      if (look !== undefined) stopLooking();
      atlas.toggle();
    } else if (!atlas.open && !e.repeat) keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());
  let look: number | undefined;
  function stopLooking() {
    if (look !== undefined && canvas.hasPointerCapture(look)) canvas.releasePointerCapture(look);
    look = undefined;
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || atlas.open || look !== undefined) return;
    look = e.pointerId;
    canvas.setPointerCapture(look);
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (e.pointerId === look) stopLooking();
      };
  window.addEventListener("blur", stopLooking);
  canvas.onpointermove = (e) => {
    if (!atlas.open && look === e.pointerId && canvas.hasPointerCapture(e.pointerId) && e.buttons) {
      yaw += e.movementX * 0.004;
      pitch = Math.max(-1.45, Math.min(1.45, pitch - e.movementY * 0.004));
    }
  };
  return (dt: number) => {
    const f = +keys.has("KeyW") - +keys.has("KeyS"),
      r = +keys.has("KeyD") - +keys.has("KeyA");
    const stride =
        (dt * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 14 : 8)) /
        Math.max(1, Math.hypot(f, r)),
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    function step(u: number, v: number) {
      const y = map.walkFloor(u, v, level);
      // Leave room for the camera near stone cheeks, rails and recessed
      // entries. Check both axes to allow sliding along an angled frontage.
      if (
        y !== undefined &&
        Math.abs(y - level) < 0.55 &&
        map.walkFloor(u + 0.24, v, y) !== undefined &&
        map.walkFloor(u - 0.24, v, y) !== undefined &&
        map.walkFloor(u, v + 0.24, y) !== undefined &&
        map.walkFloor(u, v - 0.24, y) !== undefined
      ) {
        x = u;
        z = v;
        level = y;
      }
    }
    const steps = Math.ceil(stride / 0.25);
    if (f || r)
      for (let i = 0; i < steps; i++) {
        step(x + (stride / steps) * (f * s + r * c), z);
        step(x, z + (stride / steps) * (f * c - r * s));
      }
    eyeLevel += (level - eyeLevel) * (1 - Math.exp(-dt * 17));
    camera.position.set(...xyz(x, eyeLevel + 1.8, z));
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    return { x, z };
  };
}
