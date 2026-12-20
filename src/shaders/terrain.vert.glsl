float groundHeight(vec2 p) {
  vec4 edges = distancesAt(p);
  vec4 ground = surfaceAt(edges, 0.29);
  float lip = 0.058 * curbCoverage(edges, 0.185, 0.185);
  float h = grade(p.y) + lip + dot(ground, vec4(-0.09, 0.12, 0.21, 0.06));
  // Ease the river bank over a metre. Grass and the curb must not
  // independently lift the same samples as they descend to water.
  if (district && p.x < -480.0 && edges.z > -0.76) {
    if (edges.z >= 0.58) return -0.42;
    float bank = smoothstep(-0.76, -0.48, edges.z);
    float slope = smoothstep(-0.49, 0.58, edges.z);
    return mix(h, mix(grade(p.y) + 0.12, -0.42, slope), bank);
  }
  h = mix(h, poolLevel, ground.w);
  h += 0.064 * (1.0 - smoothstep(0.13, 0.54, abs(edges.z)));
  return h;
}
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
