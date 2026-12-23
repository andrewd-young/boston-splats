import { responsivePlants } from "../vegetation/footsteps.ts";
import * as terrain from "../terrain/grade.ts";
import probeDirection from "../shaders/probe.glsl?raw";
import { reflections } from "./reflections.ts";
import { crownLighting } from "./crown.ts";
import penumbra from "../shaders/penumbra.glsl?raw";
import { shadowNear, shadowFar } from "./sun.ts";
import skin from "../shaders/skin.glsl?raw";
import { lettering } from "./signs.ts";
import { contact } from "./contact.ts";
import type { District } from "../generation/district.ts";
import type { Daylight } from "./daylight.ts";
import * as T from "three";
import surface from "../shaders/surface.glsl?raw";
import reflectionShader from "../shaders/reflection.glsl?raw";
// Group repeatable surfaces in WebGL2 arrays to stay below the 16-sampler limit.
// Flip the rows here because WebGL cannot flip a 3D texture on upload.
async function surfaceMaps(data: boolean) {
  const layers = [
    "asphalt_01",
    "Grass001",
    "gravelly_sand",
    "brown_mud_leaves_01",
    "brick_wall_02",
    "Bricks074",
    "Bricks097",
    "PavingStones122",
    "Concrete047A",
    "Gravel041",
    "Metal024",
    "weathered_planks",
    "Grass004",
    "Gravel022",
    "Ground110",
    "concrete_pavement",
    "forest_leaves_03",
    "ScatteredLeaves009",
  ];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, -1, 0, 1024);
  const stride = 1024 * 1024 * 4;
  const pixels = new Uint8Array(stride * layers.length);
  const loader = new T.ImageLoader();
  await Promise.all(
    layers.map(async (id, i) => {
      const image = await loader.loadAsync(
        import.meta.env.BASE_URL + "materials/" + id + (data ? "-nr" : "") + ".webp",
      );
      // Some scans have a 2:1 aspect ratio. Fill the entire slice and restore
      // the measured aspect ratio in the material’s metre coordinates.
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      pixels.set(ctx.getImageData(0, 0, 1024, 1024).data, i * stride);
    }),
  );
  const texture = new T.DataArrayTexture(pixels, 1024, 1024, layers.length);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 8;
  if (!data) texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
