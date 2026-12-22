import { timeControl } from "./viewer/time.ts";
import { presentation } from "./render/presentation.ts";
import { exposure } from "./render/exposure.ts";
import { meadow } from "./vegetation/grass.ts";
import { river } from "./terrain/river.ts";
import { backBay as neighborhood } from "./neighborhoods/back-bay/index.ts";
import { GaussianSplatRenderer } from "gaussian-splat-lite";
import { lampKit, streetLights } from "./streets/lamps.ts";
import * as T from "three";
import "./style.css";
import { district } from "./generation/district.ts";
import { ground } from "./terrain/ground.ts";
import { tiles } from "./render/tiles.ts";
import { walk } from "./viewer/walk.ts";
import { daylight } from "./render/daylight.ts";
import { streetscape } from "./render/material.ts";
const status = document.querySelector("output")!;
async function boot() {
  const renderer = new T.WebGLRenderer();
  document.body.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  // The sun follows the viewer, not the six cube cameras. Share one
  // animated shadow map across all views of this simulation step.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.08, 1300);
  const { profile, data, lamps } = neighborhood;
  const { start } = profile;
  const clock = timeControl(1015);
  const light = await daylight(scene, clock());
  const map = district(data, profile),
    { material, seconds, glazing, capture, surroundings } = await streetscape(map, light);
  const adapt = exposure(renderer, camera, surroundings);
  const terrain = ground(map);
  scene.add(terrain.batch.mesh(material));
  // Detail generators outlive the ground builder. Drop its staging arrays.
  terrain.batch.clear();

  const illuminate = streetLights(scene, map.sites, light);
  const blades = meadow(map, scene);

  const { prepare, update } = tiles(
    terrain.details,
    map,
    start,
    scene,
    material,
    glazing,
    light,
    await lampKit(lamps, light),
    seconds,
  );
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const foliage = new GaussianSplatRenderer({ renderer, preBlurAmount: 0.12 });
  const water = river(map, light, foliage);
  scene.add(foliage);
  if (water) scene.add(water);

  const display = presentation(renderer, scene, camera, light);
  let recapture = false,
    lastCapture = -Infinity;
  let previous = 0,
    width = 0,
    height = 0,
    dpr = 0;
  renderer.setAnimationLoop((time) => {
    if (width !== innerWidth || height !== innerHeight || dpr !== devicePixelRatio) {
      width = innerWidth;
      height = innerHeight;
      dpr = devicePixelRatio;
      // Bound the multisampled HDR and depth buffers on high-density displays.
      renderer.setPixelRatio(Math.min(dpr, Math.sqrt(3200000 / (width * height))));
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const dt = Math.min(0.08, (time - previous) * 0.001);
    const p = move(dt);
    previous = time;
    seconds.value = time * 0.001;
    if (light.update(clock())) recapture = true;
    const refresh = update(camera, time * 0.001);
    blades(p.x, p.z, time * 0.001);
    illuminate(p.x, p.z);
    light.follow(p.x, p.z);
    renderer.shadowMap.needsUpdate = true;
    if (refresh || (recapture && time - lastCapture > 120)) {
      lastCapture = time;
      recapture = false;
      foliage.visible = false;
      if (water) water.visible = false;
      capture(renderer, scene, camera, refresh);
      foliage.visible = true;
    }
    if (water && profile.waterfront) {
      water.visible = profile.waterfront.visible(p.x, p.z);
      water.material.uniforms.time.value = time * 0.001;
    }
    adapt(time, dt);
    display();
    status.hidden = true;
  });
}
boot().catch((error) => {
  status.textContent = "Unable to load the scene. Check WebGL2 support.";
  throw error;
});
