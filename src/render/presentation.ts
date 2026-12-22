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
  const blur = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: blurShader,
      uniforms: { source: { value: glow.texture }, axis: { value: axis } },
    }),
  );
  blur.frustumCulled = false;
  const extract = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader,
      uniforms: { radiance: { value: target.texture } },
      fragmentShader: glowShader,
    }),
  );
  extract.frustumCulled = false;
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...light.uniforms,
        cameraWorld: { value: camera.matrixWorld },
        radiance: { value: target.texture },
        glow: { value: null as T.Texture | null },
        depthMap: { value: target.depthTexture },
        resolution: { value: size },
        inverseProjection: { value: camera.projectionMatrixInverse },
      },
    }),
  );
  quad.frustumCulled = false;
  return () => {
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
