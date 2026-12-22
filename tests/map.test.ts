import { test } from "node:test";
import assert from "node:assert/strict";
import { viewport } from "../src/viewer/viewport.ts";
import { profile } from "../src/neighborhoods/fenway/profile.ts";
import { streetMap } from "../src/viewer/map.ts";
import type { District } from "../src/generation/district.ts";

test("zoom anchors a Fenway point, pan keeps the inverse transform and reset fits the map", () => {
  const view = viewport(profile.bounds);
  const p = view.point(0.13, 0.85);
  view.scale(4, 0.13, 0.85);
  assert.deepEqual(view.point(0.13, 0.85), p);
  view.pan(0.25, -0.3);
  const moved = view.point(0.38, 0.55);
  assert.ok(Math.hypot(moved.x - p.x, moved.z - p.z) < 1e-8);
  view.reset();
  assert.equal(view.zoom, 1);
  assert.deepEqual(view.point(0, 1), { x: 752, z: -1510 });
});
test("dragging moves the viewport without jumping, a subsequent tap selects the translated point", (t) => {
  const canvas = {
    clientWidth: 800,
    clientHeight: 800,
    setPointerCapture() {},
    getContext() {
      return {};
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 800 };
    },
  } as unknown as HTMLCanvasElement;
  const dialog = {
    setAttribute() {},
    querySelector: (name: string) => (name === "canvas" ? canvas : {}),
    addEventListener() {},
    close() {},
  };
  const globals = {
    window: { addEventListener() {} },
    document: { querySelector: () => dialog },
    requestAnimationFrame: () => 1,
  };
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const k of Object.keys(globals)) Reflect.deleteProperty(globalThis, k);
  });
  const jumps: number[][] = [];
  streetMap(
    { profile, floor: () => 0 } as unknown as District,
    () => ({ x: 0, z: 0, yaw: 0 }),
    (x, z) => jumps.push([x, z]),
  );
  const event = (x: number, y: number) =>
    ({ clientX: x, clientY: y, pointerId: 1, button: 0 }) as PointerEvent;
  canvas.onpointerdown!(event(100, 700));
  canvas.onpointermove!(event(180, 620));
  canvas.onpointerup!(event(180, 620));
  assert.equal(jumps.length, 0);
  canvas.onpointerdown!(event(180, 620));
  canvas.onpointerup!(event(180, 620));
  const p = viewport(profile.bounds).point(100 / 800, 700 / 800);
  assert.deepEqual(jumps, [[p.x, p.z]]);
});
