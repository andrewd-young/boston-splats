import * as T from "three";

// Keep each origin fixed to its map, including while the next map is baking.
export function reflections() {
  const makeTarget = () =>
    new T.WebGLCubeRenderTarget(256, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  let spare = makeTarget(),
    target = makeTarget();
  const probe = new T.CubeCamera(0.25, 420, target);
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
      probe.position.y += 1.3;
      previousView.value = null;
      blend.value = 1;
      // Start walking updates after the contact bake. The first synchronous
      // capture has already oriented the six cameras for this renderer.
      if (moved && streetView.value && captureOrigin.value.distanceTo(probe.position) < 40) {
        probe.updateMatrixWorld();
        face = 0;
        return;
      }
      streetView.value = null;
      probe.update(renderer, scene);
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
      // Only the completed cube is bound for reading. Generate mipmaps
      // once, after all six faces have been rendered from the same eye.
      const saved = renderer.getRenderTarget();
      target.texture.mipmapsAutoUpdate = face === 5;
      try {
        renderer.setRenderTarget(target, face);
        renderer.render(scene, probe.children[face] as T.Camera);
      } finally {
        target.texture.mipmapsAutoUpdate = true;
        renderer.setRenderTarget(saved);
      }
      if (++face === 6) publish(time, true);
    },
  };
}
