layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec2 life;
layout(location = 3) in vec4 surface;
uniform float shadowResolution;
void main() {
  float birth = round(occurred(life.x * 0.25) * 4.0);
  float death = round(occurred(life.y * 0.25) * 4.0);
  // Do not cast fine ground detail back onto the ground.
  if (birth - death <= color.w * 3.99 || pos.y - grade(pos.z) < 0.3 || pos.z > 220.0) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  gl_Position = vec4(lightSpace(pos.xyz) * 2.0 - 1.0, 1.0);
  float diameter = surface.w == 2.0 ? 1.35 : 1.72;
  gl_PointSize = max(1.0, pos.w * shadowResolution * diameter / shadowSpan);
}
