in vec3 world;
out vec4 frag;
float grain(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// A continuous, world-anchored grain avoids magnifying the map grid up close.
float noiseAt(vec2 p) {
  vec2 cell = floor(p);
  vec2 w = smoothstep(vec2(0), vec2(1), fract(p));
  return mix(
    mix(grain(cell), grain(cell + vec2(1, 0)), w.x),
    mix(grain(cell + vec2(0, 1)), grain(cell + 1.0), w.x),
    w.y
  );
}
vec3 turf(vec2 p, float nearDetail) {
  float patchiness = noiseAt(p * 1.4);
  float blades = noiseAt(vec2(p.x + p.y * 0.42, p.y) * vec2(88, 23));
  return mix(vec3(0.27, 0.3, 0.115), vec3(0.51, 0.46, 0.205), patchiness) *
  (1.0 + nearDetail * (blades - 0.5) * 0.68);
}
void main() {
  vec2 p = world.xz;
  float t = distance(cam, world);
  float fill = smoothstep(1859.0, 1876.0, year - p.x * 0.05 + sin(p.y * 0.23) * 2.0);
  vec3 normal = normalize(cross(dFdx(world), dFdy(world)));
  vec3 view = normalize(world - cam);
  // Short ripples perturb reflections without adding vertices to the mesh.
  vec2 ripple = vec2(sin(p.x * 4.3 + p.y + clock), cos(p.y * 7.2 - 1.3 * clock));
  vec3 waterNormal = normalize(vec3(ripple.x * 0.026, 1.0, ripple.y * 0.039));
  float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(-view, waterNormal), 0.0, 1.0), 5.0);
  vec3 reflected = skyRadiance(reflect(view, waterNormal));
  vec3 water = mix(vec3(0.12, 0.3, 0.34), reflected, fresnel * 0.84);
  water = mix(water, vec3(0.49, 0.35, 0.18), smoothstep(0.04, 0.12, world.y));
  vec2 tile = p * vec2(1.35, 2.7);
  tile.x += mod(floor(tile.y), 2.0) * 0.5;
  vec2 edge = abs(fract(tile) - 0.5);
  float joint = smoothstep(0.44, 0.5, max(edge.x, edge.y)) * (1.0 - smoothstep(5.0, 18.0, t));
  vec3 stone = vec3(0.62, 0.51, 0.422) * (0.79 + 0.2 * grain(floor(tile)) - 0.17 * joint);
  vec4 edges = distancesAt(p);
  float footprint = length(fwidth(p));
  float detail = 1.0 - smoothstep(0.005, 0.065, footprint);
  vec4 ground = surfaceAt(p, edges, clamp(footprint, 0.01, 0.25));
  stone = mix(stone, turf(p, detail), ground.y);
  stone = mix(
    stone,
    mix(vec3(0.36, 0.235, 0.16), vec3(0.56, 0.4, 0.28), fract(p.y * 5.0)),
    ground.z
  );
  vec2 blocks = vec2(dot(p, vec2(0.88, 0.48)), dot(p, vec2(-0.48, 0.88))) * vec2(3.8, 6.0);
  blocks.x += 0.5 * mod(floor(blocks.y), 2.0);
  float cobble =
    0.72 +
    0.28 * grain(floor(blocks)) -
    0.16 * step(0.46, max(abs(fract(blocks.x) - 0.5), abs(fract(blocks.y) - 0.5)));
  vec3 road = mix(
    vec3(0.46, 0.39, 0.34) * mix(cobble, 0.84, smoothstep(5.0, 20.0, t)),
    vec3(0.235, 0.215, 0.205),
    occurred(1969.0)
  );
  stone = mix(stone, road, ground.x);
  stone = mix(stone, mix(vec3(0.16, 0.38, 0.4), reflected, fresnel * 0.74), ground.w);
  float edgeWidth = clamp(footprint, 0.006, 0.15);
  float curb = curbCoverage(edges, 0.145, edgeWidth);
  float fleck = noiseAt(p * 110.0);
  vec3 granite =
    vec3(0.65, 0.59, 0.51) * (0.92 + 0.15 * noiseAt(p * 3.0) + detail * 0.35 * (fleck - 0.5));
  stone = mix(stone, granite, curb);
  vec4 grid = texture(field, p / 256.0 + 0.5);
  float shade = mix(grid.b, grid.a, occurred(1969.0));
  float dust = (fleck - 0.5) * detail + (grain(gl_FragCoord.xy) - 0.5) * 0.47;
  float diffuse = max(0.0, dot(normal, sunDirection));
  float visibilityToSun = directLight(world, 0.22);
  float exposure = 0.14 + visibilityToSun * clamp(0.56 + diffuse, 0.0, 0.86);
  vec3 col = mix(water, daylight(stone, exposure) * shade, fill) + dust * 0.07;
  col = aerialPerspective(col, world - cam);
  // Fade only at the outside boundary of the finite terrain patch.
  float edgeDistance = max(abs(p.x), abs(p.y - 20.0));
  col = mix(col, horizon, smoothstep(125.0, 195.0, edgeDistance));
  frag = vec4(col, 1);
}
