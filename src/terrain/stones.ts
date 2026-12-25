import * as T from "three";
import { viewer } from "../render/lod.ts";
import { patchSize, stride } from "./skin.ts";
import project from "../shaders/stones.vert.glsl?raw";

const cap = new T.SphereGeometry(1, 14, 7, 0, 2 * Math.PI, 0, 2.18);
// Loose gravel is only a few pixels across, so spend far fewer triangles on it.
const chip = new T.SphereGeometry(1, 6, 4, 0, 2 * Math.PI, 0, 2);
const material = new T.MeshStandardMaterial({ roughness: 0.83 });
const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
for (const pass of [material, depth])
  pass.onBeforeCompile = (shader) => {
    shader.uniforms.viewer = { value: viewer };
    const vary = "varying vec3 surfacePoint; varying vec3 mineral;\n";
    shader.vertexShader =
      "attribute vec4 site,rock; attribute vec3 radii; uniform vec3 viewer;\n" +
      shader.vertexShader;
    if (pass === depth) {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        project + "vec3 transformed=stonePosition;",
      );
      return;
    }
    shader.vertexShader =
      vary +
      shader.vertexShader.replace("#include <beginnormal_vertex>", project).replace(
        "#include <begin_vertex>",
        `
    vec3 transformed=stonePosition;
    surfacePoint=site.xyz+offset;
    mineral=vec3(rock.zw,q.y);`,
      );
    shader.fragmentShader =
      vary +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
    vec3 cell=floor(surfacePoint*340.);
    float fleck=fract(dot(fract(cell*.1031),fract(cell.yzx*.11369)+33.33));
    float vein=sin(dot(surfacePoint,vec3(74.,138.,41.))+2.*sin(surfacePoint.z*53.));
    float value=(.064+.166*mineral.x)*(.58+.36*mineral.z+.06*vein);
    float moss=mineral.y*smoothstep(.56,1.,mineral.z+.28*(fleck-.5));
    diffuseColor.rgb=value*mix(mix(vec3(1.09,.96,.81),vec3(.91,.98,1.04),fract(mineral.x*7.31)),vec3(.66,.78,.35),moss)
      *(1.+.74*(fleck-.5)*(1.-smoothstep(.002,.009,length(fwidth(surfacePoint)))));`,
      );
  };
export function stones(data: Float32Array, x: number, z: number, loose = false) {
  const shape = loose ? chip : cap;
  const g = new T.InstancedBufferGeometry();
  g.setAttribute("position", shape.getAttribute("position").clone());
  // Unit directions double as normals. Without this attribute Three forces
  // flat shading and ignores the analytic gradient from the vertex stage.
  g.setAttribute("normal", g.getAttribute("position"));
  g.setIndex(shape.index!.clone());
  const samples = new T.InstancedInterleavedBuffer(data, stride);
  g.setAttribute("site", new T.InterleavedBufferAttribute(samples, 4, 0));
  g.setAttribute("radii", new T.InterleavedBufferAttribute(samples, 3, 4));
  g.setAttribute("rock", new T.InterleavedBufferAttribute(samples, 4, 7));
  g.instanceCount = samples.count;
  g.boundingSphere = new T.Sphere(
    new T.Vector3(x + patchSize / 2, 0, -z - patchSize / 2),
    patchSize * 0.8,
  );
  const mesh = new T.Mesh(g, material);
  mesh.castShadow = !loose;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = depth;
  return mesh;
}
