import { Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { grade } from "../generation/geography.ts";
import press from "../shaders/press.glsl?raw";

// World-space contacts are shared by grass and garden instances, including
// patches rebuilt while a footprint is fading. W holds remaining pressure.
const trail = Array.from({ length: 7 }, () => new Vector4(0, 0, 0, 0));
let previous = -Infinity,
  sampled = -Infinity;
export function footsteps(x: number, z: number, level: number, time: number) {
  const y = grade(x, z) + level;
  const head = trail[0];
  if (time - previous > 0.7 || Math.hypot(head.x - x, head.y - y, head.z + z) > 1) {
    for (const point of trail) point.set(x, y, -z, 0);
    sampled = time;
  }
  if (time - sampled >= 0.1) {
    for (let i = trail.length - 1; i > 0; i--) trail[i].copy(trail[i - 1]);
    sampled = time;
  }
  for (let i = 1; i < trail.length; i++)
    trail[i].w = Math.max(0, trail[i].w - (time - previous) / 0.7);
  head.set(x, y, -z, 1);
  previous = time;
}

export function responsivePlants(shader: WebGLProgramParametersWithUniforms, grass = false) {
  shader.uniforms.trail = { value: trail };
  shader.vertexShader =
    `#define CONTACTS ${trail.length}\n` +
    press +
    "\n" +
    shader.vertexShader.replace(
      "#include <project_vertex>",
      `applyPressure(transformed,${grass ? "0.8" : "0.34"});
    #include <project_vertex>`,
    );
}
