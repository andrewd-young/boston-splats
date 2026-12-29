import { breeze } from "./wind.ts";
import { viewer } from "./lod.ts";
import wind from "../shaders/wind.glsl?raw";
import garden from "../shaders/garden.glsl?raw";
import { responsivePlants } from "../vegetation/footsteps.ts";
import * as terrain from "../terrain/grade.ts";
import indoor from "../shaders/indoor.glsl?raw";
import rooms from "../shaders/rooms.glsl?raw";
import probe from "../shaders/probe.glsl?raw";
import vertexShader from "../shaders/meter.vert.glsl?raw";
import fragmentShader from "../shaders/capture.glsl?raw";
import { reflections } from "./reflections.ts";
import { sunVisibility, transmitSun } from "./crown.ts";
import penumbra from "../shaders/penumbra.glsl?raw";
import { shadowNear, shadowFar } from "./sun.ts";
import skin from "../shaders/skin.glsl?raw";
import { lettering } from "./signs.ts";
import { contact } from "./contact.ts";
import { finish } from "./geometry.ts";
import type { District } from "../generation/district.ts";
import type { Daylight } from "./daylight.ts";
import * as T from "three";
import surface from "../shaders/surface.glsl?raw";
import reflectionShader from "../shaders/reflection.glsl?raw";
import type { loadTextures } from "./textures.ts";
import { roomFinish } from "../interiors/finishes.ts";
const roomNumbers = Object.entries(roomFinish)
  .map(([name, id]) => `const float room${name[0].toUpperCase()}${name.slice(1)}=${id}.;\n`)
  .join("");
