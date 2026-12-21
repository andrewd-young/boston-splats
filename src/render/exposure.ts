import * as T from "three";
import vertexShader from "../shaders/meter.vert.glsl?raw";
import fragmentShader from "../shaders/meter.glsl?raw";

// Use the existing linear street capture as a view-dependent light meter.
// A small log-luminance sample keeps glints from pumping the exposure.
export function exposure(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  surroundings: T.CubeTexture,
) {
  const target = new T.WebGLRenderTarget(8, 6, { depthBuffer: false });
  const bytes = new Uint8Array(8 * 6 * 4);
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        surroundings: { value: surroundings },
        inverseProjection: { value: camera.projectionMatrixInverse },
        cameraWorld: { value: camera.matrixWorld },
      },
    }),
  );
  quad.frustumCulled = false;
  let next = 0,
    pending = false,
    goal = 1;
  return (time: number, dt: number) => {
    renderer.toneMappingExposure = T.MathUtils.damp(renderer.toneMappingExposure, goal, 2.3, dt);
    if (pending || time < next) return;
    next = time + 300;
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
    renderer.setRenderTarget(null);
    pending = true;
    void renderer
      .readRenderTargetPixelsAsync(target, 0, 0, 8, 6, bytes)
      .then(() => {
        let sum = 0;
        for (let i = 0; i < bytes.length; i += 4) sum += bytes[i];
        const stops = (sum / (255 * 48)) * 10 - 8;
        goal = T.MathUtils.clamp(2 ** ((-3.1 - stops) * 0.21), 0.82, 1.22);
      })
      .finally(() => {
        pending = false;
      });
  };
}
