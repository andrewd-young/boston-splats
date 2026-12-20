out vec3 world;
void main() {
  // Connected triangle strips across the plaza. Reverse every other row.
  int row = gl_VertexID / 802;
  int col = gl_VertexID % 802 / 2;
  float x = float(row % 2 == 0 ? col : 400 - col) * 0.5 - 116.0;
  float z = float(row + gl_VertexID % 2) * 0.5 - 84.0;
  // Spread the outermost strips beyond the facades. Keep the central
  // square at full resolution without introducing a second draw call.
  vec2 offset = vec2(x + 16.0, z - 16.0);
  vec2 outer = max(abs(offset) - 84.0, 0.0);
  vec2 extra = sign(offset) * outer * outer * 0.6;
  x += extra.x;
  z += extra.y;
  vec4 edges = distancesAt(vec2(x, z));
  vec4 ground = surfaceAt(edges, 0.29);
  float lip = 0.058 * curbCoverage(edges, 0.185, 0.185);
  float h = grade(z) + lip + dot(ground, vec4(-0.09, 0.12, 0.21, 0.06));
  h = mix(h, poolLevel, ground.w);
  h += 0.064 * (1.0 - smoothstep(0.13, 0.54, abs(edges.z)));
  world = vec3(x, h, z);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
}
