import { exposure } from "./render/exposure.ts";
import { meadow } from "./vegetation/grass.ts";
import { river } from "./terrain/river.ts";
import { backBay as neighborhood } from "./neighborhoods/back-bay/index.ts";
import { GaussianSplatRenderer } from "gaussian-splat-lite";
import { lampKit } from "./streets/lamps.ts";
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
  const renderer = new T.WebGLRenderer({ antialias: true });
  document.body.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.08, 1300);
  const { profile, data, lamps } = neighborhood;
  const { start } = profile;
  const map = district(data, profile),
    { material, capture, surroundings } = await streetscape(map);
  const adapt = exposure(renderer, camera, surroundings);
  const terrain = ground(map);
  scene.add(terrain.batch.mesh(material));

  const blades = meadow(map, scene);
  const light = daylight(scene, 924);
  const { prepare, update } = tiles(
    terrain.details,
    map,
    start,
    scene,
    material,
    light.dir,
    await lampKit(lamps),
  );
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const foliage = new GaussianSplatRenderer({ renderer, preBlurAmount: 0.12 });
  const water = river(map, light.dir, foliage);
  scene.add(foliage);
  if (water) scene.add(water);

  let previous = 0,
    width = 0,
    height = 0,
    dpr = 0;
  renderer.setAnimationLoop((time) => {
    if (width !== innerWidth || height !== innerHeight || dpr !== devicePixelRatio) {
      width = innerWidth;
      height = innerHeight;
      dpr = devicePixelRatio;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const dt = Math.min(0.08, (time - previous) * 0.001);
    const p = move(dt);
    previous = time;
    const refresh = update(camera.position, time * 0.001);
    blades(p.x, p.z, time * 0.001);
    light.follow(p.x, p.z);
    if (refresh) {
      foliage.visible = false;
      if (water) water.visible = false;
      capture(renderer, scene, camera);
      foliage.visible = true;
    }
    if (water && profile.waterfront) {
      water.visible = profile.waterfront.visible(p.x, p.z);
      water.material.uniforms.time.value = time * 0.001;
    }
    adapt(time, dt);
    renderer.render(scene, camera);
    status.hidden = true;
  });
}
boot().catch((error) => {
  status.textContent = "Unable to load the scene. Check WebGL2 support.";
  throw error;
});
