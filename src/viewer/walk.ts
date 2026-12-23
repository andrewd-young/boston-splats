import { motion } from "./motion.ts";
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
  let { yaw, pitch } = start;
  const { body, stop, arrive, advance } = motion(map);
  arrive(start.x, start.z, map.walkFloor(start.x, start.z, 0) ?? 0);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const keys = new Set<string>();
  const atlas = streetMap(
    map,
    () => ({ x: body.x, z: body.z, yaw }),
    (u, v, y, facing) => {
      if (facing !== undefined) yaw = facing;
      arrive(u, v, y);
      pitch = start.pitch;
      prepare(u, v);
    },
  );
  function toggleMap() {
    keys.clear();
    stop();
    stopLooking();
    atlas.toggle();
  }
  document.querySelector<HTMLButtonElement>("#map")!.onclick = toggleMap;
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyM" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      toggleMap();
    } else if (!atlas.open && !e.repeat) keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => {
    keys.clear();
    stop();
  });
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
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    advance(dt, f * s + r * c, f * c - r * s, keys.has("ShiftLeft") || keys.has("ShiftRight"));
    camera.position.set(...xyz(body.x, body.eye + 1.8 + (reduced.matches ? 0 : body.bob), body.z));
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    return body;
  };
}
