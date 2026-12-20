layout(location = 0) in vec4 pos;
layout(location = 2) in vec4 surface;
uniform float shadowResolution;
uniform bool solidCaster;
uniform bool replaceCasters;
void main() {
  if (solidCaster) {
    vec3 p = meshPosition(pos.xyz, surface.w);
    gl_Position = vec4(
      (closeRegion.z > 0.0 ? closeSpace(p) : lightSpace(p, district)) * 2.0 - 1.0,
      1.0
    );
    return;
  }
  // Do not cast fine ground detail back onto the ground.
  if (
    pos.y - grade(pos.z) < 0.045 ||
    !district && pos.z > 220.0 ||
    (replaceCasters || closeRegion.z > 0.0) && (surface.w >= meshReplayBit || surface.w == 6.0)
  ) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  gl_Position = vec4(
    (closeRegion.z > 0.0 ? closeSpace(pos.xyz) : lightSpace(pos.xyz, district)) * 2.0 - 1.0,
    1.0
  );
  float diameter = surface.w == 2.0 ? 1.35 : 1.72;
  gl_PointSize = max(
    1.0,
    pos.w * shadowResolution * diameter / (closeRegion.z > 0.0 ? closeRegion.z : shadowSpan)
  );
}