export async function streetscape(map: District, light: Daylight) {
  const seconds = { value: 0 };
  const gradeMap = new T.DataTexture(
    terrain.heights,
    terrain.width,
    terrain.rows,
    T.RedFormat,
    T.FloatType,
  );
  gradeMap.needsUpdate = true;
  const maps: Record<string, T.IUniform> = {
    seconds,
    gradeMap: { value: gradeMap },
    sunDepthSteps: { value: new T.Vector2(2.5, 8).divideScalar(shadowFar - shadowNear) },
    skyLow: light.uniforms.horizon,
    streetSun: light.uniforms.sun,
    streetBeam: light.uniforms.sunlight,
    skyHigh: light.uniforms.zenith,
    night: light.uniforms.night,
    letters: { value: lettering(map) },
  };
  const { zones, side, pages, columns, rows, size, left, lo, cell } = map.terrain;
  const growth = new T.DataTexture(zones, side, side, T.RGFormat);
  growth.minFilter = growth.magFilter = T.LinearFilter;
  growth.needsUpdate = true;
  maps.growth = { value: growth };
  const directory = new T.DataTexture(pages, columns, rows, T.RedFormat, T.FloatType);
  directory.needsUpdate = true;
  maps.lawnPages = { value: directory };
  maps.lawnGrid = {
    value: new T.Vector4(left, lo, cell, size),
  };
  const loader = new T.TextureLoader();
  const [earth, earthNR, relief, roadPaint, roadSymbols, leaves] = await Promise.all([
    surfaceMaps(false),
    surfaceMaps(true),
    loader.loadAsync(import.meta.env.BASE_URL + "materials/relief.webp"),
    loader.loadAsync(import.meta.env.BASE_URL + "materials/road-lines.webp"),
    loader.loadAsync(import.meta.env.BASE_URL + "materials/road-symbols.webp"),
    loader.loadAsync(import.meta.env.BASE_URL + "materials/garden.webp"),
  ]);
  relief.wrapS = relief.wrapT = T.RepeatWrapping;
  roadPaint.wrapS = T.RepeatWrapping;
  roadPaint.anisotropy = 8;
  roadSymbols.anisotropy = 8;
  maps.roadSymbols = { value: roadSymbols };
  maps.roadPaint = { value: roadPaint };
  maps.reliefMap = { value: relief };
  maps.earth = { value: earth };
  maps.earthNR = { value: earthNR };
  const shade = contact(map);
  maps.skyField = { value: shade.sky };
  maps.skyBounds = { value: shade.bounds };
  const reflection = reflections();
  const { streetView } = reflection.uniforms;
  // A single front pane reflects continuously across objects at different depths.
  const glazing = new T.MeshBasicMaterial({
    envMap: reflection.probe.renderTarget.texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.28,
  });
  glazing.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, reflection.uniforms);
    const vary = "centroid varying float incidence; centroid varying vec3 paneWorld;\n";
    shader.vertexShader =
      vary +
      shader.vertexShader.replace(
        "#include <envmap_vertex>",
        `
      #include <envmap_vertex>
      paneWorld=worldPosition.xyz;
      vReflect*=length(worldPosition.xyz-cameraPosition);
      incidence=dot(worldPosition.xyz-cameraPosition,worldNormal);`,
      );
    shader.fragmentShader =
      vary +
      probeDirection +
      "uniform vec3 captureOrigin,previousOrigin; uniform samplerCube previousView; uniform float reflectionBlend;\n" +
      shader.fragmentShader
        .replace(
          "#include <envmap_fragment>",
          `
        vec3 ray=normalize(vReflect);
        vec3 dir=probeDirection(ray,(paneWorld-captureOrigin)*paneParallax);
        vec3 reflected=textureCube(envMap,envMapRotation*dir,.6).rgb;
        if(reflectionBlend<1.) {
          vec3 oldDir=probeDirection(ray,(paneWorld-previousOrigin)*paneParallax);
          reflected=mix(textureCube(previousView,envMapRotation*oldDir,.6).rgb,reflected,reflectionBlend);
        }
        outgoingLight*=reflected;
      `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      float grazing=1.-clamp(abs(incidence)/max(length(vReflect),.001),0.,1.);
      diffuseColor.a+=.58*pow(grazing,3.);
      #include <opaque_fragment>`,
        );
  };
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.84,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, maps);
    Object.assign(shader.uniforms, reflection.uniforms);
    shader.uniforms.groundShade = { value: shade.texture };
    shader.uniforms.shadeOrigin = { value: shade.center };
    const vary =
      "centroid varying vec3 vCourse; centroid varying vec3 vWorld; centroid varying float vGrade;\n";
    shader.vertexShader =
      `attribute vec3 course;
      uniform highp sampler2D gradeMap;
      float terrainHeight(vec2 mapPoint){
        vec2 limit=vec2(textureSize(gradeMap,0)-1);
        vec2 p=clamp((mapPoint-vec2(${terrain.left},${terrain.bottom}))/${terrain.step}.0,vec2(0.),limit);
        ivec2 cell=ivec2(min(floor(p),limit-1.));
        vec2 f=p-vec2(cell);
        bool upper=f.x+f.y>1.;
        if(upper)f=1.-f.yx;
        return (1.-f.x-f.y)*texelFetch(gradeMap,cell+(upper?ivec2(1):ivec2(0)),0).r
          +f.x*texelFetch(gradeMap,cell+ivec2(1,0),0).r
          +f.y*texelFetch(gradeMap,cell+ivec2(0,1),0).r;
      }
      ` +
      vary +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_COLOR_ALPHA
          // Static batches carry sRGB and a finish ID in one RGBA8 attribute.
          float packedFinish=round(color.a*255.);
          vCourse=vec3(course.xy,mod(packedFinish,64.));
          vColor=vec4(mix(pow((color.rgb+.055)/1.055,vec3(2.4)),color.rgb/12.92,lessThanEqual(color.rgb,vec3(.04045))),floor(packedFinish/64.)/3.);
        #else
          vCourse=course;
        #endif
        vWorld=position;
        #ifdef USE_INSTANCING
          vWorld=(instanceMatrix*vec4(position,1.)).xyz;
          if(course.z==25.) {
            vec2 cell=mod(floor(instanceMatrix[3].xz),4.);
            vCourse.xy=vec2(0.,7./12.)+(course.xy+cell)*vec2(.25,1./48.);
          }
        #endif
        vGrade=terrainHeight(vec2(vWorld.x,-vWorld.z));
        #ifdef USE_INSTANCING_COLOR
          if(course.z!=16.&&course.z!=40.&&course.z!=0.)vColor.rgb=color;
        #endif`,
      );
    shader.fragmentShader =
      vary +
      probeDirection +
      shader.fragmentShader
        .replace(
          "#include <normalmap_pars_fragment>",
          "#define USE_NORMALMAP_TANGENTSPACE\n#include <normalmap_pars_fragment>\n#undef USE_NORMALMAP_TANGENTSPACE",
        )
        .replace(
          "void main() {",
          surface.replace("#include <ground_skin>", skin.trimEnd()) + "\nvoid main() {",
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          #ifdef USE_COLOR_ALPHA
            diffuseColor.a=opacity;
          #endif
          diffuseColor.rgb=surface(diffuseColor.rgb,vCourse,vWorld);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        if(mapped) {
          normal=normalize(getTangentFrame(-vViewPosition,normal,metric)*vec3(slope,1.));
          roughnessFactor=finishRough;
        }
        float f=floor(vCourse.z+.5);
        if(f==3.||f==43.) roughnessFactor=.23;
        if(f==11.||f==22.) {roughnessFactor=.49+.13*patina;metalnessFactor=.33;}
        if(f==16.||f==19.){roughnessFactor=(f==16.?.24:.31)+.12*patina;metalnessFactor=f==16.?.29:.68;}
        if(f==40.){roughnessFactor=.21+.07*patina;metalnessFactor=.18;}
        if(f==17.||f==24.)roughnessFactor=.16;
        if(f==44.)metalnessFactor=.27;
        if(f==45.)metalnessFactor=.84;
        if(f==18.)roughnessFactor=.86;`,
        )
        .replace(
          "#include <shadowmap_pars_fragment>",
          "#include <shadowmap_pars_fragment>\n" + penumbra,
        )
        .replace(
          "#include <aomap_fragment>",
          `#include <aomap_fragment>
        reflectedLight.indirectDiffuse*=streetLight(vWorld,inverseTransformDirection(nonPerturbedNormal,viewMatrix));
        #ifdef USE_COLOR_ALPHA
          // MSAA can extrapolate beyond a thin window reveal at a pixel
          // centre. Keep sky occlusion bounded before the fourth power.
          float shelter=clamp(vColor.a,0.,1.);
          shelter*=shelter;
          reflectedLight.indirectDiffuse*=1.-vec3(.34,.42,.49)*shelter*shelter;
        #endif`,
        )
        .replace("#include <opaque_fragment>", reflectionShader + "\n#include <opaque_fragment>");
    crownLighting(
      shader,
      light.crowns.texture,
      T.ShaderChunk.lights_fragment_begin
        .replace("getShadow( directionalShadowMap", "streetShadow( directionalShadowMap")
        .replace("RE_Direct( directLight,", "if (directLight.visible) RE_Direct( directLight,"),
    );
  };
  leaves.colorSpace = T.SRGBColorSpace;
  leaves.anisotropy = 4;
  const foliage = material.clone();
  foliage.map = leaves;
  foliage.alphaTest = 0.36;
  foliage.onBeforeCompile = (shader) => {
    responsivePlants(shader);
    crownLighting(shader, light.crowns.texture, T.ShaderChunk.lights_fragment_begin);
  };
  return {
    foliage,
    material,
    seconds,
    glazing,
    surroundings: streetView,
    updateReflections(
      renderer: T.WebGLRenderer,
      scene: T.Scene,
      camera: T.Camera,
      moved: boolean,
      reset: boolean,
    ) {
      if (moved) shade.bake(camera.position.x, -camera.position.z);
      glazing.visible = !(moved || reset || reflection.pending);
      try {
        if (moved || reset)
          reflection.capture(renderer, scene, camera.position, seconds.value, !reset);
        else reflection.update(renderer, scene, seconds.value);
        glazing.envMap = streetView.value;
      } finally {
        glazing.visible = true;
      }
    },
  };
}
