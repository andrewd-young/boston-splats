import { reflectionBounds } from "./reflectionBounds.ts";
import { Water } from "three/addons/objects/Water.js";
import type { Daylight } from "../render/daylight.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";
import { Batch } from "../render/geometry.ts";

import { breeze } from "../render/wind.ts";
import wind from "../shaders/wind.glsl?raw";
import { cloudLight } from "../render/clouds.ts";
import shadow from "../shaders/cloudShadow.glsl?raw";
import fragment from "../shaders/river.glsl?raw";

export function river(map: District, light: Daylight) {
  const config = map.profile.waterfront;
  if (!config || !map.reflectiveWater.length) return;
  const [x0, z0, x1, z1] = config.shoreBounds;
  const bed = new Batch();
  const bank = document.createElement("canvas");
  bank.width = x1 - x0;
  bank.height = z1 - z0;
  const ctx = bank.getContext("2d")!;
  ctx.translate(-x0, -z0);
  ctx.fillStyle = "black";
  ctx.fillRect(x0, z0, bank.width, bank.height);
  ctx.beginPath();
  for (const rings of map.reflectiveWater) {
    bed.cap(rings, 0, 0);
    for (const ring of rings) {
      ring.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.closePath();
    }
  }
  for (const width of [42, 18, 8, 4, 2]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = "rgba(255,255,255,.33)";
    ctx.stroke();
  }
  const shore = new T.CanvasTexture(bank);
  shore.flipY = false;
  const geo = new T.BufferGeometry(),
    coords = bed.positions;
  for (let i = 0; i < coords.length; i += 3) {
    coords[i + 1] = -coords[i + 2];
    coords[i + 2] = 0;
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  geo.setIndex(bed.indices);
  geo.computeVertexNormals();
  const mesh = new Water(geo, { textureWidth: 896, textureHeight: 512, sunDirection: light.dir });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = config.level;
  mesh.material.uniforms.shoreGrid = { value: new T.Vector4(x0, z0, bank.width, bank.height) };
  mesh.material.uniforms.exposureBand = {
    value: new T.Vector4(...config.exposureAxis, ...config.shelteredRange),
  };
  Object.assign(mesh.material.uniforms, light.uniforms, breeze.uniforms, cloudLight);
  mesh.material.uniforms.shore = { value: shore };
  mesh.material.fragmentShader = wind + shadow + fragment;
  const target = mesh.material.uniforms.mirrorSampler.value.renderTarget as T.RenderTarget;
  const bounds = reflectionBounds(geo, config.level, mesh.material.uniforms.exposureBand.value);
  const reflect = mesh.onBeforeRender;
  const excluded: T.Object3D[] = [];
  let region: T.Frustum;
  function filter(object: T.Object3D) {
    if (
      object instanceof T.Mesh &&
      object.frustumCulled &&
      object.layers.isEnabled(0) &&
      !object.intersectsFrustum(region)
    ) {
      object.layers.disable(0);
      excluded.push(object);
    }
  }
  mesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    const area = bounds(camera, target, renderer.domElement.height);
    if (area === false) return;
    try {
      // Limit only the nested reflection camera. Parents can still have
      // visible descendants, so leave hierarchy visibility untouched.
      if (area) {
        region = area;
        scene.traverseVisible(filter);
      }
      reflect.call(this, renderer, scene, camera, geometry, material, group);
    } finally {
      for (const object of excluded) object.layers.enable(0);
      excluded.length = 0;
    }
  };
  return mesh;
}
