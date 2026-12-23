import { corridor } from "../src/streets/corridor.ts";
import { Batch } from "../src/render/geometry.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { viewport } from "../src/viewer/viewport.ts";
import { profile } from "../src/neighborhoods/profile.ts";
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
  assert.deepEqual(view.point(0, 1), { x: 1740, z: -3360 });
});
test("dragging moves the viewport without jumping, a subsequent tap selects the translated point", (t) => {
  const captions: string[] = [],
    patterns: number[][] = [];
  let render: () => void = () => {};
  const classes = new Set<string>();
  let captured = false;
  const canvas = {
    classList: { add: (v: string) => classes.add(v), remove: (v: string) => classes.delete(v) },
    clientWidth: 800,
    clientHeight: 800,
    setPointerCapture() {
      captured = true;
    },
    hasPointerCapture() {
      return captured;
    },
    releasePointerCapture() {
      captured = false;
    },
    getContext() {
      return new Proxy(
        {
          setLineDash: (dash: number[]) => patterns.push(dash),
          measureText: () => ({ width: 100 }),
          fillText: (label: string) => captions.push(label),
        },
        { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) },
      );
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 800 };
    },
  } as unknown as HTMLCanvasElement;
  const transit = {
    setAttribute(k: string, v: string) {
      if (k === "aria-pressed") pressed = v;
    },
  } as unknown as HTMLButtonElement;
  let pressed = "false";
  const dialog = {
    open: true,
    setAttribute() {},
    querySelector: (name: string) =>
      name === "canvas" ? canvas : name === "#transit" ? transit : {},
    addEventListener() {},
    close() {},
  };
  const globals = {
    window: { addEventListener() {} },
    document: { querySelector: () => dialog },
    devicePixelRatio: 2,
    requestAnimationFrame: (fn: () => void) => {
      render = fn;
      return 1;
    },
  };
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const k of Object.keys(globals)) Reflect.deleteProperty(globalThis, k);
  });
  const jumps: number[][] = [];
  const atlas = streetMap(
    {
      profile,
      roads: [],
      water: [],
      grass: [],
      spans: [],
      roofs: [],
      floor: () => 0,
      walkFloor: () => 0,
    } as unknown as District,
    () => ({ x: 0, z: 0, yaw: 0 }),
    (x, z) => jumps.push([x, z]),
  );
  transit.onclick!({} as PointerEvent);
  assert.equal(pressed, "true");
  render();
  assert.ok(captions.includes("Northeastern University") && captions.includes("Symphony"));
  assert.ok(patterns.some((dash) => dash.length === 2));
  assert.deepEqual(patterns.at(-1), []);
  patterns.length = 0;
  transit.onclick!({} as PointerEvent);
  assert.equal(pressed, "false");
  render();
  assert.ok(patterns.every((dash) => dash.length === 0));
  const event = (x: number, y: number) =>
    ({ clientX: x, clientY: y, pointerId: 1, button: 0 }) as PointerEvent;
  canvas.onpointerdown!(event(100, 700));
  canvas.onpointermove!(event(102, 701));
  assert.equal(classes.size, 0);
  canvas.onpointermove!(event(180, 620));
  assert.ok(classes.has("panning"));
  canvas.onpointerup!(event(180, 620));
  assert.equal(jumps.length, 0);
  assert.equal(classes.size, 0);
  assert.equal(captured, false);
  canvas.onpointerdown!(event(180, 620));
  canvas.onpointerup!(event(180, 620));
  const p = viewport(profile.bounds).point(100 / 800, 700 / 800);
  assert.deepEqual(jumps, [[p.x, p.z]]);
  for (const cancel of [
    () => atlas.toggle(),
    () => canvas.onpointercancel!(event(80, 80)),
    () => canvas.onlostpointercapture!(event(80, 80)),
  ]) {
    canvas.onpointerdown!(event(20, 20));
    canvas.onpointermove!(event(80, 80));
    assert.ok(classes.has("panning"));
    cancel();
    canvas.onpointerup!(event(80, 80));
    assert.equal(classes.size, 0);
    assert.equal(captured, false);
    assert.equal(jumps.length, 1);
  }
});

test("shared lanes follow mapped curbs and leave grade crossings unpainted", () => {
  const { road } = corridor({
    start: [0, 0],
    end: [80, 0],
    crossings: [[30, 40]],
    verge: [4, 7],
    dividedEdge: 18,
    busBike: { width: 3 },
  });
  const b = new Batch();
  road.lanes(
    b,
    (x, z) => Math.abs(z) < 17 + x / 40,
    () => -0.14,
  );
  let edge = 0;
  for (let i = 0; i < b.positions.length; i += 3) {
    const x = b.positions[i],
      z = Math.abs(b.positions[i + 2]);
    assert.ok(x <= 30 || x >= 40);
    assert.ok(z < 17 + x / 40);
    if (x === 80) edge = Math.max(edge, z);
  }
  assert.ok(edge > 18.8);
  // The first white dash lies midway between the median and bus lane.
  assert.ok(b.positions.some((v, i) => i % 3 === 2 && Math.abs(Math.abs(v) - 10.5) < 0.15));
});

test("the museum grounds join the Fens and campus inside the walking outline", () => {
  assert.equal(profile.coverage?.length, 1);
  assert.equal(profile.coverage?.[0].length, 1);
  for (let z = -1780; z <= -1600; z += 5)
    for (let x = 555; x <= 615; x += 5) assert.ok(profile.walkable!(x, z), [x, z].join());
});
