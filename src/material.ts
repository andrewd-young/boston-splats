import { contact } from "./contact.ts";
import type { District } from "./district.ts";
import * as T from "three";
import surface from "./shaders/surface.glsl?raw";
import reflection from "./shaders/reflection.glsl?raw";
export function streetscape(map: District) {
  const shade = contact(map);
  const target = new T.WebGLCubeRenderTarget(256, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const probe = new T.CubeCamera(0.25, 420, target);
  const environment = { value: null as T.CubeTexture | null };
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.84,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streetView = environment;
    shader.uniforms.groundShade = { value: shade.texture };
    shader.uniforms.shadeOrigin = { value: shade.center };
    shader.uniforms.captureOrigin = { value: probe.position };
    const vary = "varying vec3 vCourse; varying vec3 vWorld;\n";
    shader.vertexShader =
      "attribute vec3 course;\n" +
      vary +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCourse=course;vWorld=position;",
      );
    shader.fragmentShader =
      vary +
      shader.fragmentShader
        .replace("void main() {", surface + "\nvoid main() {")
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb=surface(diffuseColor.rgb,vCourse,vWorld);",
        )
        .replace("#include <opaque_fragment>", reflection + "\n#include <opaque_fragment>");
  };
  return {
    material,
    capture(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
      // Exclude the blended canopy and avoid sampling the target while writing it.
      shade.bake(camera.position.x, -camera.position.z);
      environment.value = null;
      probe.position.copy(camera.position);
      probe.position.y += 1.3;
      probe.update(renderer, scene);
      environment.value = target.texture;
    },
  };
}
