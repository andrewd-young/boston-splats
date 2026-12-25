import { sunVisibility } from "../render/crown.ts";
import { breeze } from "../render/wind.ts";
import wind from "../shaders/wind.glsl?raw";
import { responsivePlants } from "./footsteps.ts";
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
  // Most street patches miss every lawn. Keep holes with their outer
  // ring and rasterize only polygons intersecting the current patch.
  function outline(polygon: District["grass"][number]) {
    const turf = new Path2D();
    let left = Infinity,
      right = -Infinity,
      low = Infinity,
      high = -Infinity;
    for (const [x, z] of polygon[0]) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      low = Math.min(low, z);
      high = Math.max(high, z);
    }
    for (const ring of polygon) {
      ring.forEach(([x, z], i) => (i ? turf.lineTo(x, z) : turf.moveTo(x, z)));
      turf.closePath();
    }
    return { turf, left, right, low, high };
  }
  // Bin once at district load. Retain source order within a bin so overlap
  // and mask rasterisation are independent of the direction of travel.
  function spatial<T>(items: T[], bounds: (item: T) => number[]) {
    const cells = new Map<string, T[]>();
    for (const item of items) {
      const [l, b, r, t] = bounds(item);
      for (let i = Math.floor(l / 32); i <= Math.floor(r / 32); i++)
        for (let j = Math.floor(b / 32); j <= Math.floor(t / 32); j++) {
          const k = i + "," + j;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k)!.push(item);
        }
    }
    const empty: T[] = [];
    return (x: number, z: number) =>
      cells.get(Math.floor(x / 32) + "," + Math.floor(z / 32)) ?? empty;
  }
  function masks(polygons: District["grass"]) {
    return spatial(polygons.map(outline), (p) => [p.left - 1, p.low - 1, p.right + 1, p.high + 1]);
  }
  const lawns = masks(map.grass);
  const treads = masks(map.walkMaterials.gravel);
  const paths = masks([...map.walkMaterials.gravel, ...map.walkMaterials.packed]);
  const fixtures = spatial(map.sites, (s) => {
    const r = s.kind === "border" ? s.radius + 5 : 6;
    return [s.x - r, s.z - r, s.x + r, s.z + r];
  });
  const decks = spatial(map.spans, ({ a, b, width: w }) => [
    Math.min(a[0], b[0]) - w,
    Math.min(a[1], b[1]) - w,
    Math.max(a[0], b[0]) + w,
    Math.max(a[1], b[1]) + w,
  ]);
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

  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    responsivePlants(shader, true);
    sunVisibility(shader, null, T.ShaderChunk.lights_fragment_begin);
    Object.assign(shader.uniforms, breeze.uniforms, { grassEye: { value: viewer } });
    const lean = "varying vec2 bladeLean;\n";
    shader.vertexShader =
      wind +
      lean +
      "uniform vec3 grassEye;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", bend);
    shader.fragmentShader =
      lean +
      shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(.52*bladeLean.x,1.,.52*bladeLean.y)+.24*normal);",
      );
  };
  // Three queries uniforms on first draw even after compile(). Exercise
  // the instanced colour program at startup without drawing any blades.
  const sample = new T.InstancedMesh(blade, mat, 1);
  sample.setColorAt(0, new T.Color());
  sample.count = 0;
  sample.frustumCulled = false;
  sample.onAfterRender = () => {
    sample.removeFromParent();
    sample.dispose();
  };
  scene.add(sample);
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
  function nearby(polygons: typeof lawns, x: number, z: number, pad: number) {
    let turf: Path2D | undefined;
    for (const lawn of polygons(x, z)) {
      if (
        lawn.right <= x - pad ||
        lawn.left >= x + patchSize + pad ||
        lawn.high <= z - pad ||
        lawn.low >= z + patchSize + pad
      )
        continue;
      (turf ??= new Path2D()).addPath(lawn.turf);
    }
    return turf;
  }
  function patch(x: number, z: number) {
    const turf = nearby(lawns, x, z, 0.55);
    const gravel = nearby(treads, x, z, 0);
    if (!turf && !gravel) return null;
    const loose = nearby(paths, x, z, 0);
    mask.resetTransform();
    mask.clearRect(0, 0, samples, samples);
    const scale = samples / patchSize;
    mask.setTransform(scale, 0, 0, scale, -x * scale, -z * scale);
    // Paint the path side of the margin in red before the normal lawn
    // and fixture masks. Include adjoining lawn tiles so strokes cross seams.
    if (gravel) {
      mask.fillStyle = "#0000ff";
      mask.fill(gravel, "evenodd");
      mask.fillStyle = "#000000";
    }
    if (loose && turf) {
      mask.save();
      mask.clip(loose, "evenodd");
      mask.lineJoin = "round";
      for (const width of [1.04, 0.68, 0.34]) {
        mask.strokeStyle = width > 1 ? "#400000" : width > 0.5 ? "#900000" : "#ff0000";
        mask.lineWidth = width;
        mask.stroke(turf);
      }
      mask.restore();
    }
    if (turf) mask.fill(turf, "evenodd");
    mask.globalCompositeOperation = "destination-out";
    for (const site of fixtures(x, z)) {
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
    for (const s of decks(x, z)) {
      mask.lineWidth = 2 * s.width;
      mask.beginPath();
      mask.moveTo(...s.a);
      mask.lineTo(...s.b);
      mask.stroke();
    }
    mask.globalCompositeOperation = "source-over";
    const data = mask.getImageData(0, 0, samples, samples).data;
    let i = 3;
    while (i < data.length && data[i] === 0) i += 4;
    if (i >= data.length) return null;
    const root = new T.Vector3(),
      scaleVector = new T.Vector3();
    const rand = random("lawn" + x + "," + z),
      matrix = new T.Matrix4(),
      color = new T.Color();
    for (const group of groups) {
      group.count = 0;
      group.bounds.makeEmpty();
    }
    const rim = random("margin" + x + "," + z);
    const cut = 1 - 0.48 * map.lawnCareAt(x + patchSize / 2, z + patchSize / 2);
    for (let i = 0; turf && i < attempts; i++) {
      const u = rand() * patchSize,
        v = rand() * patchSize;
      const pixel = (Math.floor(v * scale) * samples + Math.floor(u * scale)) * 4;
      if (data[pixel + 3] < 254 || (data[pixel + 2] && !data[pixel])) continue;
      const edge = data[pixel] / 255;
      const pick = edge ? rim : rand;
      const density = edge
        ? 0.98 * noise((x + u) * 1.9, (z + v) * 1.9) + 0.4 * edge - 0.12
        : map.terrain.density(x + u, z + v);
      if (density + pick() * 0.33 < 0.73) continue;
      const tuft = noise((x + u) * 2.6, (z + v) * 2.6);
      const h =
        (0.055 + pick() * 0.067 + tuft * tuft * 0.13) *
        (0.44 + 0.63 * density) *
        cut *
        (edge ? 0.72 : 1);

      matrix
        .makeRotationY(pick() * 6.28)
        .scale(scaleVector.set(h * 0.84, h, h * 0.84))
        .setPosition(
          ...xyz(
            x + u,
            map.terrain.elevation(x + u, z + v) + map.ramp(x + u, z + v) - 0.006,
            z + v,
          ),
        );
      const group = groups[Math.floor(u / cellSize) + cells * Math.floor(v / cellSize)];
      group.bounds.expandByPoint(root.setFromMatrixPosition(matrix));
      matrix.toArray(group.transforms, group.count * 16);
      color
        .setRGB(
          0.066 + (1 - density) * 0.21 + pick() * 0.055,
          0.113 + tuft * 0.091,
          0.021 + pick() * 0.025,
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
    const rocks: T.Mesh[] = [];
    for (const tread of gravel ? [false, true] : [false]) {
      const skin = groundSkin(map.terrain, x, z, data, tread);
      if (!skin.length) continue;
      const mesh = stones(skin, x, z, tread);
      rocks.push(mesh);
      scene.add(mesh);
    }
    return () => {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      for (const mesh of rocks) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    };
  }
  return (x: number, z: number) => {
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
