import { limitToRange } from "../render/geometry.ts";
import { twigTexture } from "./twig.ts";
import { keptShoots, merge, share, shootsPerTree, shrink } from "./shoots.ts";
import { crownLayer, sunVisibility, transmitSun } from "../render/crown.ts";
import density from "../shaders/density.glsl?raw";
import { detailRange, transition, viewer } from "../render/lod.ts";
import * as T from "three";
import { random } from "../generation/geography.ts";
import { breeze } from "../render/wind.ts";
import windShader from "../shaders/wind.glsl?raw";
import bendShader from "../shaders/breeze.glsl?raw";
import leaf from "../shaders/leaf.glsl?raw";

// Each instance starts at a woody branch tip. The stem and its leaves
// share the same local bend. Twig fans carry the canopy shadow.
function shoot(detailed: boolean) {
  const geo = new T.BufferGeometry();
  const positions: number[] = [],
    colors: number[] = [],
    flat: number[] = [],
    indices: number[] = [];
  const rand = random("summer shoot");
  for (let i = 0; i <= 10; i++) {
    const x = i / 10;
    positions.push(x, -0.004, 0, x, 0.004, 0);
    colors.push(0.34, 0.18, 0.08, 0.34, 0.18, 0.08);
    if (i && (detailed || i % 5 === 0)) {
      const a = i * 2;
      const b = a - (detailed ? 2 : 10);
      indices.push(b, b + 1, a, a, b + 1, a + 1);
    }
  }
  flat.push(...positions);
  for (let k = 0; k < 11; k++) {
    const origin = 0.17 + 0.081 * k,
      a = k * 2.4 + rand() * 0.47,
      len = 0.15 + 0.075 * rand();
    const tint = 0.56 + 0.45 * rand();
    function point(t: number, side: number) {
      const w = Math.sin(t * Math.PI) ** 0.8 * len * 0.28;
      const forward = 0.49 * t * len + 0.014 * Math.sin(t * Math.PI) - 0.43 * Math.abs(side) * w;
      const reach = len * t * (1 - 0.19 * t);
      return new T.Vector3(
        origin + forward,
        reach * Math.sin(a) + side * w * Math.cos(a),
        reach * Math.cos(a) - side * w * Math.sin(a),
      );
    }
    const shoulders = [point(0.5, -1), point(0.5, -1).lerp(point(0.5, 1), 0.5), point(0.5, 1)];
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      const i = positions.length / 3;
      for (const side of [-1, 0, 1]) {
        positions.push(...point(t, side).toArray());
        // Flatten each fold onto the two distant triangles before swapping indices.
        flat.push(
          ...shoulders[side + 1]
            .clone()
            .lerp(point(t < 0.5 ? 0 : 1, 0), Math.abs(2 * t - 1))
            .toArray(),
        );
        const s = tint * (side === 0 ? 1.13 : 0.81) * (0.59 + 0.56 * t);
        colors.push(s, s, s);
      }
      if (detailed && j) {
        // At each end the three vertices meet. Skip the collapsed triangles.
        for (const n of [i, i + 1]) {
          if (j !== 1) indices.push(n - 3, n - 2, n);
          if (j !== 4) indices.push(n, n - 2, n + 1);
        }
      } else if (!detailed && j === 4) {
        // Use the same tip, shoulders and attachment for subpixel folds.
        indices.push(i - 11, i - 4, i - 6, i - 6, i - 4, i + 1);
      }
    }
  }
  geo.setAttribute("flatLeaf", new T.Float32BufferAttribute(flat, 3));
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
const geometry = shoot(true),
  simplified = shoot(false);
function transmit(material: T.MeshLambertMaterial, crowns: T.Texture) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    sunVisibility(shader, crowns, T.ShaderChunk.lights_fragment_begin);
    transmitSun(shader);
  };
  transition(material);
}
// Allow wind displacement at the edges. Only the colour pass fades with
// distance from the walker.
export function foliageBounds(mesh: T.InstancedMesh, coverage?: T.InstancedMesh) {
  mesh.computeBoundingBox();
  const box = mesh.boundingBox!.applyMatrix4(mesh.matrixWorld).expandByScalar(0.5);
  limitToRange(mesh, box, viewer, detailRange.y);
  if (coverage) {
    coverage.boundingSphere = mesh.boundingSphere;
    coverage.intersectsFrustum = (frustum) => frustum.intersectsBox(box);
  }
}

const wind =
  windShader +
  `
  uniform vec3 leafEye;
`;
const treeWind = { ...breeze.uniforms, leafEye: { value: viewer } };
// Leaves lie flat by the end of the fold, where the simplified shoot matches
// them exactly.
const fold = [13, 23] as const;

