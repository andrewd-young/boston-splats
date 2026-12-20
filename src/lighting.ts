import { SPLAT_BYTES } from "./world.ts";
type RGB = [number, number, number];
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function ramp(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Approximate summer day. Local map axes are rotated 20 degrees from east/north.
export function lighting(minutes: number) {
  const rad = Math.PI / 180;
  const lat = 42.35 * rad,
    declination = 20 * rad;
  const hour = (minutes / 60 - 12.75) * 15 * rad;
  const east = -Math.cos(declination) * Math.sin(hour);
  const north =
    Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(hour);
  const up =
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour);
  const turn = 20 * rad;
  const sunDirection: RGB = [
    east * Math.sin(turn) - north * Math.cos(turn),
    up,
    east * Math.cos(turn) + north * Math.sin(turn),
  ];
  const day = ramp(-0.16, 0.19, up),
    high = ramp(0.02, 0.54, up),
    sunlightAmount = ramp(-0.045, 0.13, up);
  const twilight = ramp(-0.23, -0.035, up) * (1 - ramp(-0.035, 0.33, up));
  const skyTop = mix([0.032, 0.055, 0.131], [0.14, 0.42, 0.76], day);
  const horizon = mix(
    mix([0.13, 0.15, 0.25], [0.94, 0.88, 0.76], day),
    [0.95, 0.46, 0.26],
    twilight * 0.76,
  );
  const sunlight = mix([0, 0, 0], mix([1, 0.44, 0.16], [1, 0.89, 0.7], high), sunlightAmount);
  const ambientLight = mix([0.19, 0.24, 0.39], [0.48, 0.56, 0.68], day);
  const directColor = mix(
    ambientLight,
    mix([1.26, 0.71, 0.39], [1.1, 1.02, 0.94], high),
    sunlightAmount,
  );
  return { sunDirection, skyTop, horizon, sunlight, ambientLight, directColor };
}

export function setLighting(gl: WebGL2RenderingContext, programs: WebGLProgram[], minutes: number) {
  const values = lighting(minutes);
  for (const program of programs) {
    gl.useProgram(program);
    for (const [name, rgb] of Object.entries(values))
      gl.uniform3fv(gl.getUniformLocation(program, name), rgb);
  }
}

// Bake pools of light from the same lamp points that appear in the scene.
export function lampMap(points: Uint8Array) {
  const field = new Uint8Array(512 * 512);
  const coords = new Float32Array(points.buffer, points.byteOffset, points.length / 4);
  for (let offset = 0; offset < points.length; offset += SPLAT_BYTES) {
    if (points[offset + 23] !== 6) continue;
    const cx = 256 + coords[offset / 4] * 2,
      cz = 256 + coords[offset / 4 + 2] * 2;
    for (let z = Math.max(0, Math.floor(cz) - 20); z <= Math.min(511, cz + 20); z++) {
      for (let x = Math.max(0, Math.floor(cx) - 20); x <= Math.min(511, cx + 20); x++) {
        const d2 = (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2;
        const i = z * 512 + x;
        field[i] = Math.min(255, field[i] + Math.round(128 * Math.exp(-d2 / 90)));
      }
    }
  }
  return field;
}
