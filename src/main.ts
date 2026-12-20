import { createShadows } from "./shadows.ts";
import { Timeline } from "./timeline.ts";
import { SPLAT_BYTES, generateWorld } from "./world.ts";
import { partition, drawVisible } from "./visibility.ts";
import * as shaders from "./shaders.ts";
declare const WASM_BASE64: string;
function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error("Missing " + selector);
  return node;
}
const canvas = element<HTMLCanvasElement>("canvas");
function fail(message: string): never {
  element("aside").textContent = message;
  throw Error(message);
}
const g =
  canvas.getContext("webgl2", { alpha: false, antialias: false }) ?? fail("WebGL 2 is required.");
async function uploadWorld() {
  const { points, surface, edges } = await generateWorld(
    Uint8Array.from(atob(WASM_BASE64), (c) => c.charCodeAt(0)),
  );
  // Discrete material IDs use nearest sampling, signed edges interpolate.
  for (const [unit, bytes, filter] of [
    [g.TEXTURE0, surface, g.NEAREST],
    [g.TEXTURE2, edges, g.LINEAR],
  ] as const) {
    g.activeTexture(unit);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 512, 512, 0, g.RGBA, g.UNSIGNED_BYTE, bytes);
    for (const key of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, key, filter);
    for (const key of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, key, g.CLAMP_TO_EDGE);
  }
  g.activeTexture(g.TEXTURE0);
  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, points, g.STATIC_DRAW);
  const dates = new Set<number>();
  return {
    groups: partition(points, dates),
    dates: [...dates].filter((year) => year >= 1850 && year <= 2025),
    count: points.length / SPLAT_BYTES,
  };
}
const { groups, dates, count } = await uploadWorld();
function program(v: string, f: string) {
  const p = g.createProgram() ?? fail("Program allocation failed");
  for (const [type, src] of [
    [g.VERTEX_SHADER, v],
    [g.FRAGMENT_SHADER, f],
  ] as const) {
    const s = g.createShader(type) ?? fail("Shader allocation failed");
    g.shaderSource(s, shaders.common + src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) fail(g.getShaderInfoLog(s) ?? "Shader error");
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) fail(g.getProgramInfoLog(p) ?? "Link error");
  return p;
}
const sky = program(shaders.skyVertex, shaders.skyFragment);
const terrain = program(shaders.terrainVertex, shaders.terrainFragment);
g.useProgram(terrain);
g.uniform1i(g.getUniformLocation(terrain, "edgeField"), 2);
const cloud = program(shaders.cloudVertex, shaders.cloudFragment);

// Mirrors the repr(C) Splat in lib.rs.
function attribute(
  slot: number,
  components: number,
  type: number,
  offset: number,
  normalized = false,
) {
  g.enableVertexAttribArray(slot);
  g.vertexAttribPointer(slot, components, type, normalized, SPLAT_BYTES, offset);
}
attribute(0, 4, g.FLOAT, 0);
attribute(1, 4, g.UNSIGNED_BYTE, 16, true);
attribute(2, 2, g.UNSIGNED_SHORT, 20);
attribute(3, 4, g.BYTE, 24);
const updateShadows = createShadows(
  g,
  program(shaders.shadowVertex, shaders.shadowFragment),
  count,
  dates,
);
for (const receiver of [terrain, cloud]) {
  g.useProgram(receiver);
  g.uniform1i(g.getUniformLocation(receiver, "shadowMap"), 1);
}
let shown = performance.now(),
  hidden = false;
function reveal() {
  shown = performance.now();
  document.body.classList.remove("quiet");
}
window.onpointermove = (e) => {
  if (e.clientY > innerHeight * 0.78) reveal();
};
setTimeout(() => {
  element("aside").style.opacity = "0";
}, 6000);
let x = 0,
  z = -19,
  yaw = 0,
  pitch = 0.175,
  year = 2025,
  target = year,
  playing = false,
  dir = -1,
  last = performance.now();
