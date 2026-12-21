import { lettering } from "./signs.ts";
import { contact } from "./contact.ts";
import type { District } from "../generation/district.ts";
import * as T from "three";
import surface from "../shaders/surface.glsl?raw";
import reflection from "../shaders/reflection.glsl?raw";
export async function streetscape(map: District) {
  const maps: Record<string, T.IUniform> = { letters: { value: lettering(map) } };
  const { cover, width, height, left, lo, cell } = map.terrain;
  const growth = new T.DataTexture(cover, width, height, T.RedFormat);
  growth.minFilter = growth.magFilter = T.LinearFilter;
  growth.needsUpdate = true;
  maps.growth = { value: growth };
  maps.lawnGrid = {
    value: new T.Vector4(left - cell * 0.5, lo - cell * 0.5, width * cell, height * cell),
  };
  const loader = new T.TextureLoader();
  async function pair(name: string, id: string) {
    await Promise.all(
      ["", "NR"].map(async (suffix) => {
        const texture = await loader.loadAsync(
          import.meta.env.BASE_URL + "materials/" + id + (suffix ? "-nr" : "") + ".webp",
        );
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 8;
        if (!suffix) texture.colorSpace = T.SRGBColorSpace;
        (maps[name + suffix] ??= { value: null }).value = texture;
      }),
    );
  }
  await Promise.all([
    pair("tar", "asphalt_01"),
    pair("clay", "brick_wall_02"),
    pair("slab", "concrete_pavement"),
    pair("lawn", "Grass001"),
  ]);
  maps.board = { value: maps.slab.value };
  maps.boardNR = { value: maps.slabNR.value };
  let loadingWood = false;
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
    Object.assign(shader.uniforms, maps);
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
        `#include <begin_vertex>
        vCourse=course;
        vWorld=position;
        #ifdef USE_INSTANCING
          vWorld=(instanceMatrix*vec4(position,1.)).xyz;
          if(course.z==25.) {
            vec2 cell=mod(floor(instanceMatrix[3].xz),4.);
            vCourse.xy=vec2(0.,7./12.)+(course.xy+cell)*vec2(.25,1./48.);
          }
        #endif
        #ifdef USE_INSTANCING_COLOR
          if(course.z!=16.)vColor.rgb=color;
        #endif`,
      );
    shader.fragmentShader =
      vary +
      shader.fragmentShader
        .replace(
          "#include <normalmap_pars_fragment>",
          "#define USE_NORMALMAP_TANGENTSPACE\n#include <normalmap_pars_fragment>\n#undef USE_NORMALMAP_TANGENTSPACE",
        )
        .replace("void main() {", surface + "\nvoid main() {")
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb=surface(diffuseColor.rgb,vCourse,vWorld);",
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        if(mapped) {
          normal=normalize(getTangentFrame(-vViewPosition,normal,metric)*vec3(slope,1.));
          roughnessFactor=finishRough;
        }
        if(vCourse.z==3.) roughnessFactor=.23;
        float f=floor(vCourse.z+.5);
        if(f==11.||f==22.) {roughnessFactor=.49+.13*patina;metalnessFactor=.33;}
        if(f==16.||f==19.){roughnessFactor=(f==16.?.24:.31)+.12*patina;metalnessFactor=f==16.?.29:.68;}
        if(f==17.||f==24.)roughnessFactor=.16;
        if(f==18.)roughnessFactor=.86;`,
        )
        .replace("#include <opaque_fragment>", reflection + "\n#include <opaque_fragment>");
  };
  return {
    material,
    surroundings: target.texture,
    capture(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
      // Exclude the blended canopy and avoid sampling the target while writing it.
      if (
        !loadingWood &&
        map.profile.waterfront?.preloadTimber(camera.position.x, -camera.position.z)
      ) {
        loadingWood = true;
        void pair("board", "weathered_planks");
      }
      shade.bake(camera.position.x, -camera.position.z);
      environment.value = null;
      probe.position.copy(camera.position);
      probe.position.y += 1.3;
      probe.update(renderer, scene);
      environment.value = target.texture;
    },
  };
}
