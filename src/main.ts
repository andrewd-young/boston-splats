import { groundCells } from "./terrain/groundCells.ts";
import { breeze } from "./render/wind.ts";
import { sound } from "./audio/sound.ts";
import { footsteps } from "./vegetation/footsteps.ts";
import { timeControl } from "./viewer/time.ts";
import { gpuFence, pacing } from "./viewer/pacing.ts";
import { framerate } from "./viewer/framerate.ts";
import { presentation } from "./render/presentation.ts";
import { meadow } from "./vegetation/grass.ts";
import { river } from "./terrain/river.ts";
import { city as neighborhood } from "./neighborhoods/index.ts";
import { lampKit, streetLights } from "./streets/lamps.ts";
import * as T from "three";

import { district } from "./generation/district.ts";
import { ground } from "./terrain/ground.ts";
import { tiles } from "./render/tiles.ts";
import { interiors } from "./render/interiors.ts";
import { walk } from "./viewer/walk.ts";
import { daylight } from "./render/daylight.ts";
import { loadTextures } from "./render/textures.ts";
import { streetscape } from "./render/material.ts";
const status = document.querySelector("output")!;
const stage = status.querySelector("span")!;
const progress = status.querySelector("progress")!;
async function loading(message: string) {
  performance.mark(message);
  stage.textContent = message;
  progress.value++;
  // Give the browser a paint between synchronous generation stages.
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}
async function boot() {
  const renderer = new T.WebGLRenderer();
  document.body.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  // All views share one solid shadow map and one canopy coverage pass.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.18, 1300);
  const { profile, load, lamps } = neighborhood;
  const { start } = profile;
  const clock = timeControl(1015);
  const sky = daylight(scene, clock());
  const [[map, paving], light, kit, textures] = await Promise.all([
    Promise.all([load(), neighborhood.paving()]).then(async ([data, paving]) => {
      await loading("Laying out Boston…");
      return [district(data, profile, paving?.trails), paving] as const;
    }),
    sky,
    sky.then((light) => lampKit(lamps, light)),
    loadTextures(renderer),
  ]);
  await loading("Paving streets and paths…");
  const terrain = ground(map, paving);
  await loading("Lighting the city…");
  const street = streetscape(map, light, textures);
  const { material, foliage, bark, seconds, glazing, carGlass, updateReflections, surroundings } =
    street;
  scene.add(groundCells(terrain.batch.mesh(material)));
  // Detail generators outlive the ground builder. Drop its staging arrays.
  terrain.batch.clear();

  const illuminate = streetLights(scene, map.sites, light);
  const blades = meadow(map, scene);

  await loading("Building Newbury Street…");
  const { prepare, update, veil, relight } = tiles(
    terrain,
    map,
    start,
    scene,
    material,
    foliage,
    bark,
    glazing,
    carGlass,
    light,
    kit,
    seconds,
  );
  const rooms = interiors(map, scene, light, street, renderer, veil, relight);
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const hear = sound(map, terrain.surface);
  const water = river(map, light);
  if (water) scene.add(water);

  const display = presentation(renderer, scene, camera, light, surroundings);
  let relightAt = Infinity;
  let previous: number | undefined;
  let width = 0,
    height = 0,
    dpr = 0;
  await loading("Opening the view…");
  const atlas = document.querySelector("dialog")!;
  const rate = framerate();
  const pace = pacing(),
    fence = gpuFence(renderer.getContext() as WebGL2RenderingContext);
  document.addEventListener("visibilitychange", () => {
    previous = undefined;
    rate.reset();
    pace.reset();
  });
  let restored = false;
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    previous = undefined;
    restored = true;
  });
  renderer.setAnimationLoop((time) => {
    if (atlas.open) {
      previous = undefined;
      rate.reset();
      pace.reset();
      return;
    }
    if (!pace.due(time, fence.passed)) return;
    const elapsed = previous === undefined ? 0 : (time - previous) * 0.001;
    previous = time;
    rate.tick(time);
    if (width !== innerWidth || height !== innerHeight || dpr !== devicePixelRatio) {
      width = innerWidth;
      height = innerHeight;
      dpr = devicePixelRatio;
      // Bound the multisampled HDR and depth buffers on high-density displays.
      renderer.setPixelRatio(Math.min(dpr, Math.sqrt(2_100_000 / (width * height))));
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    // Movement subdivides collision checks. Keep pace through slow frames while bounding stalls.
    const p = move(Math.min(0.25, elapsed));
    breeze.advance(Math.min(elapsed, 0.25));
    const relit = light.update(clock());
    if (relit) {
      relightAt = time + 100;
      document.body.classList.toggle("night", light.uniforms.night.value > 0.5);
    }
    const { refresh, streamed, jumped } = update(camera);
    const yaw = -camera.rotation.y;
    const reopened = rooms(p.x, p.z, p.level, [Math.sin(yaw), Math.cos(yaw)], elapsed, relit);
    hear(p.x, p.z, p.level, -camera.rotation.y, p.footfall, light.uniforms.night.value);
    footsteps(p.x, p.z, p.level, seconds.value);
    blades(p.x, p.z);
    illuminate(p.x, p.z);
    const movedSun = light.follow(p.x, p.z);
    // A restored context has lost the cached targets even at a fixed sun angle.
    const reset = jumped || restored;
    light.clouds.render(renderer, camera, light.dir, jumped, street.capturing, restored);
    light.crowns.render(renderer, scene);
    renderer.shadowMap.needsUpdate = movedSun || streamed || refresh || reopened || restored;
    if (water) water.visible = false;
    // Let the sun track the slider immediately. Once it settles, rebuild
    // reflections one face per frame without rebaking static contact shadows.
    const relight = time >= relightAt;
    if (relight || reset) relightAt = Infinity;
    updateReflections(renderer, scene, camera, refresh, reset, relight);
    if (water && profile.waterfront) {
      water.visible = profile.waterfront.visible(p.x, p.z);
    }
    display(time, Math.min(0.08, elapsed), reset);
    fence.mark();
    restored = false;
    if (!status.hidden) {
      performance.mark("First frame submitted");
      status.hidden = true;
      document.querySelector("nav")!.hidden = false;
    }
  });
}
boot().catch((error) => {
  progress.hidden = true;
  stage.textContent = "Boston couldn’t load. Check your connection and WebGL2 support.";
  const retry = document.createElement("button");
  retry.textContent = "Reload";
  retry.onclick = () => location.reload();
  stage.append(retry);
  throw error;
});
