layout(location = 3) in float incidentLight;
layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
uniform int layer;
uniform float captureSize;
out vec3 tint;
void main() {
  vec3 delta = pos.xyz - origins[layer];
  float d = max(length(delta), 0.01);
  vec3 ray = delta / d;
  if (d < 1.5 || ray.y < -0.25) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    return;
  }
  gl_Position = vec4(probeXY(ray), d / 150.0 - 1.0, 1.0);
  gl_PointSize = clamp(1.05 * pos.w * captureSize / (d * (1.0 + ray.y)), 1.4, 80.0);
  vec3 n = surface.w > 0.0 ? normalize(surface.xyz) : vec3(0.0, 1.0, 0.0);
  float sun = directLight(pos.xyz, 0.09 + pos.w * 0.84);
  vec3 colorAtPoint = daylight(
    color.rgb,
    surfaceExposure(n, max(0.0, dot(n, sunDirection)), sun),
    n
  );
  tint = aerialPerspectiveFrom(
    colorAtPoint +
      emission(pos.xyz, materialKind(surface.w)) +
      color.rgb * lamplight(incidentLight),
    delta,
    origins[layer].y
  );
}
