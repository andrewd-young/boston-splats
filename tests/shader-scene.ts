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
  const { material, capture } = await streetscape(district(backBay.data, backBay.profile));
  const batch = new Batch();
  batch.quad([-2, -2, -4], [2, -2, -4], [2, 3, -4], [-2, 3, -4], 0xffffff, finish.brick);
  scene.add(batch.mesh(transition(material)));
  const props = new Instances();
  props.place(meter, [0, -1, -2], 0);
  props.attach(scene, material);
  daylight(scene, 924).follow(0, 0);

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
  if (gl.isContextLost()) throw Error("Lost WebGL2 context");
  return programs;
}
