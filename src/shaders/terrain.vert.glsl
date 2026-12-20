uniform int cells;
out vec3 world;
out vec3 groundNormal;
void main() {
  int side = cells + 1;
  vec2 cell = vec2(gl_VertexID % side, gl_VertexID / side) - float(cells) * 0.5;
  float spacing = 0.125 * exp2(float(gl_InstanceID));
  vec2 p = 4.0 * floor(cam.xz / 4.0 + 0.5) + cell * spacing;
  world = vec3(p.x, groundHeight(p), p.y);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
  vec2 dx = vec2(0.05, 0.0);
  groundNormal = normalize(
    vec3(
      groundHeight(p - dx) - groundHeight(p + dx),
      0.1,
      groundHeight(p - dx.yx) - groundHeight(p + dx.yx)
    )
  );
}
