import * as T from "three";
import { breeze } from "./wind.ts";
import { scatter, skyRows } from "./atmosphere.ts";
import { cloudNoise } from "./cloudNoise.ts";
import vertexShader from "../shaders/meter.vert.glsl?raw";
import density from "../shaders/cloudDensity.glsl?raw";
import march from "../shaders/clouds.frag.glsl?raw";
import solar from "../shaders/solar.frag.glsl?raw";

// One repeating solar projection for all receivers, independent of city tiles.
export const cloudLight = {
  solarMap: { value: null as T.Texture | null },
  solarSlope: { value: new T.Vector2() },
  shadowStrength: { value: 0 },
  cloudTravel: { value: new T.Vector2() },
};

export function cloudLayer(light: Record<string, T.IUniform>) {
  const volume = new T.Data3DTexture(cloudNoise(64, true, breeze.seed), 64, 64, 64);
  volume.wrapR = T.RepeatWrapping;
  const weather = new T.DataTexture(cloudNoise(256, false, breeze.seed + 1), 256, 256);
  for (const texture of [volume, weather]) {
    texture.format = T.RedFormat;
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.needsUpdate = true;
  }
  const columns = new Uint16Array(skyRows * 8);
  const air = new T.DataTexture(columns, skyRows, 2, T.RGBAFormat, T.HalfFloatType);
  air.minFilter = air.magFilter = T.LinearFilter;
  const plane = new T.PlaneGeometry(2, 2);
  const origin = new T.Vector3();
  const coverage = { value: breeze.coverage };
  const uniforms = {
    ...light,
    shape: { value: volume },
    weatherMap: { value: weather },
    cloudOrigin: { value: origin },
    coverage,
  };
  function pass(source: string) {
    const mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader: density + source,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
  const skyPass = pass(march),
    solarPass = pass(solar);
  const shadows = new T.WebGLRenderTarget(512, 512, {
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
  });
  cloudLight.solarMap.value = shadows.texture;
  function atlas() {
    const target = new T.WebGLRenderTarget(2048, 512, {
      depthBuffer: false,
      wrapS: T.RepeatWrapping,
    });
    return { target, eye: new T.Vector3() };
  }
  let current = atlas(),
    spare = atlas();
  const eye = new T.Vector3(),
    lastSun = new T.Vector3();
  const shift = new T.Vector3(),
    oldShift = new T.Vector3();
  const sky = {
    airTable: { value: air },
    cloudView: { value: current.target.texture },
    priorView: { value: spare.target.texture },
    shift: { value: shift },
    oldShift: { value: oldShift },
    cloudBlend: { value: 1 },
  };
  const probeShift = new T.Vector3(),
    probeOld = new T.Vector3();
  let probeBlend = 1,
    blend = 1,
    row = 0,
    completed = -Infinity;
  return {
    sky,
    // Keep the two projections and blend fixed for the six cube faces.
    probe(active: boolean, start = false) {
      if (start) {
        probeShift.copy(shift);
        probeOld.copy(oldShift);
        probeBlend = blend;
      }
      sky.shift.value = active ? probeShift : shift;
      sky.oldShift.value = active ? probeOld : oldShift;
      sky.cloudBlend.value = active ? probeBlend : blend;
    },
    render(
      renderer: T.WebGLRenderer,
      camera: T.Camera,
      sun: T.Vector3,
      jump: boolean,
      pending: boolean,
      restored = false,
    ) {
      const { windDrift, windTime } = breeze.uniforms;
      const travel = cloudLight.cloudTravel.value.copy(windDrift.value).multiplyScalar(3.4);
      eye.copy(camera.position);
      eye.x -= travel.x;
      eye.z -= travel.y;
      const dirty = restored || !lastSun.equals(sun) || coverage.value !== breeze.coverage;
      const saved = renderer.getRenderTarget();
      if (dirty) {
        coverage.value = breeze.coverage;
        lastSun.copy(sun);
        for (let i = 0; i < skyRows; i++)
          for (let c = 0; c < 3; c++) {
            const [ray, mie] = scatter((i / (skyRows - 1)) ** 2, sun.y, c);
            columns[i * 4 + c] = T.DataUtils.toHalfFloat(ray);
            columns[(i + skyRows) * 4 + c] = T.DataUtils.toHalfFloat(mie);
          }
        air.needsUpdate = true;
        cloudLight.solarSlope.value.set(sun.x, sun.z).divideScalar(Math.max(0.06, sun.y));
        cloudLight.shadowStrength.value = 0.84 * T.MathUtils.smoothstep(sun.y, 0.06, 0.24);
        renderer.setRenderTarget(shadows);
        renderer.render(solarPass, camera);
      }
      const reset = dirty || jump;
      // Correct short movements continuously at cloud mid-height. Rebuild
      // actual parallax in strips and crossfade only complete hemispheres.
      if (
        reset ||
        (!pending && blend === 1 && (row > 0 || eye.distanceToSquared(current.eye) > 144))
      ) {
        const dest = reset ? current : spare;
        if (row === 0 || reset) dest.eye.copy(eye);
        origin.copy(dest.eye);
        const target = dest.target;
        const rows = reset ? target.height : 16;
        if (reset) row = 0;
        target.scissor.set(0, row, target.width, rows);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        renderer.render(skyPass, camera);
        row += rows;
        if (row === target.height) {
          row = 0;
          if (!reset) {
            const old = current;
            current = spare;
            spare = old;
          }
          completed = reset ? -Infinity : windTime.value;
        }
      }
      if (renderer.getRenderTarget() !== saved) renderer.setRenderTarget(saved);
      blend = T.MathUtils.smoothstep(windTime.value - completed, 0, 0.65);
      sky.cloudView.value = current.target.texture;
      if (!pending || reset)
        sky.priorView.value = blend === 1 ? current.target.texture : spare.target.texture;
      shift.subVectors(eye, current.eye);
      oldShift.subVectors(eye, blend === 1 ? current.eye : spare.eye);
      sky.cloudBlend.value = blend;
    },
  };
}
