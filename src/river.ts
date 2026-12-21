import { Water } from "three/addons/objects/Water.js";
import * as T from "three";
import type { District } from "./district.ts";
import { Batch } from "./geometry.ts";
import { riverLevel } from "./ground.ts";
import fragment from "./shaders/river.glsl?raw";

export function river(map: District, sun: T.Vector3, foliage: T.Object3D) {
  const bed = new Batch();
  const bank = document.createElement("canvas");
  bank.width = 1024;
  bank.height = 2048;
  const ctx = bank.getContext("2d")!;
  ctx.translate(1536, 1344);
  ctx.fillStyle = "black";
  ctx.fillRect(-1536, -1344, 1024, 2048);
  ctx.beginPath();
  for (const rings of map.water) {
    if (rings[0][0][0] > -500) continue;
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
  const mesh = new Water(geo, { textureWidth: 896, textureHeight: 512, sunDirection: sun });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = riverLevel;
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
