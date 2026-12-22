import { spray } from "../src/terrain/spray.ts";
import { crownFill } from "../src/vegetation/leaves.ts";
import { stones } from "../src/terrain/stones.ts";
import { streetLights } from "../src/streets/lamps.ts";
import { presentation } from "../src/render/presentation.ts";
import { Instances } from "../src/render/model.ts";
import { meter } from "../src/streets/hardware.ts";
import { transition } from "../src/render/lod.ts";
import * as T from "three";
import { backBay } from "../src/neighborhoods/back-bay/index.ts";
import { daylight } from "../src/render/daylight.ts";
import { district } from "../src/generation/district.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { streetscape } from "../src/render/material.ts";

export async function renderShaders() {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(32, 32);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw Error("WebGL2 required");

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(64, 1, 0.08, 1300);
  const light = await daylight(scene, 1015);
  light.follow(0, 0);
  const map = district(backBay.data, backBay.profile);
  const { material, capture, glazing } = await streetscape(map, light);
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
  const canopy = crownFill(1, { value: 0 }, { value: new T.Vector2() });
  canopy.mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -3));
  canopy.mesh.setColorAt(0, new T.Color(0x709743));
  scene.add(canopy.mesh);
  const props = new Instances();
  props.place(meter, [0, -1, -2], 0);
  props.attach(scene, material);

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
  capture(renderer, scene, camera);
  pass = "display";
  renderer.render(scene, camera);
  pass = "resolve";
  const display = presentation(renderer, scene, camera, light);
  display();
  pass = "night";
  light.update(1320);
  light.follow(0, 0);
  illuminate(0, 0);
  display();
  if (gl.isContextLost()) throw Error("Lost WebGL2 context");
  return programs;
}
