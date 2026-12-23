import { records } from "../src/neighborhoods/records.ts";
import { profile } from "../src/neighborhoods/back-bay/profile.ts";
import { meadow } from "../src/vegetation/grass.ts";
import { spray } from "../src/terrain/spray.ts";
import { canopy as shoots, crownFill } from "../src/vegetation/leaves.ts";
import { stones } from "../src/terrain/stones.ts";
import { streetLights } from "../src/streets/lamps.ts";
import { presentation } from "../src/render/presentation.ts";
import { Instances } from "../src/render/model.ts";
import { bankPlants } from "../src/vegetation/garden.ts";
import { meter } from "../src/streets/hardware.ts";
import { transition } from "../src/render/lod.ts";
import * as T from "three";
import { backBay } from "../src/neighborhoods/back-bay/index.ts";
import { daylight } from "../src/render/daylight.ts";
import { district } from "../src/generation/district.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { loadTextures } from "../src/render/textures.ts";
import { streetscape } from "../src/render/material.ts";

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
  const textures = await loadTextures(renderer);
  // Check actual GPU slices and the last mip after the staging buffers are gone.
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  try {
    for (const texture of textures[0]) {
      const { depth, width, data } = texture.image;
      if (depth !== 18 || width !== 1024 || data !== null) throw Error("Unexpected surface array");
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
          gl.readPixels(0, 0, count, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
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
  const { material, foliage, updateReflections, glazing, surroundings } = streetscape(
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
  const canopy = crownFill(1, { value: 0 }, { value: new T.Vector2() }, light.crowns.texture);
  canopy.mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -3));
  canopy.mesh.setColorAt(0, new T.Color(0x709743));
  const leaves = shoots(1, light.crowns.texture);
  leaves.mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(-0.5, 0, -2));
  leaves.mesh.setColorAt(0, new T.Color(0x69903b));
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
    leaves.mesh.castShadow
  )
    throw Error("Leaf poses must share one continuous coverage pass");
  scene.add(canopy.mesh, leaves.mesh);
  const props = new Instances();
  props.place(meter, [0, -1, -2], 0);
  props.place(bankPlants.get("shrub")!, [0, 0, -2], 0);
  transition(foliage);
  props.attach(scene, material, foliage);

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
  pass = "canopy";
  light.crowns.render(renderer, scene);
  renderer.shadowMap.needsUpdate = true;
  pass = "cube";
  const beforeWarmup = scene.children.length;
  meadow(map, scene);
  updateReflections(renderer, scene, camera, true, true);
  if (
    scene.children.length !== beforeWarmup ||
    !programs.some(({ stages }) =>
      stages.some((s) => s.stage === "vert" && s.source.includes("uniform float clock;")),
    )
  )
    throw Error("Grass must initialize on the first capture and release its sample");
  pass = "display";
  renderer.render(scene, camera);
  pass = "resolve";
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
  if (gl.isContextLost()) throw Error("Lost WebGL2 context");
  return programs;
}