const keys = new Set<string>();
const timeline = new Timeline(year);
const slider = element<HTMLInputElement>("#time"),
  play = element("#play");
function run(b: boolean) {
  reveal();
  playing = b;
  play.textContent = b ? "Ⅱ" : "▷";
  if (year >= 2024.9) dir = -1;
  if (year <= 1850.1) dir = 1;
}
play.onclick = () => run(!playing);
slider.onfocus = reveal;
slider.oninput = () => {
  run(false);
  target = year = +slider.value;
};
element("#early").onclick = () => {
  run(false);
  target = 1850;
};
element("#late").onclick = () => {
  run(false);
  target = 2025;
};
window.onkeydown = (e) => {
  keys.add(e.code);
  if (e.code === "Digit1" || e.code === "Digit2") {
    run(false);
    year = target = e.code === "Digit1" ? 1895 : 2025;
  }
  if (e.code === "KeyH") {
    hidden = !hidden;
    element("footer").hidden = hidden;
    element("aside").hidden = hidden;
    reveal();
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) run(!playing);
  }
  if (e.code === "KeyR") {
    x = yaw = 0;
    pitch = 0.175;
    z = -19;
  }
};
window.onkeyup = (e) => keys.delete(e.code);
window.onblur = () => keys.clear();
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) {
    yaw += e.movementX * 0.004;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.004));
  }
};
const programs = [sky, terrain, cloud].map((p) => {
  const uniforms = new Map(
    ["res", "cam", "year", "clock", "events[0]", "basis"].map((name) => [
      name,
      g.getUniformLocation(p, name),
    ]),
  );
  return { p, loc: (name: string) => uniforms.get(name) ?? null };
});
function frame(now: number) {
  const elapsed = Math.max(0, (now - last) / 1000),
    dt = Math.min(0.1, elapsed);
  last = now;
  const width = Math.round(innerWidth * Math.min(devicePixelRatio, 1.5)),
    height = Math.round(innerHeight * Math.min(devicePixelRatio, 1.5));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    g.viewport(0, 0, width, height);
  }

  if (playing) {
    target = year = Math.max(1850, Math.min(2025, year + dir * dt * 9));
    if (year === 1850 || year === 2025) run(false);
  } else year += Math.sign(target - year) * Math.min(Math.abs(target - year), dt * 54);
  timeline.advance(Math.round(year), elapsed);
  slider.valueAsNumber = playing ? year : target;
  element("#year").textContent = String(Math.round(year));
  if (playing || target !== year) reveal();
  document.body.classList.toggle("quiet", now - shown > 4200);
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch);
  const f = Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
    r = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  x = Math.max(-47, Math.min(19, x + (s * f + c * r) * dt * 9));
  z = Math.max(-30, Math.min(61, z + (c * f - s * r) * dt * 9));
  updateShadows(timeline);
  g.clear(g.DEPTH_BUFFER_BIT);
  for (const { p, loc } of programs) {
    g.useProgram(p);
    g.uniform2f(loc("res"), width, height);
    g.uniform3f(loc("cam"), x, 1.8 - 0.003 * z, z);
    g.uniform1f(loc("year"), Math.round(year));
    g.uniform1f(loc("clock"), now * 0.001);
    g.uniform4fv(loc("events[0]"), timeline.weights);
    g.uniformMatrix3fv(loc("basis"), false, [c, 0, -s, -s * u, v, -c * u, s * v, u, c * v]);
    if (p === sky) {
      g.disable(g.DEPTH_TEST);
      g.disable(g.BLEND);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (p === terrain) {
      g.enable(g.DEPTH_TEST);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 802 * 400);
    } else {
      g.enable(g.DEPTH_TEST);
      g.enable(g.BLEND);
      g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
      drawVisible(
        groups,
        { x, z, yaw, pitch },
        canvas.width / canvas.height,
        timeline,
        (first, count) => g.drawArrays(g.POINTS, first, count),
      );
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
