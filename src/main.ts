import { footsteps } from "./vegetation/footsteps.ts";
import { timeControl } from "./viewer/time.ts";
import { presentation } from "./render/presentation.ts";
import { meadow } from "./vegetation/grass.ts";
import { river } from "./terrain/river.ts";
import { city as neighborhood } from "./neighborhoods/index.ts";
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
  // All views share one solid shadow map and one canopy coverage pass.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.18, 1300);
  const { profile, data, lamps } = neighborhood;
  const { start } = profile;
  const clock = timeControl(1015);
  const light = await daylight(scene, clock());
  const map = district(data, profile),
    { material, foliage, seconds, glazing, updateReflections, surroundings } = await streetscape(
      map,
      light,
    );
  const terrain = ground(map);
  scene.add(terrain.batch.mesh(material));
  // Detail generators outlive the ground builder. Drop its staging arrays.
  terrain.batch.clear();

  const illuminate = streetLights(scene, map.sites, light);
  const blades = meadow(map, scene);

  const { prepare, update } = tiles(
    terrain,
    map,
    start,
    scene,
    material,
    foliage,
    glazing,
    light,
    await lampKit(lamps, light),
    seconds,
  );
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const water = river(map, light);
  if (water) scene.add(water);

  const display = presentation(renderer, scene, camera, light, surroundings);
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
      renderer.setPixelRatio(Math.min(dpr, Math.sqrt(2_100_000 / (width * height))));
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const dt = previous ? Math.min(0.25, (time - previous) * 0.001) : 0;
    const p = move(dt);
    previous = time;
    seconds.value = time * 0.001;
    if (light.update(clock())) recapture = true;
    const { refresh, streamed, jumped } = update(camera, seconds.value);
    footsteps(p.x, p.z, p.level, seconds.value);
    blades(p.x, p.z, seconds.value);
    illuminate(p.x, p.z);
    const movedSun = light.follow(p.x, p.z);
    light.crowns.render(renderer, scene);
    renderer.shadowMap.needsUpdate = movedSun || streamed || refresh;
    if (water) water.visible = false;
    const relight = recapture && (refresh || time - lastCapture > 120);
    if (refresh || relight) {
      lastCapture = time;
      recapture = false;
    }
    updateReflections(renderer, scene, camera, refresh, jumped || relight);
    if (water && profile.waterfront) {
      water.visible = profile.waterfront.visible(p.x, p.z);
      water.material.uniforms.time.value = seconds.value;
    }
    display(time, Math.min(0.08, dt), jumped);
    status.hidden = true;
  });
}
boot().catch((error) => {
  status.textContent = "Unable to load the scene. Check WebGL2 support.";
  throw error;
});
