import { transition } from "../render/lod.ts";
import type { Daylight } from "../render/daylight.ts";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { xyz, type Site } from "../generation/geography.ts";
export async function lampKit(kit: string, light: Daylight) {
  const model = await new GLTFLoader().loadAsync(kit);
  const materials = new Set<T.Material>();
  model.scene.traverse((part) => {
    if (part instanceof T.Mesh) for (const m of [part.material].flat()) materials.add(m);
  });
  for (const m of materials) {
    if (m.name === "Opal diffuser")
      m.onBeforeCompile = (shader) => {
        shader.uniforms.night = light.uniforms.night;
        shader.fragmentShader =
          "uniform float night;\n" +
          shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            "totalEmissiveRadiance+=night*vec3(14.,8.4,3.2);",
          );
      };
    transition(m);
  }
  return (sites: Site[]) => {
    const group = new T.Group();
    for (const [kind, name] of [
      ["lamp", "Lantern"],
      ["globe", "Globe"],
      ["globe", "Twin"],
    ]) {
      const posts = sites.filter((s) => s.kind === kind && !!s.twin === (name === "Twin"));
      if (!posts.length) continue;
      model.scene.getObjectByName(name)!.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        const instances = new T.InstancedMesh(part.geometry, part.material, posts.length);
        posts.forEach(({ x, z }, i) =>
          instances.setMatrixAt(i, new T.Matrix4().makeTranslation(...xyz(x, 0, z))),
        );
        instances.castShadow = instances.receiveShadow = true;
        group.add(instances);
      });
    }
    return group;
  };
}

// Keep a fixed light budget. The next nearest post sets the fade limit so
// exchanging two slots has negligible effect on surfaces between them.
export function streetLights(scene: T.Scene, sites: Site[], light: Daylight) {
  const posts = sites
    .filter((s) => s.kind === "lamp" || s.kind === "globe")
    .map((s) => ({
      position: new T.Vector3(...xyz(s.x, s.kind === "lamp" ? 4.035 : s.twin ? 5.18 : 4.705, s.z)),
      distance: Infinity,
    }));
  const lights = Array.from({ length: Math.min(10, posts.length) }, () => {
    const lamp = new T.PointLight(0xffc78a, 0, 16, 2);
    scene.add(lamp);
    return lamp;
  });
  let lastX = Infinity,
    lastZ = Infinity;
  return (x: number, z: number) => {
    const night = light.uniforms.night.value;
    if (night && Math.hypot(lastX - x, lastZ - z) > 0.75) {
      for (const post of posts)
        post.distance = Math.hypot(post.position.x - x, post.position.z + z);
      posts.sort((a, b) => a.distance - b.distance);
      lastX = x;
      lastZ = z;
    }
    const limit = Math.min(62, posts[lights.length]?.distance ?? Infinity);
    for (let i = 0; i < lights.length; i++) {
      const lamp = lights[i],
        post = posts[i];
      lamp.visible = night > 0;
      if (!night) continue;
      lamp.position.copy(post.position);
      lamp.intensity = night * 48 * (1 - T.MathUtils.smoothstep(post.distance, limit - 9, limit));
    }
  };
}
