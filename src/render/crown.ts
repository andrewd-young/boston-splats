import * as T from "three";
import { shadowSize } from "./sun.ts";
import { cloudLight } from "./clouds.ts";
import shadow from "../shaders/cloudShadow.glsl?raw";
import transmission from "../shaders/transmission.glsl?raw";
import crown from "../shaders/crown.glsl?raw";

export const crownLayer = 2;

// Match Three's directional depth camera exactly. Only the moving twig fans
// write this target. Filtering their coverage avoids binary cutout shimmer.
export function crownMap(sun: T.DirectionalLight) {
  const camera = sun.shadow.camera.clone();
  camera.layers.set(crownLayer);
  const target = new T.WebGLRenderTarget(shadowSize / 2, shadowSize / 2, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  return {
    texture: target.texture,
    render(renderer: T.WebGLRenderer, scene: T.Scene) {
      if (!sun.shadow.autoUpdate) return;
      camera.position.copy(sun.position);
      camera.lookAt(sun.target.position);
      const previous = renderer.getRenderTarget(),
        alpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.setClearAlpha(alpha);
      }
    },
  };
}

// Only modulate the sun after Three has applied solid blockers.
export function sunVisibility(
  shader: T.WebGLProgramParametersWithUniforms,
  texture: T.Texture | null,
  lights: string,
) {
  Object.assign(shader.uniforms, cloudLight);
  if (texture) shader.uniforms.crownDepth = { value: texture };
  const end = "vDirectionalShadowCoord[ i ] ) : 1.0;";
  shader.fragmentShader =
    shadow +
    (texture ? crown : "") +
    "\n" +
    shader.fragmentShader.replace(
      "#include <lights_fragment_begin>",
      lights.replace(
        end,
        end +
          `
    vec3 receiver=cameraPosition-vViewPosition*mat3(viewMatrix);
    directLight.color*=cloudSun(receiver);
    ` +
          (texture
            ? "directLight.color*=throughCrown(vDirectionalShadowCoord[ i ].xy,receiver.y);"
            : ""),
      ),
    );
}

// Leaves of trees and ground plants glow alike when the sun is behind them.
export function transmitSun(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <lights_fragment_end>",
    "#include <lights_fragment_end>\n" + transmission,
  );
}
