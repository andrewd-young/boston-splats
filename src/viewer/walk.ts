import { motion } from "./motion.ts";
import { streetMap } from "./map.ts";
import { xyz } from "../generation/geography.ts";
import type { District } from "../generation/district.ts";
import type { PerspectiveCamera } from "three";
const eyeHeight = 1.65;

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
  function resetInput() {
    keys.clear();
    stop();
    stopLooking();
  }
  function toggleMap() {
    resetInput();
    atlas.toggle();
  }
  document.querySelector<HTMLButtonElement>("#map")!.onclick = toggleMap;
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyM" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      toggleMap();
    } else if (!atlas.open && !e.repeat) keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", resetInput);
  const canLock = typeof canvas.requestPointerLock === "function";
  let look: number | undefined;
  function stopLooking() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    endDrag();
  }
  function endDrag() {
    if (look !== undefined && canvas.hasPointerCapture(look)) canvas.releasePointerCapture(look);
    look = undefined;
  }
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      endDrag();
      if (atlas.open || !document.hasFocus()) stopLooking();
    } else {
      keys.clear();
      stop();
    }
  });
  function rotate(e: MouseEvent) {
    yaw += e.movementX * 0.004;
    pitch = Math.max(-1.45, Math.min(1.45, pitch - e.movementY * 0.004));
  }
  document.addEventListener("mousemove", (e) => {
    if (!atlas.open && document.pointerLockElement === canvas) rotate(e);
  });
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || atlas.open || look !== undefined || document.pointerLockElement) return;
    // Preserve drag controls until the browser grants pointer lock.
    look = e.pointerId;
    canvas.setPointerCapture(look);
    if (canLock && e.pointerType === "mouse") {
      void canvas.requestPointerLock()?.catch(() => {
        // A browser can deny pointer lock, such as immediately after pressing Escape.
      });
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (e.pointerId === look) endDrag();
      };
  canvas.onpointermove = (e) => {
    if (!atlas.open && look === e.pointerId && canvas.hasPointerCapture(e.pointerId) && e.buttons) {
      rotate(e);
    }
  };
  return (dt: number) => {
    const f = +keys.has("KeyW") - +keys.has("KeyS"),
      r = +keys.has("KeyD") - +keys.has("KeyA");
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    advance(dt, f * s + r * c, f * c - r * s, keys.has("ShiftLeft") || keys.has("ShiftRight"));
    camera.position.set(
      ...xyz(body.x, body.eye + eyeHeight + (reduced.matches ? 0 : body.bob), body.z),
    );
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    return body;
  };
}
