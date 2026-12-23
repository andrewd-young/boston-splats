import * as T from "three";
import mask from "../shaders/lod.glsl?raw";

// Measure horizontal distance from the walking camera, even in a reflection.
export const detailRange = new T.Vector2(52, 82);
export const viewer = new T.Vector3();
export function transition(material: T.Material, far = false, range = detailRange) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ":lod";
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, {
      farLayer: { value: far },
      lodRange: { value: range },
      lodViewer: { value: viewer },
    });
    shader.vertexShader =
      "uniform vec3 lodViewer; varying vec2 lodOffset;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
        #include <project_vertex>
        vec4 lodPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          lodPoint=instanceMatrix*lodPoint;
        #endif
        lodOffset=(modelMatrix*lodPoint).xz-lodViewer.xz;
      `,
      );
    const stage = material.transparent
      ? "#include <opaque_fragment>"
      : "#include <clipping_planes_fragment>";
    const fade = "diffuseColor.a *= 1.-smoothstep(lodRange.x,lodRange.y,length(lodOffset));";
    shader.fragmentShader =
      "uniform bool farLayer; uniform vec2 lodRange; varying vec2 lodOffset;\n" +
      shader.fragmentShader.replace(
        stage,
        material.transparent ? fade + "\n" + stage : stage + "\n" + mask,
      );
  };
  return material;
}
