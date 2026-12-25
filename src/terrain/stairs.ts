import type { PathStair } from "../generation/pathStairs.ts";
import { finish, frame, type Batch } from "../render/geometry.ts";
import { panelUV } from "../render/signs.ts";
import { grade, random } from "../generation/geography.ts";

export function drawStair(batch: Batch, stair: PathStair, gate?: number) {
  const { origin, target, width, flights, lower, upper, span } = stair;
  // Absolute heights keep each tread level across the hillside.
  const { at, box } = frame(batch, origin, target, false, 0);
  const iron = 0x282926,
    concrete = 0x948a79;
  const rand = random("stair:" + origin);
  function rail(l: number, r: number, y: number, t: number, d: number) {
    const p = (i: number, u: number, h: number) =>
      at(u, h + 0.029 * Math.sin((i * Math.PI) / 4), d + 0.029 * Math.cos((i * Math.PI) / 4));
    for (let i = 0; i < 8; i++)
      batch.quad(p(i, l, y), p(i + 1, l, y), p(i + 1, r, t), p(i, r, t), iron, finish.metal);
  }
  function edge(
    l: number,
    r: number,
    start: number,
    finishY: number,
    approach?: PathStair["lower"],
  ) {
    if (stair.divided && !approach) {
      rail(l, r, start + 0.94, finishY + 0.94, 0);
      const posts = Math.ceil((r - l) / 1.8);
      for (let i = 0; i <= posts; i++) {
        if (i === 0 && l > lower.join) continue;
        const u = l + ((r - l) * i) / posts,
          h = start + ((finishY - start) * i) / posts;
        box(u - 0.03, u + 0.03, h - 0.13, h + 0.94, -0.03, 0.03, iron, finish.metal);
      }
    }
    for (const side of [-1, 1]) {
      const d = side * (width - 0.08);
      const y = approach?.surface(l, d) ?? start,
        t = approach?.surface(r, d) ?? finishY;
      rail(l, r, y + 1, t + 1, d);
      const posts = Math.ceil((r - l) / 1.75);
      // Retain the cut bank on the uphill side and bury the toe on the low side.
      const section = (i: number) => {
        const u = l + ((r - l) * i) / posts;
        const h = y + ((t - y) * i) / posts;
        const ground = grade(...stair.at(u, side * width));
        return {
          u,
          h,
          cap: Math.max(h + 0.145, ground + 0.08),
          foot: Math.min(h - 0.74, ground - 0.16),
        };
      };
      let a = section(0);
      for (let i = 1; i <= posts; i++) {
        const b = section(i);
        for (const z of [d - 0.08, d + 0.08])
          batch.quad(
            at(a.u, a.foot, z),
            at(b.u, b.foot, z),
            at(b.u, b.cap, z),
            at(a.u, a.cap, z),
            concrete,
            finish.stone,
          );
        batch.quad(
          at(a.u, a.cap, d - 0.08),
          at(a.u, a.cap, d + 0.08),
          at(b.u, b.cap, d + 0.08),
          at(b.u, b.cap, d - 0.08),
          0xb5ab97,
          finish.granite,
        );
        const { u, cap, h } = a;
        box(u - 0.026, u + 0.026, cap - 0.02, h + 1, d - 0.026, d + 0.026, iron, finish.metal);
        box(
          u - 0.055,
          u + 0.055,
          cap - 0.015,
          cap + 0.035,
          d - 0.055,
          d + 0.055,
          iron,
          finish.metal,
        );
        a = b;
      }
    }
  }
  for (const pad of [lower, upper]) {
    const { path, pitch, edge: u, join, y, rows, sample } = pad;
    const point = (i: number, j: number) =>
      at(u + (join - u) * (j / rows), sample(i, j), i * pitch - width + 0.15);
    for (let i = 0; i < path.length - 1; i++) {
      const a = i * pitch - width + 0.15,
        b = a + pitch;
      for (let j = 0; j < rows; j++)
        batch.quad(
          point(i, j),
          point(i + 1, j),
          point(i + 1, j + 1),
          point(i, j + 1),
          0x948b80,
          finish.concrete,
        );
      // Close the edge down to the path mesh even when the asphalt crown fades out.
      batch.quad(
        at(u, path[i], a),
        at(u, path[i] - 0.16, a),
        at(u, path[i + 1] - 0.16, b),
        at(u, path[i + 1], b),
        concrete,
        finish.concrete,
      );
    }
    edge(Math.min(u, join), Math.max(u, join), y, y, pad);
  }
  let end = lower.join;
  for (const f of flights) {
    const { first, last, bottom, top, steps, tread, rise } = f;
    if (first > end) {
      box(
        end,
        first,
        bottom - 0.58,
        bottom,
        -width + 0.15,
        width - 0.15,
        0x80786b,
        finish.concrete,
      );
      edge(end, first, bottom, bottom);
    }
    edge(first, last, bottom, top);
    for (let i = 0; i <= steps; i++) {
      const l = first + Math.max(0, i - 0.5) * tread,
        r = first + Math.min(steps, i + 0.5) * tread;
      const y = bottom + i * rise;
      box(
        l,
        r,
        y - 0.62,
        y,
        -width + 0.15,
        width - 0.15,
        rand() < 0.35 ? 0x998e7e : 0xa49987,
        finish.concrete,
      );
      if (i)
        box(
          l - 0.017,
          l + 0.043,
          y - 0.035,
          y + 0.002,
          -width + 0.16,
          width - 0.16,
          0xbab19d,
          finish.granite,
        );
    }
    end = last;
  }
  const base = lower.surface(0, 0);
  for (const side of [-1, 1]) {
    const d = side * (width - 0.08);
    const top = upper.surface(span, d);
    box(span - 0.026, span + 0.026, top + 0.1, top + 1, d - 0.026, d + 0.026, iron, finish.metal);
    for (const [u, y] of [
      [0, lower.surface(0, d)],
      [span, top],
    ])
      box(u - 0.02, u + 0.02, y - 0.4, y + 0.145, d - 0.08, d + 0.08, concrete, finish.stone);
    if (gate !== undefined) {
      box(-0.08, 0.08, base - 0.35, base + 2.99, d - 0.066, d + 0.066, iron, finish.metal);
      box(-0.105, 0.105, base - 0.15, base + 0.32, d - 0.095, d + 0.095, iron, finish.metal);
    }
  }
  if (gate === undefined) return;
  const arch = (d: number) => base + 2.83 - 0.26 * (d / width) ** 2;
  for (let i = 0; i < 24; i++) {
    const a = width * (i / 12 - 1),
      b = width * ((i + 1) / 12 - 1);
    for (const u of [-0.066, 0.066]) {
      batch.quad(
        at(u, arch(a), a),
        at(u, arch(b), b),
        at(u, arch(b) + 0.4, b),
        at(u, arch(a) + 0.4, a),
        0x383734,
        finish.metal,
      );
    }
    batch.quad(
      at(-0.066, arch(a) + 0.4, a),
      at(0.066, arch(a) + 0.4, a),
      at(0.066, arch(b) + 0.4, b),
      at(-0.066, arch(b) + 0.4, b),
      iron,
      finish.metal,
    );
  }
  function label(row: number, half: number, y: number, h: number) {
    for (const u of [-0.069, 0.069]) {
      const p = (d: number, t: number) => at(u, arch(d) + y + t, d);
      for (let i = 0; i < 24; i++) {
        const a = half * (i / 12 - 1),
          b = half * ((i + 1) / 12 - 1);
        batch.quad(p(a, 0), p(b, 0), p(b, h), p(a, h), 0xffffff, 14);
        panelUV(batch, row);
        const start = batch.courses.length - 12;
        const left = batch.courses[start],
          w = batch.courses[start + 3] - left;
        for (let j = 0; j < 4; j++)
          batch.courses[start + 3 * j] = left + (w * (i + (j === 1 || j === 2 ? 1 : 0))) / 24;
      }
    }
  }
  label(gate, 1.04, 0.13, 0.25);
  label(gate + 1, 0.62, 0.012, 0.12);
}