export function streetscape(
  map: District,
  light: Daylight,
  textures: Awaited<ReturnType<typeof loadTextures>>,
) {
  const seconds = breeze.uniforms.windTime;
  // Share one R32F sampler across the vertex and fragment stages. The
  // page directory follows the height rows without changing either grid.
  const { zones, side, pages, columns, rows, size, left, lo, cell } = map.terrain;
  const height = terrain.rows + Math.ceil(pages.length / terrain.width);
  const lookup = new Float32Array(terrain.width * height);
  lookup.set(terrain.heights);
  lookup.set(pages, terrain.heights.length);
  const gradeMap = new T.DataTexture(lookup, terrain.width, height, T.RedFormat, T.FloatType);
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
  const growth = new T.DataTexture(zones, side, side, T.RGFormat);
  growth.minFilter = growth.magFilter = T.LinearFilter;
  growth.needsUpdate = true;
  maps.growth = { value: growth };
  maps.pageGrid = { value: new T.Vector3(columns, rows, terrain.rows) };
  maps.lawnGrid = {
    value: new T.Vector4(left, lo, cell, size),
  };
  const [[earth, earthNR], relief, roadPaint, roadSymbols, leaves] = textures;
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
  const reflection = reflections({ vertexShader, fragmentShader });
  let lastSky = -Infinity;
  const { streetView } = reflection.uniforms;
  // A single front pane reflects continuously across objects at different
  // depths. Blend the reflection and the light absorbed by the glass together.
  // Vertex colour carries transmission on tinted panes.
  function pane(facing: number, gloss: number, tinted = false) {
    const glass = new T.MeshBasicMaterial({
      envMap: reflection.probe.renderTarget.texture,
      transparent: true,
      depthWrite: false,
      vertexColors: tinted,
    });
    glass.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, reflection.uniforms, {
        facing: { value: facing },
        gloss: { value: gloss },
      });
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
        probe +
        "uniform float facing,gloss;\n" +
        shader.fragmentShader.replace(
          "#include <envmap_fragment>",
          `
        float grazing=1.-clamp(abs(incidence)/max(length(vReflect),.001),0.,1.);
        float mirror=facing+(1.-facing)*pow(grazing,4.);
        float transmission=1.;
        #ifdef USE_COLOR
          transmission=diffuseColor.g;
        #endif
        vec3 ray=normalize(vReflect);
        diffuseColor.a=1.-transmission*(1.-mirror);
        outgoingLight=streetReflection(paneWorld,ray,probeLod(ray,gloss))*mirror/diffuseColor.a;`,
        );
    };
    return glass;
  }
  const glazing = pane(0.2, 0.3),
    carGlass = pane(0.085, 0.6, true);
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
        vec2 limit=vec2(${terrain.width - 1}.,${terrain.rows - 1}.);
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
          #ifdef INDOOR
            // Rooms have no shelter bits and use the whole byte for the finish.
            vCourse=vec3(course.xy,packedFinish);
            packedFinish=0.;
          #else
            vCourse=vec3(course.xy,mod(packedFinish,64.));
          #endif
          vColor=vec4(mix(pow((color.rgb+.055)/1.055,vec3(2.4)),color.rgb/12.92,lessThanEqual(color.rgb,vec3(.04045))),floor(packedFinish/64.)/3.);
        #else
          vCourse=course;
        #endif
        // Batches bake world positions. Doors turn, so they carry a transform.
        vWorld=(modelMatrix*vec4(position,1.)).xyz;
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
      probe +
      "#ifdef INDOOR\n" +
      indoor +
      "#endif\n" +
      shader.fragmentShader
        .replace(
          "#include <normalmap_pars_fragment>",
          "#define USE_NORMALMAP_TANGENTSPACE\n#include <normalmap_pars_fragment>\n#undef USE_NORMALMAP_TANGENTSPACE",
        )
        .replace(
          "void main() {",
          surface.replace("#include <ground_skin>", skin.trimEnd()) +
            "\n#ifdef INDOOR\n" +
            roomNumbers +
            rooms +
            "#endif\nvoid main() {",
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          #ifdef USE_COLOR_ALPHA
            diffuseColor.a=opacity;
          #endif
          #ifdef INDOOR
            float room=floor(vCourse.z+.5);
            diffuseColor.rgb=room<roomOak?surface(diffuseColor.rgb,vCourse,vWorld):roomSurface(diffuseColor.rgb,room,vCourse.xy,vWorld);
          #else
            diffuseColor.rgb=surface(diffuseColor.rgb,vCourse,vWorld);
          #endif`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        if(mapped) {
          normal=normalize(getTangentFrame(-vViewPosition,normal,metric)*vec3(slope,1.));
          roughnessFactor=finishRough;
        }
        float f=floor(vCourse.z+.5);
        #ifdef INDOOR
          if(f==roomBrass||f==roomSteel)metalnessFactor=.85;
        #endif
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
        vec3 facingWorld=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
        #ifdef INDOOR
          vec3 mean,toward;
          indoorSample(vWorld,facingWorld,mean,toward);
          reflectedLight.indirectDiffuse=BRDF_Lambert(material.diffuseColor)*mean*max(.12,1.+dot(toward,facingWorld));
          // Each finish mirrors the room as sharply as its roughness allows.
          // Matte ones scatter so widely that the diffuse light covers them.
          float polish=1.-smoothstep(.45,.64,roughnessFactor);
          if(polish>0.){
            vec3 seen=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
            // Relief can tip a reflection into its own surface.
            seen=normalize(seen+facingWorld*max(0.,.02-dot(seen,facingWorld)));
            vec3 head=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
            float grazing=pow(1.-clamp(dot(geometryViewDir,normal),0.,1.),5.);
            vec3 fresnel=head+max(vec3(0.),vec3((1.-roughnessFactor)*(1.-roughnessFactor))-head)*grazing;
            reflectedLight.indirectSpecular+=RECIPROCAL_PI*polish*fresnel
              *indoorReflection(vWorld,facingWorld,seen,roughnessFactor,mean);
          }
        #else
          reflectedLight.indirectDiffuse*=streetLight(vWorld,facingWorld);
        #endif
        #if defined(USE_COLOR_ALPHA)&&!defined(INDOOR)
          // MSAA can extrapolate beyond a thin window reveal at a pixel
          // centre. Keep sky occlusion bounded before the fourth power.
          float shelter=clamp(vColor.a,0.,1.);
          shelter*=shelter;
          reflectedLight.indirectDiffuse*=1.-vec3(.34,.42,.49)*shelter*shelter;
        #endif`,
        )
        .replace(
          "#include <opaque_fragment>",
          reflectionShader +
            `
#include <opaque_fragment>
#ifdef INDOOR
  // Rooms are opaque, so alpha is free to tell the resolve pass where they are.
  gl_FragColor.a=0.;
#endif`,
        );
    sunVisibility(
      shader,
      light.crowns.texture,
      T.ShaderChunk.lights_fragment_begin
        .replace("getShadow( directionalShadowMap", "streetShadow( directionalShadowMap")
        // Streetlights cast no shadows, so they stay outside the rooms.
        .replace(
          "getPointLightInfo( pointLight, geometryPosition, directLight );",
          `getPointLightInfo( pointLight, geometryPosition, directLight );
          #ifdef INDOOR
            directLight.visible=false;
          #endif`,
        )
        .replace("RE_Direct( directLight,", "if (directLight.visible) RE_Direct( directLight,"),
    );
  };
  // Branches fill a wooded view. A constant finish lets the compiler drop
  // every other surface from their program.
  const bark = material.clone();
  const compile = material.onBeforeCompile;
  bark.onBeforeCompile = (shader, renderer) => {
    compile.call(bark, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "centroid varying vec3 vCourse;",
      `const vec3 vCourse=vec3(0.,0.,${finish.bark}.);`,
    );
  };
  bark.customProgramCacheKey = () => "bark";
  // Rooms share every finish with the street but read their own light.
  function indoors(uniforms: Record<string, T.IUniform>) {
    const lit = material.clone();
    lit.defines = { ...lit.defines, INDOOR: "" };
    lit.onBeforeCompile = (shader, renderer) => {
      material.onBeforeCompile(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
    };
    return lit;
  }
  // Painted windows dissolve over the rooms of an open house.
  function dissolving() {
    const fading = material.clone();
    fading.onBeforeCompile = material.onBeforeCompile;
    fading.transparent = true;
    fading.depthWrite = false;
    // Otherwise three draws each side with its own program, every frame.
    fading.forceSinglePass = true;
    return fading;
  }
  leaves.colorSpace = T.SRGBColorSpace;
  leaves.anisotropy = 4;
  const foliage = material.clone();
  foliage.map = leaves;
  foliage.alphaTest = 0.36;
  foliage.onBeforeCompile = (shader) => {
    responsivePlants(shader);
    Object.assign(shader.uniforms, breeze.uniforms, { plantEye: { value: viewer } });
    shader.vertexShader =
      wind +
      garden +
      shader.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
        vec3 lean=gardenLean();
        objectNormal.y-=dot(objectNormal.xz,lean.xz);`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        transformed+=lean*max(0.,position.y);`,
        );
    sunVisibility(shader, light.crowns.texture, T.ShaderChunk.lights_fragment_begin);
    transmitSun(shader);
  };
  return {
    foliage,
    bark,
    material,
    dissolving,
    indoors,
    seconds,
    glazing,
    carGlass,
    surroundings: streetView,
    get capturing() {
      return reflection.pending;
    },
    updateReflections(
      renderer: T.WebGLRenderer,
      scene: T.Scene,
      camera: T.Camera,
      moved: boolean,
      reset: boolean,
      relight = false,
    ) {
      if (moved) shade.bake(camera.position.x, -camera.position.z);
      const capture =
        moved || reset || relight || (!reflection.pending && seconds.value - lastSky > 6);
      glazing.visible = carGlass.visible = !(capture || reflection.pending);
      light.clouds.probe(true, capture);
      try {
        if (capture) {
          lastSky = seconds.value;
          reflection.capture(renderer, scene, camera.position, seconds.value, !reset);
        } else reflection.update(renderer, scene, seconds.value);
        glazing.envMap = carGlass.envMap = streetView.value;
      } finally {
        light.clouds.probe(false);
        glazing.visible = carGlass.visible = true;
      }
    },
  };
}
