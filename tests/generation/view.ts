import { inside, tileSize, type Point } from "../../src/generation/geography.ts";
import type { Mark, Pick, Reply, Request, Snapshot } from "./worker.ts";

const canvas = document.querySelector("canvas")!,
  ctx = canvas.getContext("2d")!,
  status = document.querySelector("#status")!,
  panel = document.querySelector("#layers")!,
  inspector = document.querySelector("#inspector")!;
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (request: Request) => worker.postMessage(request);

const areaColors: Record<string, string> = {
  water: "#a9d3ec",
  grass: "#c3dfbd",
  parking: "#d3cfc4",
  road: "#c2c8d0",
  walkway: "#f0dfbf",
  path: "#ead3a6",
  pitch: "#86bd8d",
};
const lineStyles: Record<string, [color: string, metres: number]> = {
  wall: ["#52616f", 0.4],
  bridge: ["#8d63b8", 1.6],
  crosswalk: ["#ffffff", 1.6],
  cable: ["#8a929b", 0.12],
};
// Kinds the app places most often keep familiar colors. Others get a stable hue.
const siteColors: Record<string, string> = {
  tree: "#2f7d42",
  car: "#5877a8",
  lamp: "#d68a00",
  globe: "#e0a92a",
  bench: "#8a4f2a",
  hydrant: "#d02f2f",
  shrub: "#6d9a3c",
  yardFence: "#8b7b6b",
  wirepanel: "#8d949b",
};
function siteColor(kind: string) {
  let hue = 0;
  for (const c of kind) hue = (hue * 31 + c.charCodeAt(0)) % 360;
  return siteColors[kind] ?? `hsl(${hue} 58% 40%)`;
}

let city: Snapshot | undefined;
const visible = new Set<string>();
const areas = new Map<string, Path2D>(),
  lines = new Map<string, Path2D>();
let roofs = new Path2D();
const sites = new Map<string, number[]>();
let selected: { pick?: Pick; x: number; z: number } | undefined;

// View centre in map metres and pixels per metre. Map +x runs down, +z right.
const [x = 0, z = -900, scale = 0] = location.hash.slice(1).split(",").map(Number);
const view = { x: x || 0, z: z || 0, scale: scale || 0 };

let overlay: { image: HTMLCanvasElement; x: number; z: number; step: number } | undefined;
let sampleId = 0,
  sampleTimer = 0;
