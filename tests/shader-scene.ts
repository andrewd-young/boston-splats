import { records } from "../src/neighborhoods/records.ts";
import { profile } from "../src/neighborhoods/back-bay/profile.ts";
import { crownLayer } from "../src/render/crown.ts";
import { cloudLight } from "../src/render/clouds.ts";
import { breeze } from "../src/render/wind.ts";
import { meadow } from "../src/vegetation/grass.ts";
import { spray } from "../src/terrain/spray.ts";
import { canopy as shoots, crownFill } from "../src/vegetation/leaves.ts";
import { stones } from "../src/terrain/stones.ts";
import { streetLights } from "../src/streets/lamps.ts";
import { presentation } from "../src/render/presentation.ts";
import { Instances } from "../src/render/model.ts";
import { bankPlants } from "../src/vegetation/garden.ts";
import { meter } from "../src/streets/hardware.ts";
import { parkedCar } from "../src/streets/parking.ts";
import { transition, viewer } from "../src/render/lod.ts";
import * as T from "three";
import { backBay } from "../src/neighborhoods/back-bay/index.ts";
import { daylight } from "../src/render/daylight.ts";
import { district } from "../src/generation/district.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { loadTextures } from "../src/render/textures.ts";
import { contact } from "../src/render/contact.ts";
import { streetscape } from "../src/render/material.ts";

// A frozen tree must cast the same shadow after its tile is rebuilt,
// even when another tree precedes it in the new instance buffer.
function checkWind(renderer: T.WebGLRenderer, crowns: T.Texture) {
  const target = new T.WebGLRenderTarget(96, 96);
  const camera = new T.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 10);
  camera.position.set(32, 4, 0);
  camera.layers.set(crownLayer);
  function sample(order: number[]) {
    const fill = crownFill(2, crowns);
    const group = new T.Group();
    for (const x of order) {
      const { mesh } = fill.tree();
      mesh.position.set(x, 0, -3);
      mesh.scale.setScalar(4);
      for (let j = 0; j < 2; j++)
        mesh.setMatrixAt(
          j,
          new T.Matrix4().makeScale(0.25, 0.25, 0.25).setPosition(j * 0.025, 1, 0),
        );
      group.add(mesh);
    }
    renderer.setRenderTarget(target);
    renderer.render(group, camera);
    const pixels = new Uint8Array(96 * 96 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 96, 96, pixels);
    renderer.setRenderTarget(null);
    for (const mesh of group.children) (mesh as T.InstancedMesh).dispose();
    fill.material.dispose();
    fill.optical.dispose();
    return pixels;
  }
  const single = sample([32]);
  const reordered = sample([4, 32]);
  breeze.advance(0.23);
  const moving = sample([32]);
  target.dispose();
  if (!single.every((v, i) => v === reordered[i]) || !single.some((v, i) => v !== moving[i]))
    throw Error("Crown motion must respond to time and survive regrouping");
}

// Hold the camera and light fixed so only the walking eye controls
// wind detail, including when the scene is seen in a reflection.
function checkGardenWind(renderer: T.WebGLRenderer, foliage: T.Material) {
  const scene = new T.Scene();
  const plants = new Instances();
  plants.place(bankPlants.get("reeds")!, [0, 0, -3], 0.85, 0xffffff, [0.8, 1.1, 1.2]);
  plants.attach(scene, foliage);
  scene.add(new T.AmbientLight(0xffffff, 2));
  const camera = new T.OrthographicCamera(-1, 1, 1.8, -0.2, 0.1, 10);
  const target = new T.WebGLRenderTarget(96, 96);
  const previous = viewer.clone();
  renderer.setRenderTarget(target);
  function sample(x: number) {
    viewer.set(x, 0, 0);
    renderer.render(scene, camera);
    const bytes = new Uint8Array(96 * 96 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 96, 96, bytes);
    return bytes;
  }
  const close = sample(0),
    distant = sample(62);
  breeze.advance(0.47);
  const moving = sample(0),
    still = sample(62);
  viewer.copy(previous);
  renderer.setRenderTarget(null);
  target.dispose();
  for (const m of scene.children) if (m instanceof T.InstancedMesh) m.dispose();
  if (
    !close.some((v, i) => v !== moving[i]) ||
    !distant.some((v, i) => i % 4 !== 3 && v > 0) ||
    !distant.every((v, i) => v === still[i])
  )
    throw Error("Garden wind must move nearby reeds and settle beyond 60 m");
}

