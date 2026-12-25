import * as T from "three";

const size = 512,
  near = 0.25,
  distance = 420;

// Keep each origin fixed to its map, including while the next map is baking.
export function reflections(shader: { vertexShader: string; fragmentShader: string }) {
  const makeTarget = () =>
    new T.WebGLCubeRenderTarget(size, {
      type: T.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  let spare = makeTarget(),
    target = makeTarget();
  const probe = new T.CubeCamera(near, distance, target);
  // Draw every face through one buffer, then pack its distance beside the
  // colour. The cube needs no depth storage or second sampler of its own.
  const face2D = new T.WebGLRenderTarget(size, size, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(size, size),
  });
  const pack = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      ...shader,
      uniforms: {
        radiance: { value: face2D.texture },
        depthMap: { value: face2D.depthTexture },
        range: { value: new T.Vector2(near, distance) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  pack.frustumCulled = false;
  const streetView = { value: null as T.CubeTexture | null };
  const previousView = { value: null as T.CubeTexture | null };
  const captureOrigin = { value: new T.Vector3() };
  const previousOrigin = { value: new T.Vector3() };
  const blend = { value: 1 };
  let started = -Infinity,
    face = -1;

  function publish(time: number, fade: boolean) {
    previousOrigin.value.copy(captureOrigin.value);
    captureOrigin.value.copy(probe.position);
    previousView.value = fade ? streetView.value : null;
    streetView.value = probe.renderTarget.texture;
    const old = spare;
    spare = target;
    probe.renderTarget = target = old;
    started = fade ? time : -Infinity;
    blend.value = fade ? 0 : 1;
    face = -1;
  }

  // Generate mipmaps once, after all six faces share the same origin.
  function draw(renderer: T.WebGLRenderer, scene: T.Scene, index: number) {
    const saved = renderer.getRenderTarget(),
      camera = probe.children[index] as T.Camera;
    target.texture.mipmapsAutoUpdate = index === 5;
    try {
      renderer.setRenderTarget(face2D);
      renderer.render(scene, camera);
      renderer.setRenderTarget(target, index);
      renderer.render(pack, camera);
    } finally {
      target.texture.mipmapsAutoUpdate = true;
      renderer.setRenderTarget(saved);
    }
  }

  return {
    probe,
    uniforms: { streetView, previousView, previousOrigin, captureOrigin, reflectionBlend: blend },
    capture(
      renderer: T.WebGLRenderer,
      scene: T.Scene,
      eye: T.Vector3,
      time: number,
      moved: boolean,
    ) {
      probe.position.copy(eye);
      // Keep probeHeight in probe.glsl in step with this and the eye level.
      probe.position.y += 1.3;
      previousView.value = null;
      blend.value = 1;
      if (probe.coordinateSystem !== renderer.coordinateSystem) {
        probe.coordinateSystem = renderer.coordinateSystem;
        probe.updateCoordinateSystem();
      }
      probe.updateMatrixWorld();
      // Start walking updates after the contact bake.
      if (moved && streetView.value && captureOrigin.value.distanceTo(probe.position) < 40) {
        face = 0;
        return;
      }
      streetView.value = null;
      for (let i = 0; i < 6; i++) draw(renderer, scene, i);
      publish(time, false);
    },
    get pending() {
      return face >= 0;
    },
    update(renderer: T.WebGLRenderer, scene: T.Scene, time: number) {
      if (face < 0) {
        blend.value = T.MathUtils.smoothstep(time - started, 0, 0.65);
        return;
      }
      // Only the completed cube is bound for reading.
      draw(renderer, scene, face);
      if (++face === 6) publish(time, true);
    },
  };
}
