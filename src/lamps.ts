import { transition } from "./lod.ts";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import kit from "../assets/back-bay-lamps.glb?url";
import { xyz, type Site } from "./geography.ts";
export async function lampKit() {
  const model = await new GLTFLoader().loadAsync(kit);
  const materials = new Set<T.Material>();
  model.scene.traverse((part) => {
    if (part instanceof T.Mesh) for (const m of [part.material].flat()) materials.add(m);
  });
  for (const m of materials) transition(m);
  return (sites: Site[]) => {
    const group = new T.Group();
    for (const [kind, name] of [
      ["lamp", "Lantern"],
      ["globe", "Globe"],
    ]) {
      const posts = sites.filter((s) => s.kind === kind);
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