// An isolated edge must keep its material and texel phase across a contact refresh.
function checkBoundaries(map: ReturnType<typeof district>) {
  function strip(x: number): typeof map.grass {
    return [
      [
        [
          [x, -2],
          [x + 2, -2],
          [x + 2, 2],
          [x, 2],
          [x, -2],
        ],
      ],
    ];
  }
  const shade = contact({
    ...map,
    grass: strip(0),
    parking: strip(8),
    walls: [],
    sites: [],
    pitches: [],
    walkMaterials: { ...map.walkMaterials, gravel: [...strip(4), ...strip(6)], packed: [] },
  });
  const canvas = shade.texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  function sample(x: number) {
    shade.bake(x, 0);
    const row = ctx.getImageData(512 - 8 * x, 1536, 80, 1).data;
    const pixel = (meters: number) => meters * 8 * 4;
    const red = 0,
      green = 1,
      blue = 2;
    for (const channel of [red, green]) {
      const edge = pixel(channel === red ? 0 : 4);
      const other = channel === red ? green : red;
      if (
        row[edge + channel] < 200 ||
        row[edge + other] ||
        row[edge + blue] ||
        row[edge + pixel(0.25) + channel] >= row[edge + channel] ||
        row[edge + pixel(1) + channel]
      )
        throw Error("Incorrect ground boundary falloff or material");
    }
    // Gravel ends exactly where asphalt starts. Both channels must survive
    // at that join, and the blue midpoint must lie between the two texels.
    const drive = pixel(8);
    const asphalt = (offset: number) => row[drive + 4 * offset + blue];
    if (
      row[drive + green] < 200 ||
      !(
        asphalt(-2) < asphalt(-1) &&
        asphalt(-1) < 128 &&
        asphalt(0) > 128 &&
        asphalt(0) < asphalt(1)
      ) ||
      asphalt(5) !== 255
    )
      throw Error("Lost the signed asphalt edge at a gravel junction");
    return row;
  }
  const initial = sample(0),
    shifted = sample(30);
  if (initial.some((v, i) => v !== shifted[i])) throw Error("Ground boundaries moved with camera");
  shade.texture.dispose();
  shade.sky.dispose();
}

