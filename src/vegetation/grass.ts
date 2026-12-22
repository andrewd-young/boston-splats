import { limitToRange } from "../render/geometry.ts";
import { viewer } from "../render/lod.ts";
import { groundSkin, patchSize, samples } from "../terrain/skin.ts";
import { stones } from "../terrain/stones.ts";
import { noise } from "../terrain/relief.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";
import { random, xyz } from "../generation/geography.ts";
import bend from "../shaders/blades.glsl?raw";

export function meadow(map: District, scene: T.Scene) {
  const turf = new Path2D();
  for (const polygon of map.grass)
    for (const ring of polygon) {
      ring.forEach(([x, z], i) => (i ? turf.lineTo(x, z) : turf.moveTo(x, z)));
      turf.closePath();
    }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = samples;
  const mask = canvas.getContext("2d", { willReadFrequently: true })!;
  const blade = new T.BufferGeometry();
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  // Narrow ribbons curl out from a shared crown, with a shaded sheath and sunlit tips.
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    for (let j = 0; j <= 3; j++) {
      const h = j / 3,
        lean = (0.19 + 0.08 * i) * h * h + 0.065 * i;
      const k = pos.length / 3,
        w = (1 - 0.91 * h * h) * 0.037;
      for (const side of [-w, w]) {
        pos.push(lean * dx - side * dz, h * (1 - i * 0.053), lean * dz + side * dx);
        colors.push(0.23 + 1.14 * h, 0.25 + 0.92 * h, 0.16 + 0.67 * h);
      }
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  blade.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  blade.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  blade.setIndex(indices);
  blade.computeVertexNormals();
  const clock = { value: 0 };
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.vertexShader =
      "uniform float clock;\n" + shader.vertexShader.replace("#include <begin_vertex>", bend);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.)+.24*normal);",
    );
  };
  const live = new Map<string, ReturnType<typeof patch>>();
  // Preserve the original seed sequence across the patch. Group surviving
  // tufts into independently culled cells and only upload occupied slots.
  const attempts = 8800,
    cells = 2,
    cellSize = patchSize / cells;
  const groups = Array.from({ length: cells * cells }, () => ({
    transforms: new Float32Array(attempts * 16),
    colors: new Float32Array(attempts * 3),
    bounds: new T.Box3(),
    count: 0,
  }));
  let last = "";
  function patch(x: number, z: number) {
    mask.resetTransform();
    mask.clearRect(0, 0, samples, samples);
    const scale = samples / patchSize;
    mask.setTransform(scale, 0, 0, scale, -x * scale, -z * scale);
    mask.fill(turf, "evenodd");
    mask.globalCompositeOperation = "destination-out";
    for (const site of map.sites) {
      const reach = site.kind === "border" ? site.radius + 5 : 6;
      if (Math.abs(site.x - x - 4) > reach || Math.abs(site.z - z - 4) > reach) continue;
      if (site.kind === "border") {
        const depth = site.borderDepth ?? 2;
        mask.save();
        mask.translate(site.x, site.z);
        mask.rotate(site.angle ?? 0);
        mask.fillRect(-site.radius, -depth / 2, site.radius * 2, depth);
        mask.restore();
        continue;
      }
      const r =
        site.kind === "bench"
          ? 1.2
          : site.kind === "planter"
            ? 0.71
            : site.kind === "tree"
              ? 0.39
              : 0.25;
      mask.fillRect(site.x - r, site.z - r, 2 * r, 2 * r);
    }
    for (const s of map.spans) {
      mask.lineWidth = 2 * s.width;
      mask.beginPath();
      mask.moveTo(...s.a);
      mask.lineTo(...s.b);
      mask.stroke();
    }
    mask.globalCompositeOperation = "source-over";
    const data = mask.getImageData(0, 0, samples, samples).data;
    if (!data.some((v) => v > 0)) return null;
    const root = new T.Vector3(),
      scaleVector = new T.Vector3();
    const rand = random("lawn" + x + "," + z),
      matrix = new T.Matrix4(),
      color = new T.Color();
    for (const group of groups) {
      group.count = 0;
      group.bounds.makeEmpty();
    }
    const cut = 1 - 0.48 * map.lawnCareAt(x + patchSize / 2, z + patchSize / 2);
    for (let i = 0; i < attempts; i++) {
      const u = rand() * patchSize,
        v = rand() * patchSize;
      if (data[(Math.floor(v * scale) * samples + Math.floor(u * scale)) * 4 + 3] < 254) continue;
      const density = map.terrain.density(x + u, z + v);
      if (density + rand() * 0.33 < 0.73) continue;
      const tuft = noise((x + u) * 2.6, (z + v) * 2.6);
      const h = (0.055 + rand() * 0.067 + tuft * tuft * 0.13) * (0.44 + 0.63 * density) * cut;

      matrix
        .makeRotationY(rand() * 6.28)
        .scale(scaleVector.set(h * 0.84, h, h * 0.84))
        .setPosition(...xyz(x + u, map.terrain.elevation(x + u, z + v) - 0.006, z + v));
      const group = groups[Math.floor(u / cellSize) + cells * Math.floor(v / cellSize)];
      group.bounds.expandByPoint(root.setFromMatrixPosition(matrix));
      matrix.toArray(group.transforms, group.count * 16);
      color
        .setRGB(
          0.066 + (1 - density) * 0.21 + rand() * 0.055,
          0.113 + tuft * 0.091,
          0.021 + rand() * 0.025,
        )
        .toArray(group.colors, group.count * 3);
      group.count++;
    }
    const meshes: T.InstancedMesh[] = [];
    for (const { count, transforms, colors, bounds } of groups) {
      if (!count) continue;
      const mesh = new T.InstancedMesh(blade, mat, count);
      mesh.instanceMatrix.array.set(transforms.subarray(0, count * 16));
      mesh.instanceColor = new T.InstancedBufferAttribute(colors.slice(0, count * 3), 3);
      // Roots plus the maximum bent blade extent. Avoid transforming every
      // tuft twice to recompute both the box and Three's sorting sphere.
      limitToRange(mesh, bounds.clone().expandByScalar(0.45), viewer, 15);
      mesh.receiveShadow = true;
      meshes.push(mesh);
      scene.add(mesh);
    }
    const skin = groundSkin(map.terrain, x, z, data);
    const ground = skin.length ? stones(skin, x, z) : null;
    if (ground) scene.add(ground);
    return () => {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      ground?.removeFromParent();
      ground?.geometry.dispose();
    };
  }
  return (x: number, z: number, time: number) => {
    clock.value = time;
    const a = Math.floor(x / patchSize),
      b = Math.floor(z / patchSize),
      key = a + "," + b;
    if (key === last) return;
    last = key;
    const keep = new Set<string>();
    for (let i = a - 2; i <= a + 2; i++)
      for (let j = b - 2; j <= b + 2; j++) {
        const k = i + "," + j;
        keep.add(k);
        if (!live.has(k)) live.set(k, patch(i * patchSize, j * patchSize));
      }
    for (const [k, m] of live)
      if (!keep.has(k)) {
        m?.();
        live.delete(k);
      }
  };
}
