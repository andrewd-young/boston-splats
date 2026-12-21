import { exposure } from "./exposure.ts";
import { meadow } from "./grass.ts";
import { river } from "./river.ts";
import { backBay } from "./backBay.ts";
import { GaussianSplatRenderer } from "gaussian-splat-lite";
import { lampKit } from "./lamps.ts";
import * as T from "three";
import "./style.css";
import { district, start } from "./district.ts";
import { ground } from "./ground.ts";
import { tiles } from "./tiles.ts";
import { walk } from "./walk.ts";
import { daylight } from "./daylight.ts";
import { streetscape } from "./material.ts";
const status = document.querySelector("output")!;
async function boot() {
  const renderer = new T.WebGLRenderer({ antialias: true });
  document.body.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.08, 1300);
  const map = district(backBay),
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
    await lampKit(),
  );
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const foliage = new GaussianSplatRenderer({ renderer, preBlurAmount: 0.12 });
  const water = river(map, light.dir, foliage);
  scene.add(foliage, water);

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
      water.visible = false;
      capture(renderer, scene, camera);
      foliage.visible = true;
    }
    water.visible = p.x < -385;
    water.material.uniforms.time.value = time * 0.001;
    adapt(time, dt);
    renderer.render(scene, camera);
    status.hidden = true;
  });
}
boot().catch((error) => {
  status.textContent = "Unable to load the scene. Check WebGL2 support.";
  throw error;
});
