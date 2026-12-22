import { Water } from "three/addons/objects/Water.js";
import type { Daylight } from "../render/daylight.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";
import { Batch } from "../render/geometry.ts";

import fragment from "../shaders/river.glsl?raw";

export function river(map: District, light: Daylight, foliage: T.Object3D) {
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
  Object.assign(mesh.material.uniforms, light.uniforms);
  mesh.material.uniforms.shore = { value: shore };
  mesh.material.fragmentShader = fragment;
  const mirror = mesh.onBeforeRender;
  mesh.onBeforeRender = (...args) => {
    const visible = foliage.visible;
    foliage.visible = false;

    try {
      mirror.call(mesh, ...args);
    } finally {
      foliage.visible = visible;
    }
  };
  return mesh;
}