function resample() {
  clearTimeout(sampleTimer);
  sampleId++;
  if (!visible.has("walkable")) {
    overlay = undefined;
    return;
  }
  sampleTimer = window.setTimeout(() => {
    const step = Math.max(0.25, 4 / view.scale),
      rows = Math.ceil(canvas.clientHeight / view.scale / step),
      cols = Math.ceil(canvas.clientWidth / view.scale / step);
    const x = view.x - (rows * step) / 2,
      z = view.z - (cols * step) / 2,
      id = sampleId;
    pendingSample = { x, z, step, rows, cols };
    send({ type: "sample", id, x, z, step, rows, cols });
  }, 200);
}
let pendingSample = { x: 0, z: 0, step: 1, rows: 0, cols: 0 };
function showSamples(heights: Float32Array) {
  const { rows, cols, x, z, step } = pendingSample;
  const image = document.createElement("canvas");
  image.width = cols;
  image.height = rows;
  const pen = image.getContext("2d")!,
    pixels = pen.createImageData(cols, rows);
  let low = Infinity,
    high = -Infinity;
  for (const h of heights)
    if (!Number.isNaN(h)) {
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  heights.forEach((h, i) => {
    if (Number.isNaN(h)) return;
    const t = (h - low) / (high - low || 1);
    pixels.data.set([40 + 215 * t, 90 + 90 * t, 200 - 170 * t, 165], i * 4);
  });
  pen.putImageData(pixels, 0, 0);
  overlay = { image, x, z, step };
  status.textContent =
    low <= high
      ? `Walkable ground in view: ${low.toFixed(1)} m (blue) to ${high.toFixed(1)} m (orange)`
      : "No walkable ground in view";
  redraw();
}

function trace(path: Path2D, ring: Point[]) {
  ring.forEach(([x, z], i) => (i ? path.lineTo(z, x) : path.moveTo(z, x)));
  path.closePath();
}

let frame = 0;
function redraw() {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    draw();
  });
}
function draw() {
  if (!city) return;
  const { clientWidth: w, clientHeight: h } = canvas,
    ratio = devicePixelRatio;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const s = view.scale * ratio;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#f3f5f7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(s, 0, 0, s, canvas.width / 2 - view.z * s, canvas.height / 2 - view.x * s);
  const px = 1 / view.scale;
  for (const [name, path] of areas)
    if (visible.has(name)) {
      ctx.fillStyle = areaColors[name];
      ctx.fill(path, "evenodd");
    }
  if (visible.has("roof")) {
    ctx.fillStyle = "#dcc9bd";
    ctx.fill(roofs);
  }
  if (overlay && visible.has("walkable")) {
    const { image, x, z, step } = overlay;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, z, x, image.width * step, image.height * step);
  }
  const left = view.z - (w * px) / 2,
    right = view.z + (w * px) / 2,
    top = view.x - (h * px) / 2,
    bottom = view.x + (h * px) / 2;
  if (visible.has("tile") && tileSize * view.scale > 6) {
    ctx.beginPath();
    for (let z = Math.floor(left / tileSize) * tileSize; z < right; z += tileSize) {
      ctx.moveTo(z, top);
      ctx.lineTo(z, bottom);
    }
    for (let x = Math.floor(top / tileSize) * tileSize; x < bottom; x += tileSize) {
      ctx.moveTo(left, x);
      ctx.lineTo(right, x);
    }
    ctx.strokeStyle = "#145fcd55";
    ctx.lineWidth = px;
    ctx.stroke();
  }
  for (const [name, path] of lines)
    if (visible.has(name)) {
      const [color, metres] = lineStyles[name];
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(metres, 0.7 * px);
      ctx.stroke(path);
    }
  for (const [kind, indices] of sites) {
    if (!visible.has("site:" + kind)) continue;
    ctx.beginPath();
    for (const i of indices) {
      const { x, z, radius } = city.sites[i];
      if (x < top - 5 || x > bottom + 5 || z < left - 5 || z > right + 5) continue;
      const r = Math.max(kind === "tree" ? Math.min(radius, 4) : 0.5, 1.3 * px);
      ctx.moveTo(z + r, x);
      ctx.arc(z, x, r, 0, Math.PI * 2);
    }
    ctx.globalAlpha = kind === "tree" ? 0.55 : 0.9;
    ctx.fillStyle = siteColor(kind);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (visible.has("rejected")) {
    const r = 4 * px;
    ctx.beginPath();
    for (const { x, z } of city.rejected) {
      ctx.moveTo(z - r, x - r);
      ctx.lineTo(z + r, x + r);
      ctx.moveTo(z + r, x - r);
      ctx.lineTo(z - r, x + r);
    }
    ctx.strokeStyle = "#cf1f3c";
    ctx.lineWidth = 1.8 * px;
    ctx.stroke();
  }
  if (selected) {
    const { pick, x, z } = selected;
    ctx.beginPath();
    if (pick?.type === "wall") {
      const { a, b } = city.lines.wall[pick.index];
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
    } else if (pick?.type === "roof") {
      const outline = new Path2D();
      trace(outline, city.roofs[pick.index]);
      ctx.strokeStyle = "#e0007a";
      ctx.lineWidth = 2.5 * px;
      ctx.stroke(outline);
    } else ctx.arc(z, x, 9 * px, 0, Math.PI * 2);
    ctx.strokeStyle = "#e0007a";
    ctx.lineWidth = 2.5 * px;
    ctx.stroke();
  }
}

function addGroup(
  title: string,
  rows: [id: string, name: string, color: string, count?: number][],
) {
  const heading = document.createElement("h2"),
    toggle = document.createElement("button");
  heading.textContent = title;
  toggle.textContent = "all / none";
  heading.append(toggle);
  panel.append(heading);
  const inputs = rows.map(([id, name, color, count]) => {
    const label = document.createElement("label"),
      input = document.createElement("input"),
      swatch = document.createElement("i"),
      text = document.createElement("span"),
      total = document.createElement("small");
    input.type = "checkbox";
    input.checked = visible.has(id);
    swatch.style.background = color;
    text.textContent = name;
    total.textContent = count?.toLocaleString() ?? "";
    input.onchange = () => {
      if (input.checked) visible.add(id);
      else visible.delete(id);
      if (id === "walkable") resample();
      redraw();
    };
    label.append(input, swatch, text, total);
    panel.append(label);
    return input;
  });
  toggle.onclick = () => {
    const checked = !inputs.every((i) => i.checked);
    for (const input of inputs)
      if (input.checked !== checked) {
        input.checked = checked;
        input.dispatchEvent(new Event("change"));
      }
  };
}

