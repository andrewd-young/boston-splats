layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
out vec3 world;
out vec3 normal;
flat out vec3 baseColor;
flat out float finish;
out vec2 course;
void main() {
  world = meshPosition(pos.xyz, surface.w);
  normal = normalize(surface.xyz);
  if (surface.w == treeFinish) normal = treeNormal(pos.xyz, normal, world - pos.xyz);
  baseColor = color.rgb;
  finish = surface.w >= 16.0 ? surface.w : mod(surface.w, 8.0);
  vec2 along = vec2(cos(pos.w), sin(pos.w));
  course = vec2(dot(world.xz, along), world.y);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
}
