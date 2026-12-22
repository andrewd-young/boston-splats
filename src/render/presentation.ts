import { detailRange } from "./lod.ts";
import meterShader from "../shaders/meter.glsl?raw";
import blurShader from "../shaders/blur.glsl?raw";
import glowShader from "../shaders/glow.glsl?raw";
import type { Daylight } from "./daylight.ts";
import * as T from "three";
import vertexShader from "../shaders/meter.vert.glsl?raw";
import fragmentShader from "../shaders/display.glsl?raw";

// Resolve depth and linear radiance together. Keep probe and river renders linear.
export function presentation(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  light: Daylight,
  surroundings: T.CubeTexture,
) {
  const size = new T.Vector2();
  const target = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  });
  const glow = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: target.texture.type,
  });
  const blurTarget = glow.clone();
  const axis = new T.Vector2();
  const plane = new T.PlaneGeometry(2, 2);
  function pass(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    const mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
  const blur = pass(blurShader, { source: { value: glow.texture }, axis: { value: axis } });
  const radiance = { value: target.texture };
  const extract = pass(glowShader, { radiance });
  // Keep the meter on the GPU. Alternate one-pixel targets so the new
  // reading can start at the interpolated value of the previous one.
  let current = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }),
    spare = current.clone(),
    nextReading = 0;
  const exposureRange = { value: null as T.Texture | null };
  const adaptation = { value: -1 };
  const view = {
    cameraWorld: { value: camera.matrixWorld },
    inverseProjection: { value: camera.projectionMatrixInverse },
    exposureRange,
    adaptation,
  };
  const meter = pass(meterShader, { ...view, surroundings: { value: surroundings } });
  const quad = pass(fragmentShader, {
    ...light.uniforms,
    ...view,
    radiance,
    glow: { value: null as T.Texture | null },
    depthMap: { value: target.depthTexture },
    detailRange: { value: detailRange },
    resolution: { value: size },
  });
  return (time: number, dt: number) => {
    if (exposureRange.value) adaptation.value = T.MathUtils.damp(adaptation.value, 1, 2.3, dt);
    if (time >= nextReading) {
      renderer.setRenderTarget(spare);
      renderer.render(meter, camera);
      exposureRange.value = spare.texture;
      const previous = current;
      current = spare;
      spare = previous;
      adaptation.value = 0;
      nextReading = time + 300;
    }
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x, size.y);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    if (light.uniforms.night.value > 0) {
      glow.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
      renderer.setRenderTarget(glow);
      renderer.render(extract, camera);
      blurTarget.setSize(glow.width, glow.height);
      axis.set(1 / glow.width, 0);
      blur.material.uniforms.source.value = glow.texture;
      renderer.setRenderTarget(blurTarget);
      renderer.render(blur, camera);
      axis.set(0, 1 / glow.height);
      blur.material.uniforms.source.value = blurTarget.texture;
      renderer.setRenderTarget(glow);
      renderer.render(blur, camera);
      quad.material.uniforms.glow.value = glow.texture;
    }
    renderer.setRenderTarget(null);
    renderer.render(quad, camera);
  };
}