export async function renderShaders() {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(32, 32);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw Error("WebGL2 required");

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(64, 1, 0.18, 1300);
  const light = await daylight(scene, 1015);
  light.follow(0, 0);
  const map = district(await records(backBay), profile);
  checkBoundaries(map);
  const textures = await loadTextures(renderer);
  // Check actual GPU slices and the last mip after the staging buffers are gone.
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  try {
    for (const texture of textures[0]) {
      const { depth, width, data } = texture.image;
      if (depth !== 21 || width !== 1024 || data !== null) throw Error("Unexpected surface array");
      const { __webglTexture: handle } = renderer.properties.get(texture) as {
        __webglTexture: WebGLTexture;
      };
      const rows = new Set<string>();
      const pixels = new Uint8Array(64);
      for (let layer = 0; layer < depth; layer++) {
        for (const level of [0, Math.log2(width)]) {
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, handle, level, layer);
          const count = level ? 1 : 16;
          pixels.fill(0);
          // Some scans have identical borders. Compare interior texels.
          const center = level ? 0 : width / 2 - 12;
          gl.readPixels(center, center, count, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          for (let i = 0; i < count; i++)
            if (pixels[4 * i + 3] !== 255)
              throw Error(`Missing surface layer ${layer}, mip ${level}`);
          if (!level) rows.add(pixels.join());
        }
      }
      if (rows.size !== depth) throw Error("Duplicate surface layers");
    }
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(framebuffer);
  }
  const { material, foliage, updateReflections, glazing, carGlass, surroundings } = streetscape(
    map,
    light,
    textures,
  );
  const illuminate = streetLights(scene, map.sites, light);
  illuminate(0, 0);
  scene.add(stones(new Float32Array([0, 0, -2, 3, 0.15, 0.08, 0.11, 1, 0, 0.6, 0.2]), -4, 0));
  const cascade = map.landmarks.find((l) => l.cascade)!.cascade!;
  scene.add(spray({ ...cascade, origin: [0, 3], count: 1 }, { value: 1 }, light.uniforms.night));
  const batch = new Batch();
  batch.quad([-2, -2, -4], [2, -2, -4], [2, 3, -4], [-2, 3, -4], 0xffffff, finish.brick);
  scene.add(batch.mesh(transition(material)));
  const pane = batch.mesh(transition(glazing));
  pane.castShadow = false;
  scene.add(pane);
  const canopy = crownFill(1, light.crowns.texture).tree();
  canopy.mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -3));
  canopy.mesh.setColorAt(0, new T.Color(0x709743));
  const leaves = shoots(light.crowns.texture).tree();
  leaves.count = 1;
  leaves.setMatrixAt(0, new T.Matrix4().makeTranslation(-0.5, 0, -2));
  leaves.setColorAt(0, new T.Color(0x69903b));
  const coverage = canopy.coverage;
  const twig = canopy.mesh.material.map!;
  if (
    !twig.premultiplyAlpha ||
    twig.colorSpace !== T.NoColorSpace ||
    coverage.material.uniforms.sprayMap.value !== twig
  )
    throw Error("Visible leaves and optical depth must share filtered blade data");
  const canvas = twig.image as HTMLCanvasElement;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
  let area = 0,
    folds = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    area += alpha;
    if (Math.abs(pixels[i + 1] - 128) > 25) folds += alpha;
  }
  const cover = area / (canvas.width * canvas.height);
  if (cover < 0.15 || cover > 0.4 || folds < area * 0.25)
    throw Error(`Unexpected twig coverage ${cover} or fold variation ${folds / area}`);
  if (
    coverage.instanceMatrix !== canopy.mesh.instanceMatrix ||
    canopy.mesh.castShadow ||
    leaves.castShadow
  )
    throw Error("Leaf poses must share one continuous coverage pass");
  scene.add(canopy.mesh, leaves);
  const props = new Instances();
  props.place(meter, [0, -1, -2], 0);
  props.place(bankPlants.get("shrub")!, [0, 0, -2], 0);
  transition(foliage);
  parkedCar(props, { kind: "car", x: 1, z: 4, radius: 0 }, () => -1);
  props.attach(scene, material, foliage, transition(carGlass));

  // Inspect exactly what Three submitted, before it releases the shader objects.
  let pass = "cube";
  const programs: {
    pass: string;
    linked: boolean;
    log: string;
    stages: {
      stage: string;
      source: string;
      compiled: boolean;
      log: string;
    }[];
  }[] = [];
  const link = gl.linkProgram.bind(gl);
  gl.linkProgram = (program) => {
    link(program);
    const stages = (gl.getAttachedShaders(program) ?? []).map((shader) => ({
      stage: gl.getShaderParameter(shader, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER ? "frag" : "vert",
      source: gl.getShaderSource(shader) ?? "",
      compiled: Boolean(gl.getShaderParameter(shader, gl.COMPILE_STATUS)),
      log: gl.getShaderInfoLog(shader) ?? "",
    }));
    programs.push({
      pass,
      stages,
      linked: Boolean(gl.getProgramParameter(program, gl.LINK_STATUS)),
      log: gl.getProgramInfoLog(program) ?? "",
    });
  };
  pass = "clouds";
  function solarSamples(coverage: number, restored = false) {
    breeze.coverage = coverage;
    light.clouds.render(renderer, camera, light.dir, false, false, restored);
    const target = cloudLight.solarMap.value!.renderTarget as T.WebGLRenderTarget;
    const bytes = new Uint8Array(target.width * 4);
    renderer.readRenderTargetPixels(target, 0, 100, target.width, 1, bytes);
    return bytes;
  }
  const initial = breeze.coverage;
  const clear = solarSamples(0);
  const cloudy = solarSamples(initial);
  if (
    !clear.every((v) => v === 255) ||
    !cloudy.some((v) => v < 50) ||
    !cloudy.some((v) => v === 255)
  )
    throw Error("Solar transmission must distinguish clear sky, cloud cores and gaps");
  // Simulate losing the cached map while the lighting settings stay fixed.
  renderer.setRenderTarget(cloudLight.solarMap.value!.renderTarget as T.WebGLRenderTarget);
  renderer.clear();
  renderer.setRenderTarget(null);
  const recovered = solarSamples(initial, true);
  if (!recovered.every((v, i) => v === cloudy[i]))
    throw Error("Cloud shadows must recover at a fixed sun angle");
  const travel = cloudLight.cloudTravel.value.clone();
  breeze.advance(0.2);
  light.clouds.render(renderer, camera, light.dir, false, false);
  if (travel.equals(cloudLight.cloudTravel.value))
    throw Error("Cloud shadows must move with the wind");
  pass = "canopy";
  light.crowns.render(renderer, scene);
  checkWind(renderer, light.crowns.texture);
  pass = "garden";
  checkGardenWind(renderer, foliage);
  renderer.shadowMap.needsUpdate = true;
  pass = "cube";
  const beforeWarmup = scene.children.length;
  meadow(map, scene);
  updateReflections(renderer, scene, camera, true, true);
  if (
    scene.children.length !== beforeWarmup ||
    !programs.some(({ stages }) =>
      stages.some((s) => s.stage === "vert" && s.source.includes("uniform vec3 grassEye;")),
    )
  )
    throw Error("Grass must initialize on the first capture and release its sample");
  pass = "display";
  renderer.render(scene, camera);
  pass = "resolve";
  const readPixels = gl.readPixels;
  let readback = false;
  gl.readPixels = () => {
    readback = true;
  };
  for (const child of scene.children) if (child instanceof T.PointLight) child.visible = true;
  const display = presentation(renderer, scene, camera, light, surroundings);
  illuminate(0, 0);
  display(0, 0);
  camera.position.x += 0.05;
  display(16, 0.016);
  for (let i = 1; i <= 2; i++) {
    camera.position.x = 30 * i;
    updateReflections(renderer, scene, camera, true, false);
    for (let face = 0; face < 6; face++) updateReflections(renderer, scene, camera, false, false);
    display(i * 100, 0.08);
    if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL error during reflection swap");
  }
  camera.position.x = 0;
  updateReflections(renderer, scene, camera, true, true);
  renderer.setSize(48, 48);
  display(300, 0.08);
  pass = "night";
  light.update(1320);
  light.clouds.render(renderer, camera, light.dir, false, false);
  if (cloudLight.shadowStrength.value !== 0)
    throw Error("Cloud shadows remained active after sunset");
  light.follow(0, 0);
  illuminate(0, 0);
  if (!scene.children.some((child) => child instanceof T.PointLight && child.intensity > 0))
    throw Error("No active streetlights at night");
  const before = surroundings.value;
  updateReflections(renderer, scene, camera, false, false, true);
  if (surroundings.value !== before) throw Error("Time change forced a synchronous capture");
  for (let face = 0; face < 6; face++) updateReflections(renderer, scene, camera, false, false);
  if (surroundings.value === before) throw Error("Night reflection did not finish");
  display(600, 0.08);
  if (readback) throw Error("The exposure meter must stay on the GPU");
  if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL error during resolve");
  gl.readPixels = readPixels;
  // An unlit black wall contributes no radiance. Looking towards the sun,
  // toggling its shadow isolates direct in-scattering along the view ray.
  light.update(1015);
  light.follow(0, 0);
  cloudLight.shadowStrength.value = 0;
  for (const child of scene.children)
    if (child instanceof T.Mesh || child instanceof T.Group) child.visible = false;
  camera.position.set(0, 18, 0);
  const wall = new T.Mesh(new T.BoxGeometry(48, 48, 1), new T.MeshBasicMaterial({ color: 0 }));
  wall.position.copy(camera.position).addScaledVector(light.dir, 30);
  wall.lookAt(camera.position);
  camera.lookAt(wall.position);
  scene.add(wall);
  renderer.setSize(51, 51);
  function veil(density: number, shadow: boolean, draw = display) {
    breeze.hazeDensity.value = density;
    wall.castShadow = shadow;
    renderer.shadowMap.needsUpdate = true;
    draw(700, 0, true);
    const pixel = new Uint8Array(4);
    gl.readPixels(25, 25, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return pixel[0];
  }
  const initialDensity = breeze.hazeDensity.value;
  const clearAir = veil(0, false),
    openAir = veil(0.003, false),
    blocked = veil(0.003, true);
  // Force the byte path on the same GPU. It cannot store signed sky
  // corrections or metric depth, so the wall shadow must have no effect.
  const supportsVolume = renderer.extensions.has("EXT_color_buffer_float");
  const has = renderer.extensions.has;
  renderer.extensions.has = (name) =>
    name !== "EXT_color_buffer_float" && has.call(renderer.extensions, name);
  const byteDisplay = presentation(renderer, scene, camera, light, surroundings);
  renderer.extensions.has = has;
  const analytic = veil(0.003, false, byteDisplay);
  if (!analytic || analytic !== veil(0.003, true, byteDisplay) || gl.getError() !== gl.NO_ERROR)
    throw Error("Analytic haze fallback failed");
  breeze.hazeDensity.value = initialDensity;
  wall.geometry.dispose();
  wall.material.dispose();
  const shadowCorrect = supportsVolume ? openAir > blocked + 5 : openAir === blocked;
  if (clearAir !== 0 || blocked <= 0 || !shadowCorrect)
    throw Error(
      `Unexpected fog over black wall: clear ${clearAir}, lit ${openAir}, blocked ${blocked}`,
    );
  if (gl.isContextLost()) throw Error("Lost WebGL2 context");
  return programs;
}
