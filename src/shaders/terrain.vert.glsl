out vec3 world;
void main() {
  // Connected triangle strips across the plaza. Reverse every other row.
  int row = gl_VertexID / 802;
  int col = gl_VertexID % 802 / 2;
  float x = float(row % 2 == 0 ? col : 400 - col) * 0.4 - 80.0;
  float z = float(row + gl_VertexID % 2) * 0.4 - 60.0;
  // Spread the outermost strips beyond the facades. Keep the central
  // square at full resolution without introducing a second draw call.
  vec2 offset = vec2(x, z - 20.0);
  vec2 outer = max(abs(offset) - 66.0, 0.0);
  vec2 extra = sign(offset) * outer * outer * 0.6;
  x += extra.x;
  z += extra.y;
  vec4 edges = distancesAt(vec2(x, z));
  vec4 ground = surfaceAt(vec2(x, z), edges, 0.29);
  float lip = 0.058 * curbCoverage(edges, 0.185, 0.185);
  float fill = smoothstep(1859.0, 1876.0, year - x * 0.05 + sin(z * 0.23) * 2.0);
  float relief = 0.17 * sin(0.35 * x + 0.18 * z) + 0.14 * cos(z * 0.29);
  float water = 0.025 * sin(z * 3.0 + clock) + 0.019 * cos(x * 2.0 - clock);
  float h = mix(
    max(water, relief - 0.12),
    grade(z) + lip + dot(ground, vec4(-0.09, 0.12, 0.21, 0.06)),
    fill
  );
  world = vec3(x, h, z);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
}
