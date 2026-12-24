import { breeze } from "./wind.ts";
import { detailRange } from "./lod.ts";
import meterShader from "../shaders/meter.glsl?raw";
import blurShader from "../shaders/blur.glsl?raw";
import glowShader from "../shaders/glow.glsl?raw";
import type { Daylight } from "./daylight.ts";
import * as T from "three";
import vertexShader from "../shaders/meter.vert.glsl?raw";
import resolveShader from "../shaders/resolve.glsl?raw";
import { cloudLight } from "./clouds.ts";
import shadow from "../shaders/cloudShadow.glsl?raw";
import crown from "../shaders/crown.glsl?raw";
import fog from "../shaders/fog.glsl?raw";
import marchShader from "../shaders/fog.frag.glsl?raw";
import filterShader from "../shaders/fogBlur.glsl?raw";
import fragmentShader from "../shaders/display.glsl?raw";

// Resolve depth and linear radiance together. Keep probe and river renders linear.
export function presentation(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  light: Daylight,
  surroundings: T.IUniform<T.CubeTexture | null>,
) {
  const size = new T.Vector2();
  const target = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  });
  // Before the first lighting update, all streetlight slots are present.
  // Queue their shader variants for the linear scene target so sunset can
  // reuse them without paying for point lights in the daytime draw.
  renderer.setRenderTarget(target);
  try {
    renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(null);
  }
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
  const meter = pass(meterShader, { ...view, surroundings });
  let history = glow.clone(),
    resolved = glow.clone();
  const previousClip = new T.Matrix4();
  const eye = new T.Vector3(),
    direction = new T.Quaternion(),
    sun = new T.Vector3();
  let lastTime = -Infinity;
  const valid = { value: false };
  const previousColor = { value: null as T.Texture | null };
  const screen = {
    ...view,
    depthMap: { value: target.depthTexture },
    resolution: { value: size },
  };
  const resolve = pass(resolveShader, {
    ...screen,
    radiance,
    detailRange: { value: detailRange },
    history: previousColor,
    previousClip: { value: previousClip },
    valid,
  });
  const color = { value: resolved.texture };
  const cell = 6;
  const air = {
    cell: { value: cell },
    ...cloudLight,
    hazeDensity: breeze.hazeDensity,
    ...light.uniforms,
    ...screen,
  };
  const volume = glow.clone(),
    scratch = glow.clone();
  const solidDepth = { value: null as T.Texture | null };
  const march = pass(shadow + crown + fog + marchShader, {
    ...air,
    resolved: color,
    shadowMatrix: { value: light.shadow.matrix },
    solidDepth,
    crownDepth: { value: light.crowns.texture },
  });
  const source = { value: volume.texture };
  const filter = pass(fog + filterShader, { source, axis: { value: axis } });
  const localFog = { value: false };
  const quad = pass(shadow + fog + fragmentShader, {
    ...air,
    localFog,
    fogMap: { value: volume.texture },
    radiance: color,
    glow: { value: null as T.Texture | null },
  });
  return (time: number, dt: number, jumped = false) => {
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
    valid.value =
      !jumped &&
      target.texture.type === T.HalfFloatType &&
      time - lastTime < 200 &&
      history.width === size.x &&
      history.height === size.y &&
      eye.distanceToSquared(camera.position) < 4 &&
      Math.abs(direction.dot(camera.quaternion)) > 0.99 &&
      sun.equals(light.dir);
    lastTime = time;
    eye.copy(camera.position);
    direction.copy(camera.quaternion);
    sun.copy(light.dir);
    // Transform current view space directly to previous clip space.
    previousClip.multiply(camera.matrixWorld);
    previousColor.value = valid.value ? history.texture : null;
    resolved.setSize(size.x, size.y);
    renderer.setRenderTarget(resolved);
    renderer.render(resolve, camera);
    previousClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    color.value = resolved.texture;
    // Byte targets cannot store metre depth. Reuse one spatial resolve
    // there and leave the second target unallocated on the GPU.
    if (target.texture.type === T.HalfFloatType) {
      const swap = history;
      history = resolved;
      resolved = swap;
    }
    solidDepth.value = light.shadow.map?.depthTexture ?? null;
    localFog.value =
      target.texture.type === T.HalfFloatType &&
      light.shadow.autoUpdate &&
      !!solidDepth.value &&
      breeze.hazeDensity.value > 0;
    if (localFog.value) {
      const width = Math.ceil(size.x / cell),
        height = Math.ceil(size.y / cell);
      volume.setSize(width, height);
      scratch.setSize(width, height);
      renderer.setRenderTarget(volume);
      renderer.render(march, camera);
      axis.set(1, 0);
      source.value = volume.texture;
      renderer.setRenderTarget(scratch);
      renderer.render(filter, camera);
      axis.set(0, 1);
      source.value = scratch.texture;
      renderer.setRenderTarget(volume);
      renderer.render(filter, camera);
    }
    renderer.setRenderTarget(null);
    renderer.render(quad, camera);
  };
}
