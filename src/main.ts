import { cells, terrainMesh } from "./terrain.ts";
import { backBay, copley, travel } from "./travel.ts";
import { atlas } from "./atlas.ts";
import { solidCoverage, tileCache } from "./tiles.ts";
import { temporalHistory } from "./temporal.ts";
import { setLighting } from "./lighting.ts";
import { windField } from "./wind.ts";
import { createProbes } from "./probes.ts";
import { frameMeter } from "./timing.ts";
import { createShadows } from "./shadows.ts";
import { SPLAT_BYTES, generateWorld, moveOnMap } from "./world.ts";
import { partition, drawVisible, FACADE_RANGE } from "./visibility.ts";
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
  canvas.getContext("webgl2", { alpha: false, antialias: true, stencil: true }) ??
  fail("WebGL 2 is required.");
const district = location.hash !== "#square";
const squareVAO = g.createVertexArray() ?? fail("Square allocation failed");
const lampVAO = g.createVertexArray() ?? fail("Square lamp allocation failed");
let lampCount = 0;
let lampGroups: ReturnType<typeof partition> = [];
type LoadedWorld = Awaited<ReturnType<typeof generateWorld>>;
function upload(
  { points, incident, lamps, edges, surface, map, squareMeshes }: LoadedWorld,
  local: boolean,
) {
  g.bindVertexArray(local ? squareVAO : null);
  for (const [unit, bytes, internal, format] of [
    [local ? g.TEXTURE10 : g.TEXTURE0, surface, g.R8, g.RED],
    [local ? g.TEXTURE11 : g.TEXTURE2, edges, g.RGBA8, g.RGBA],
    [local ? g.TEXTURE12 : g.TEXTURE5, lamps, g.RG8, g.RG],
    ...(!local ? [[g.TEXTURE4, windField(512), g.RG8, g.RG] as const] : []),
  ] as const) {
    g.activeTexture(unit);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    const side = bytes === lamps || (map && unit !== g.TEXTURE4) ? 2048 : 512;
    g.texImage2D(g.TEXTURE_2D, 0, internal, side, side, 0, format, g.UNSIGNED_BYTE, bytes);
    for (const key of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, key, g.LINEAR);
    for (const key of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, key, unit === g.TEXTURE4 ? g.REPEAT : g.CLAMP_TO_EDGE);
  }
  g.activeTexture(g.TEXTURE0);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, incident, g.STATIC_DRAW);
  g.enableVertexAttribArray(3);
  g.vertexAttribPointer(3, 1, g.UNSIGNED_BYTE, true, 0, 0);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, points, g.STATIC_DRAW);
  bindPoints();
  if (!map) {
    const meshes = Array.from(squareMeshes(), (mesh) => mesh.slice());
    lampCount = meshes.reduce((count, mesh) => count + mesh.length / SPLAT_BYTES, 0);
    g.bindVertexArray(lampVAO);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, lampCount * SPLAT_BYTES, g.STATIC_DRAW);
    lampGroups = [];
    let start = 0;
    for (const mesh of meshes) {
      g.bufferSubData(g.ARRAY_BUFFER, start * SPLAT_BYTES, mesh);
      for (const group of partition(mesh, true)) {
        lampGroups.push({ ...group, i: group.i + start, end: group.end + start });
      }
      start += mesh.length / SPLAT_BYTES;
    }
    bindPoints();
  }
  g.bindVertexArray(null);
}
let groups: ReturnType<typeof partition> = [];
const world = await generateWorld(
  Uint8Array.from(atob(WASM_BASE64), (c) => c.charCodeAt(0)),
  district,
  (square) => {
    groups = partition(square.points);
    upload(square, true);
  },
);
const { map, points } = world;
upload(world, false);
if (!district) groups = partition(points);
const squareCount = groups.find((group) => group.lawn)?.i ?? groups.at(-1)!.end;
function drawCasters() {
  if (district) {
    g.drawArrays(g.POINTS, 0, points.length / SPLAT_BYTES);
    g.bindVertexArray(squareVAO);
  }
  g.drawArrays(g.POINTS, 0, squareCount);
  g.bindVertexArray(null);
}
function program(v: string, f: string, wide = district) {
  const p = g.createProgram() ?? fail("Program allocation failed");
  for (const [type, src] of [
    [g.VERTEX_SHADER, v],
    [g.FRAGMENT_SHADER, f],
  ] as const) {
    const s = g.createShader(type) ?? fail("Shader allocation failed");
    g.shaderSource(
      s,
      shaders.common.replace(
        "const bool district = false;",
        "const bool district = " + String(wide) + ";",
      ) + src,
    );
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) fail(g.getShaderInfoLog(s) ?? "Shader error");
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) fail(g.getProgramInfoLog(p) ?? "Link error");
  return p;
}
const diffusion = program(shaders.fullscreenVertex, shaders.diffusion);
const scene = g.createTexture() ?? fail("Diffusion texture allocation failed");
g.activeTexture(g.TEXTURE6);
g.bindTexture(g.TEXTURE_2D, scene);
for (const axis of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
  g.texParameteri(g.TEXTURE_2D, axis, g.CLAMP_TO_EDGE);
g.useProgram(diffusion);
g.uniform1i(g.getUniformLocation(diffusion, "scene"), 6);
const temporal = temporalHistory(g, diffusion);
let taa = true;
const taaLabel = element("#taa");
const sky = program(shaders.fullscreenVertex, shaders.skyFragment);
const terrain = program(shaders.terrainVertex, shaders.terrainFragment);
const drawGround = terrainMesh(g);
g.useProgram(terrain);
g.uniform1i(g.getUniformLocation(terrain, "cells"), cells);
g.uniform1i(g.getUniformLocation(terrain, "edgeField"), 2);
const solid = program(shaders.solidVertex, shaders.solidFragment);
const meshCoverage = g.getUniformLocation(solid, "meshCoverage");
const cloud = program(shaders.cloudVertex, shaders.cloudFragment);
const multisampled = Number(g.getParameter(g.SAMPLES)) > 1;
g.useProgram(cloud);
g.uniform1f(g.getUniformLocation(cloud, "facadeRange"), FACADE_RANGE);
g.uniform1i(g.getUniformLocation(cloud, "multisampled"), Number(multisampled));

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
function bindPoints() {
  attribute(0, 4, g.FLOAT, 0);
  attribute(1, 4, g.UNSIGNED_BYTE, 16, true);
  attribute(2, 4, g.BYTE, 20);
}
const lodInterval = g.getUniformLocation(cloud, "lodInterval");
g.uniform2f(lodInterval, 0, 1);
const cloudMeshCoverage = g.getUniformLocation(cloud, "meshCoverage");
const drawDistrict = map
  ? tileCache(g, map, points, bindPoints, (lo, hi, mesh = 0) => {
      g.uniform2f(lodInterval, lo, hi);
      g.uniform1f(cloudMeshCoverage, mesh);
    })
  : null;
const spray = program(shaders.sprayVertex, shaders.sprayFragment);
const shadow = program(shaders.shadowVertex, shaders.shadowFragment);
const solidCaster = g.getUniformLocation(shadow, "solidCaster");
const probe = program(shaders.probeVertex, shaders.probeFragment);
const localShadow = district ? program(shaders.shadowVertex, shaders.shadowFragment, false) : null;
for (const [p, unit] of [
  [shadow, 2],
  ...(localShadow ? [[localShadow, 11] as const] : []),
] as const) {
  g.useProgram(p);
  g.uniform1i(g.getUniformLocation(p, "edgeField"), unit);
  g.uniform1i(g.getUniformLocation(p, "squareEdges"), 11);
}
function squareCasters(p: WebGLProgram) {
  const replace = g.getUniformLocation(p, "replaceCasters");
  const solid = g.getUniformLocation(p, "solidCaster");
  return () => {
    g.uniform1i(replace, 1);
    if (district) g.bindVertexArray(squareVAO);
    g.drawArrays(g.POINTS, 0, squareCount);
    g.uniform1i(replace, 0);
    g.uniform1i(solid, 1);
    g.bindVertexArray(lampVAO);
    g.drawArrays(g.TRIANGLES, 0, lampCount);
    g.bindVertexArray(null);
    g.uniform1i(solid, 0);
  };
}
const redrawShadows = createShadows(g, shadow, district ? drawCasters : squareCasters(shadow));
const redrawLocal = localShadow
  ? createShadows(g, localShadow, squareCasters(localShadow), g.TEXTURE13)
  : null;
let shadowX = Infinity,
  shadowZ = Infinity,
  shadowTime = -1;
const redrawClose = drawDistrict
  ? createShadows(
      g,
      shadow,
      () => {
        drawDistrict.ready(shadowX, shadowZ, true);
        g.uniform1i(solidCaster, 1);
        drawDistrict.solidCasters(shadowX, shadowZ);
        g.uniform1i(solidCaster, 0);
      },
      g.TEXTURE14,
      2048,
    )
  : null;
const redrawProbes = createProbes(g, probe, drawCasters, district ? 4 : 3);
for (const receiver of [terrain, cloud, probe, spray, solid]) {
  g.useProgram(receiver);
  g.uniform1f(g.getUniformLocation(receiver, "assembly"), 1);
  g.uniform1i(g.getUniformLocation(receiver, "lampField"), 5);
  g.uniform1i(g.getUniformLocation(receiver, "edgeField"), 2);
  g.uniform1i(g.getUniformLocation(receiver, "probes"), 3);
  g.uniform1i(g.getUniformLocation(receiver, "shadowMap"), 1);
  g.uniform1i(g.getUniformLocation(receiver, "closeDepth"), 14);
  g.uniform1i(g.getUniformLocation(receiver, "localShadowMap"), 13);
  g.uniform1i(g.getUniformLocation(receiver, "squareField"), 10);
  g.uniform1i(g.getUniformLocation(receiver, "squareEdges"), 11);
  g.uniform1i(g.getUniformLocation(receiver, "squareLamps"), 12);
}
// Allocate the scene texture on the first frame even at the default canvas size.
canvas.width = 0;
const meter = frameMeter(element("output"));
document.addEventListener("visibilitychange", meter.reset);
const hint = element("aside");
let shown = performance.now();
const views = district ? backBay : copley;
let [, x, z, yaw, pitch] = views[0];
let floorHeight = map?.deck(x, z) ?? 0;
let last = performance.now();
const trip = travel((stop) => {
  [, x, z, yaw, pitch] = stop;
  floorHeight = map?.deck(x, z) ?? 0;
  temporal.reset();
  meter.reset();
});
const panel = element("#sun");
const slider = element<HTMLInputElement>("#hour");
const timeLabel = element("time");
let renderedMinutes = -1;
function toggleTime() {
  panel.hidden = !panel.hidden;
  if (panel.hidden) slider.blur();
  shown = -Infinity;
}
function visit(index?: number) {
  if (index !== undefined && !views[index]) return;
  if (!panel.hidden) toggleTime();
  trip.start(performance.now(), index === undefined ? undefined : views[index]);
  shown = -Infinity;
}
const guide = map ? atlas(map.plan, views, visit) : null;
if (!guide) element("#places").textContent = "1 Square / 2 Boylston / 3 Fountain";
const keys = new Set<string>();
window.onkeydown = (e) => {
  if (guide && e.code === "KeyM") {
    if (!e.repeat) {
      keys.clear();
      guide.toggle();
      shown = -Infinity;
    }
    return;
  }
  if (document.querySelector("dialog")?.open) {
    if (/^Digit[1-9]$/.test(e.code)) {
      guide?.toggle();
      visit(Number(e.code.at(-1)) - 1);
    }
    return;
  }
  keys.add(e.code);
  if (e.code === "BracketLeft" || e.code === "BracketRight") {
    if (panel.hidden) toggleTime();
    slider.valueAsNumber =
      (slider.valueAsNumber + (e.code === "BracketLeft" ? -15 : 15) + 1440) % 1440;
  }
  if (e.repeat) return;
  if (e.code === "KeyT" || (e.code === "Escape" && !panel.hidden)) toggleTime();
  if (e.code === "KeyY") {
    taa = !taa;
    temporal.reset();
    meter.reset();
    shown = performance.now();
  }
  if (e.code === "KeyF") meter.toggle();
  if (e.code === "KeyC") {
    location.hash = district ? "square" : "";
    location.reload();
    return;
  }
  const key = e.code === "KeyR" ? 1 : Number(e.code.replace("Digit", ""));
  if (key) visit(key - 1);
  if (e.code === "KeyH") shown = performance.now() - shown < 5500 ? -Infinity : performance.now();
  if (e.code === "Space") {
    e.preventDefault();
    visit();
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
const programs = [sky, cloud, terrain, solid, spray].map((p) => {
  g.useProgram(p);
  g.uniform1i(g.getUniformLocation(p, "flowField"), 4);
  const uniforms = new Map(
    ["res", "cam", "assembly", "clock", "basis"].map((name) => [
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
    meter.reset();
    canvas.width = width;
    canvas.height = height;
    g.activeTexture(g.TEXTURE6);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, width, height, 0, g.RGB, g.UNSIGNED_BYTE, null);
    g.viewport(0, 0, width, height);
    temporal.resize(width, height);
  }

  const minutes = slider.valueAsNumber;
  if (minutes !== renderedMinutes) {
    temporal.reset();
    setLighting(g, [shadow, probe, sky, terrain, cloud, spray, solid], minutes);
    if (localShadow) setLighting(g, [localShadow], minutes);
    redrawLocal?.();
    redrawShadows();
    redrawProbes();
    renderedMinutes = minutes;
    timeLabel.textContent = [Math.floor(minutes / 60), minutes % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    slider.setAttribute("aria-valuetext", timeLabel.textContent);
  }
  meter.tick(performance.now(), width, height);
  hint.style.opacity = now - shown < 5500 ? "1" : "0";
  const assembly = trip.frame(now);
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch);
  const f = Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
    r = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  const stride = assembly === 1 ? dt * 9 : 0;
  const nextX = x + (s * f + c * r) * stride;
  const nextZ = z + (c * f - s * r) * stride;
  if (!map) {
    x = Math.max(-82, Math.min(19, nextX));
    z = Math.max(-64, Math.min(61, nextZ));
  } else {
    [x, z] = moveOnMap(map, x, z, nextX, nextZ, floorHeight);
    floorHeight = map.deck(x, z, floorHeight);
  }
  guide?.locate(x, z, yaw);
  if (
    redrawClose &&
    drawDistrict &&
    (minutes !== shadowTime || Math.hypot(x - shadowX, z - shadowZ) > 11) &&
    drawDistrict.ready(x, z)
  ) {
    shadowX = x;
    shadowZ = z;
    shadowTime = minutes;
    for (const receiver of [terrain, cloud, spray, solid, shadow]) {
      g.useProgram(receiver);
      g.uniform3f(g.getUniformLocation(receiver, "closeRegion"), x, z, 96);
    }
    redrawClose();
    g.uniform3f(g.getUniformLocation(shadow, "closeRegion"), 0, 0, 0);
  }
  const basis = new Float32Array([c, 0, -s, -s * u, v, -c * u, s * v, u, c * v]);
  const eye = 1.8 + Math.max(-0.36, Math.min(0.36, -0.003 * z)) + floorHeight;
  const camera = { x, z, yaw, pitch, eye };
  const aspect = width / height;
  const lampCoverage = solidCoverage(assembly);
  g.clear(g.DEPTH_BUFFER_BIT);
  for (const { p, loc } of programs) {
    g.useProgram(p);
    g.uniform2f(loc("res"), width, height);
    g.uniform3f(loc("cam"), x, eye, z);
    g.uniform1f(loc("assembly"), assembly);
    g.uniform1f(loc("clock"), now * 0.001);
    g.uniformMatrix3fv(loc("basis"), false, basis);
    if (p === sky) {
      g.disable(g.DEPTH_TEST);
      g.disable(g.BLEND);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (p === terrain) {
      g.enable(g.DEPTH_TEST);
      drawGround();
    } else if (p === solid) {
      drawDistrict?.surfaces(camera, aspect, (coverage) => g.uniform1f(meshCoverage, coverage));
      if (lampCoverage > 0) {
        g.uniform1f(meshCoverage, lampCoverage);
        g.bindVertexArray(lampVAO);
        drawVisible(lampGroups, camera, aspect, false, (first, count) => {
          g.drawArrays(g.TRIANGLES, first, count);
        });
        g.bindVertexArray(null);
      }
    } else if (p === spray) {
      if (assembly > 0.56 && Math.hypot(x + 37, z - 58) < 95) {
        g.enable(g.DEPTH_TEST);
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        g.depthMask(false);
        g.drawArrays(g.POINTS, 0, 3 * 1850);
        g.depthMask(true);
      }
    } else {
      g.enable(g.DEPTH_TEST);
      // A partially covered leaf may occlude only the samples it actually covers.
      g.disable(g.BLEND);
      if (multisampled) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
      drawDistrict?.(camera, aspect, assembly);
      g.uniform1f(cloudMeshCoverage, lampCoverage);
      if (district) g.bindVertexArray(squareVAO);
      drawVisible(groups, camera, aspect, assembly < 1, (first, count, instances) =>
        g.drawArraysInstanced(g.POINTS, first, count, instances),
      );
      if (district) g.bindVertexArray(null);
      if (multisampled) g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    }
  }
  g.activeTexture(g.TEXTURE6);
  // Resolve coverage before diffusing the highlights, leaving the UI crisp.
  g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
  g.generateMipmap(g.TEXTURE_2D);
  g.disable(g.DEPTH_TEST);
  g.disable(g.BLEND);
  g.useProgram(diffusion);
  temporal.resolve(
    width,
    height,
    { x, z, yaw, pitch, basis, eye },
    taa && assembly === 1 && elapsed < 0.15,
  );
  const state = temporal.supported ? (taa ? "on" : "off") : "unavailable";
  if (taaLabel.textContent !== state) taaLabel.textContent = state;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
