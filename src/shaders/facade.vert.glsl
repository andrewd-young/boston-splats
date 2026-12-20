layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
out vec3 world;
flat out vec3 normal;
flat out vec3 baseColor;
flat out float finish;
out vec2 course;
void main() {
  world = pos.xyz;
  normal = normalize(surface.xyz);
  baseColor = color.rgb;
  finish = surface.w;
  vec2 along = vec2(cos(pos.w), sin(pos.w));
  course = vec2(dot(pos.xz, along), pos.y);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
}
