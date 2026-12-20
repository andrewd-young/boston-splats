layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
uniform float shadowResolution;
uniform bool solidCaster;
uniform bool replaceCasters;
void main() {
  if (solidCaster) {
    vec3 p =
      surface.w == treeFinish && closeRegion.z == 0.0
        ? pos.xyz
        : meshPosition(pos.xyz, surface.w);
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
    replaceCasters && useMeshReplay(surface.w)
  ) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  vec3 p = pos.xyz;
  bool leaf = materialKind(surface.w) == 2.0;
  if (closeRegion.z > 0.0) {
    if (leaf) p = leafPosition(p, color.w);
    else if (movingWood(surface.w)) p = treePosition(p);
  }
  gl_Position = vec4(
    (closeRegion.z > 0.0 ? closeSpace(p) : lightSpace(p, district)) * 2.0 - 1.0,
    1.0
  );
  float diameter = leaf ? 1.35 : 1.72;
  gl_PointSize = max(
    1.0,
    pos.w * shadowResolution * diameter / (closeRegion.z > 0.0 ? closeRegion.z : shadowSpan)
  );
}