function start(snapshot: Snapshot) {
  city = snapshot;
  for (const name of Object.keys(areaColors)) {
    const path = new Path2D();
    for (const polygon of city.areas[name]) for (const ring of polygon) trace(path, ring);
    areas.set(name, path);
    visible.add(name);
  }
  for (const name of Object.keys(lineStyles)) {
    const path = new Path2D();
    for (const { a, b } of city.lines[name]) {
      path.moveTo(a[1], a[0]);
      path.lineTo(b[1], b[0]);
    }
    lines.set(name, path);
    if (name !== "cable") visible.add(name);
  }
  roofs = new Path2D();
  for (const ring of city.roofs) trace(roofs, ring);
  visible.add("roof");
  city.sites.forEach(({ kind }, i) => {
    const group = sites.get(kind);
    if (group) group.push(i);
    else sites.set(kind, [i]);
  });
  for (const kind of sites.keys()) visible.add("site:" + kind);

  addGroup("Checks", [
    ["rejected", "Survey fixtures not placed", "#cf1f3c", city.rejected.length],
    ["walkable", "Walkable ground by height", "#e0a040"],
    ["tile", tileSize + " m tiles", "#145fcd55"],
  ]);
  addGroup("Ground", [
    ...Object.entries(areaColors).map(([name, color]): [string, string, string, number] => [
      name,
      name,
      color,
      snapshot.areas[name].length,
    ]),
    ["roof", "roof", "#dcc9bd", city.roofs.length],
  ]);
  addGroup(
    "Lines",
    Object.entries(lineStyles).map(([name, [color]]) => [
      name,
      name,
      color,
      snapshot.lines[name].length,
    ]),
  );
  addGroup(
    "Sites",
    [...sites]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([kind, list]) => ["site:" + kind, kind, siteColor(kind), list.length]),
  );
  if (!view.scale) {
    const [north, west, south, east] = city.bounds;
    view.x = (north + south) / 2;
    view.z = (west + east) / 2;
    view.scale = Math.min(
      canvas.clientWidth / (east - west),
      canvas.clientHeight / (south - north),
    );
  }
  status.textContent = `${city.sites.length.toLocaleString()} sites generated in ${city.seconds.toFixed(1)} s`;
  redraw();
}

worker.onmessage = ({ data }: MessageEvent<Reply>) => {
  status.removeAttribute("aria-busy");
  if (data.type === "ready") start(data.snapshot);
  else if (data.type === "failed") status.textContent = "Generation failed: " + data.message;
  else if (data.type === "samples") {
    if (data.id === sampleId) showSamples(data.heights);
  } else
    inspector.replaceChildren(
      ...data.sections.flatMap(([title, body]) => {
        const heading = document.createElement("h2"),
          pre = document.createElement("pre");
        heading.textContent = title;
        pre.textContent = body;
        return [heading, pre];
      }),
    );
};
worker.onerror = (e) => {
  status.removeAttribute("aria-busy");
  status.textContent = "Generation failed: " + (e.message || "the worker could not load");
};

function at(e: MouseEvent) {
  const r = canvas.getBoundingClientRect();
  return {
    x: view.x + (e.clientY - r.top - r.height / 2) / view.scale,
    z: view.z + (e.clientX - r.left - r.width / 2) / view.scale,
  };
}
function pickAt(x: number, z: number): Pick | undefined {
  if (!city) return;
  const reach = 8 / view.scale;
  let best = reach,
    pick: Pick | undefined;
  const nearest = (list: Mark[], type: "site" | "rejected") =>
    list.forEach((s, index) => {
      if (type === "site" && !visible.has("site:" + s.kind)) return;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < best) {
        best = d;
        pick = { type, index };
      }
    });
  if (visible.has("rejected")) nearest(city.rejected, "rejected");
  if (pick) return pick;
  nearest(city.sites, "site");
  if (pick) return pick;
  if (visible.has("wall"))
    city.lines.wall.forEach(({ a, b }, index) => {
      const dx = b[0] - a[0],
        dz = b[1] - a[1];
      const t = Math.max(
        0,
        Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)),
      );
      const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z);
      if (d < best) {
        best = d;
        pick = { type: "wall", index };
      }
    });
  if (pick || !visible.has("roof")) return pick;
  const index = city.roofs.findIndex((ring) => inside(x, z, ring));
  return index < 0 ? undefined : { type: "roof", index };
}

let linkTimer = 0;
function moved() {
  // Browsers limit how often a page may rewrite its URL.
  clearTimeout(linkTimer);
  linkTimer = window.setTimeout(() => {
    const place = [view.x.toFixed(1), view.z.toFixed(1), view.scale.toFixed(3)];
    history.replaceState(null, "", "#" + place.join(","));
  }, 200);
  resample();
  redraw();
}
let drag: { u: number; v: number; moved: boolean } | undefined;
canvas.onpointerdown = (e) => {
  if (e.button || !city) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { u: e.clientX, v: e.clientY, moved: false };
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  const du = e.clientX - drag.u,
    dv = e.clientY - drag.v;
  if (!drag.moved && Math.hypot(du, dv) < 4) return;
  view.z -= du / view.scale;
  view.x -= dv / view.scale;
  drag = { u: e.clientX, v: e.clientY, moved: true };
  moved();
};
canvas.onpointercancel = () => (drag = undefined);
canvas.onpointerup = (e) => {
  const click = drag && !drag.moved;
  drag = undefined;
  if (!click || !city) return;
  const point = at(e),
    pick = pickAt(point.x, point.z);
  const mark =
    pick?.type === "site"
      ? city.sites[pick.index]
      : pick?.type === "rejected"
        ? city.rejected[pick.index]
        : point;
  selected = { pick, x: mark.x, z: mark.z };
  send({ type: "inspect", ...point, pick });
  redraw();
};
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (!city) return;
    const before = at(e);
    view.scale = Math.min(
      60,
      Math.max(0.1, view.scale * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002))),
    );
    const after = at(e);
    view.x += before.x - after.x;
    view.z += before.z - after.z;
    moved();
  },
  { passive: false },
);
window.addEventListener("resize", () => {
  resample();
  redraw();
});
