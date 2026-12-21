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
    camera = new T.PerspectiveCamera(64, 1, 0.08, 1300);
  const map = district(backBay),
    { material, capture } = streetscape(map);
  scene.add(ground(map).mesh(material));

  const light = daylight(scene, 618);
  const { prepare, update } = tiles(map, start, scene, material, light.dir, await lampKit());
  const move = walk(camera, renderer.domElement, map, start, prepare);
  const foliage = new GaussianSplatRenderer({ renderer });
  scene.add(foliage);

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
    const p = move(Math.min(0.08, (time - previous) * 0.001));
    previous = time;
    const refresh = update(p.x, p.z, time * 0.001);
    light.follow(p.x, p.z);
    if (refresh) {
      foliage.visible = false;
      capture(renderer, scene, camera);
      foliage.visible = true;
    }
    renderer.render(scene, camera);
    status.hidden = true;
  });
}
boot().catch((error) => {
  status.textContent = "Unable to load the scene. Check WebGL2 support.";
  throw error;
});