export function canopy(crowns: T.Texture) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, treeWind, {
      leafFold: { value: new T.Vector2(...fold) },
      leafMerge: { value: new T.Vector4(...merge, share, shrink) },
    });
    shader.vertexShader =
      wind +
      `uniform vec2 leafFold; uniform vec4 leafMerge; attribute vec3 flatLeaf;
      const float shootCount=${shootsPerTree}.;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" + leaf.replace("#include <breeze>", bendShader),
      );
  };
  transmit(material, crowns);
  return {
    material,
    tree() {
      const mesh = new T.InstancedMesh(geometry, material, shootsPerTree);
      mesh.receiveShadow = true;
      return mesh;
    },
    // Distance to the nearest leaf. Every leaf beyond the fold is flat.
    update(mesh: T.InstancedMesh, distance: number) {
      mesh.geometry = distance < fold[1] ? geometry : simplified;
      mesh.count = keptShoots(distance);
    },
  };
}

// At street distance a cutout represents a whole twig fan. Generate the
// silhouette from many little sprays, leaving sky holes between them.
function distantSpray() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!,
    rand = random("twig fan");
  for (let i = 0; i < 87; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * (72 + rand() * 37);
    const x = 128 + Math.cos(a) * r,
      y = 128 + Math.sin(a) * r;
    for (let j = 0; j < 52; j++) {
      const t = rand() * 6.28,
        d = rand() * 23;
      const value = Math.round(85 + rand() * 141 + 0.26 * (128 - y));
      ctx.fillStyle = "rgb(" + value + "," + value + "," + value + ")";
      ctx.beginPath();
      ctx.ellipse(
        x + d * Math.cos(t),
        y + d * Math.sin(t),
        2 + rand() * 5,
        1 + rand() * 2,
        t,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const twigMap = twigTexture();
// Curved sprays overlap inside a branch. Keep the folded shoots around
// their perimeter for parallax and individual leaf silhouettes.
function curvedFan(cells: number) {
  const plane = new T.PlaneGeometry(2, 2, cells, cells);
  const vertices = plane.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i);
    vertices.setZ(i, 0.19 * (1 - x * x - y * y) + 0.13 * Math.sin(7 * x + 3 * y) * Math.cos(6 * y));
  }
  plane.computeVertexNormals();
  return plane;
}
const fan = curvedFan(4);
// The canopy map's 55 mm texels cannot resolve the fan's finer ripples.
const shadeFan = curvedFan(2);

export function crownFill(count: number, crowns: T.Texture) {
  const material = new T.MeshLambertMaterial({
    map: twigMap,
    alphaTest: 0.31,
    alphaToCoverage: true,
    side: T.DoubleSide,
  });
  material.defines = { TWIG_DETAIL: "" };
  const bend = `
      mat4 pose=modelMatrix*instanceMatrix;
      vec3 p=(pose*vec4(position,1.)).xyz;
      ${bendShader}
      mat3 basis=mat3(pose);
      vec3 transformed=position+transpose(basis)*offset/dot(basis[0],basis[0]);`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, treeWind);
    const axis = "varying vec3 twigAxis;\n";
    shader.vertexShader =
      axis +
      wind +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        bend + "twigAxis=normalize(mat3(viewMatrix)*basis[0]);",
      );
    shader.fragmentShader =
      axis +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      // A small mip bias damps individual bright ribs in receding crowns.
      vec4 blade=texture2D(map,vMapUv,.28);
      vec3 detail=blade.rgb/max(blade.a,.001);
      diffuseColor.a*=blade.a;
      diffuseColor.rgb*=detail.r;
      `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
      #include <normal_fragment_maps>
      vec2 slope=(detail.gb-vec2(128./255.))*2.9;
      normal=normalize(normal+faceDirection*twigAxis*slope.x+cross(normal,twigAxis)*slope.y);
    `,
        );
  };
  transmit(material, crowns);
  const optical = new T.ShaderMaterial({
    vertexShader:
      wind +
      `
      varying vec2 tex;
      varying float height;
      void main(){
        ${bend}
        vec4 world=pose*vec4(transformed,1.);
        height=world.y;
        tex=uv;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: density,
    uniforms: { ...treeWind, sprayMap: { value: twigMap } },
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  });
  return {
    material,
    optical,
    tree() {
      const mesh = new T.InstancedMesh(fan, material, count);
      mesh.receiveShadow = true;
      const coverage = new T.InstancedMesh(shadeFan, optical, count);
      coverage.instanceMatrix = mesh.instanceMatrix;
      coverage.layers.set(crownLayer);
      mesh.add(coverage);
      return { mesh, coverage };
    },
  };
}
const mass = new T.MeshBasicMaterial({
  map: distantSpray(),
  alphaTest: 0.23,
  alphaToCoverage: true,
  side: T.DoubleSide,
  vertexColors: true,
  fog: true,
});
// Transparent texels are black in the canvas mip chain. Restore edge color.
mass.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    `
    #include <map_fragment>
    diffuseColor.rgb/=max(.34,diffuseColor.a);
  `,
  );
};
transition(mass, true);
export function shadeFoliage(day: number) {
  mass.color.setRGB(0.045 + 0.955 * day, 0.065 + 0.935 * day, 0.135 + 0.865 * day);
}
export function distantFoliage() {
  const vertices: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  return {
    cluster(
      x: number,
      y: number,
      z: number,
      r: number,
      a: number,
      tint: number,
      [red, green, blue]: readonly number[] = [1, 1, 1],
    ) {
      const col = new T.Color(tint).multiply(new T.Color(red, green, blue)),
        i = vertices.length / 3;
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        vertices.push(x + u * r * Math.cos(a), y + v * r, z + u * r * Math.sin(a) + v * r * 0.28);
        uv.push((u + 1) / 2, (v + 1) / 2);
        colors.push(...col.toArray());
      }
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    mesh() {
      if (!vertices.length) return;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      return new T.Mesh(geo, mass);
    },
  };
}
