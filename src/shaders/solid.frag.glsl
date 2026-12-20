in vec3 world;
in vec2 course;
in vec3 normal;
flat in vec3 baseColor;
flat in float finish;
uniform float meshCoverage;
out vec4 frag;

// Area of a joint stripe covered by the pixel along one course axis.
float jointAt(float p, float footprint, float width) {
  float edge = min(fract(p), 1.0 - fract(p));
  return (clamp(edge + footprint * 0.5 + width, 0.0, footprint) -
    clamp(edge + footprint * 0.5 - width, 0.0, footprint)) /
  footprint;
}
vec3 masonry(vec2 uv, bool stone) {
  vec2 unit = stone ? vec2(0.62, 0.285) : vec2(0.207, 0.066);
  vec2 p = uv / unit;
  vec2 pixel = max(fwidth(p), vec2(0.0001));
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 joint = vec2(
    jointAt(p.x, pixel.x, stone ? 0.009 : 0.022),
    jointAt(p.y, pixel.y, stone ? 0.014 : 0.066)
  );
  float fine = 1.0 - smoothstep(0.23, 0.85, max(pixel.x, pixel.y));
  float mortar = max(joint.x, joint.y) * fine;
  float kiln = (grain(floor(p)) - 0.5) * (stone ? 0.18 : 0.37) * fine;
  float mottling = (noiseAt(uv * 3.2) - 0.5) * 0.15;
  float grit =
    (noiseAt(uv * 53.0) - 0.5) *
    (1.0 - smoothstep(0.004, 0.024, max(pixel.x * unit.x, pixel.y * unit.y)));
  vec3 clay = baseColor * (0.96 + kiln + mottling + 0.23 * grit);
  vec3 fill = mix(baseColor, stone ? vec3(0.36, 0.3, 0.24) : vec3(0.48, 0.4, 0.31), 0.55);
  return mix(clay, fill, mortar);
}
void main() {
  vec3 n = normalize(normal);
  vec3 view = normalize(cam - world);
  vec3 albedo = baseColor;
  if (finish == 1.0 || finish == 2.0) {
    albedo = masonry(abs(n.y) < 0.5 ? course : world.xz, finish == 2.0);
  } else if (finish == treeFinish) {
    vec2 bark = world.xz * 9.0 + world.yy * vec2(0.9, 1.8);
    float grainDetail = 1.0 - smoothstep(0.2, 1.1, length(fwidth(bark)));
    albedo *= 0.98 + (noiseAt(bark) - 0.5) * 0.29 * grainDetail;
  } else if (finish == 4.0) {
    albedo *= 0.92 + 0.15 * noiseAt(world.xz * 3.1 + world.yy * vec2(4.3, 1.7));
  }
  float h = max(0.0, world.y - grade(world.z));
  float ambient = mix(ambientAt(world.xz), 1.0, smoothstep(0.0, 3.0, h));
  float direct = directLight(world + 0.018 * n, 0.095);
  float exposure = surfaceExposure(n, max(0.0, dot(n, sunDirection)), direct);
  vec3 lit = daylight(albedo, exposure, n) * ambient;
  if (finish >= 16.0 && finish != treeFinish) {
    bool glass = finish == 17.0;
    vec3 scene = facadeEnvironment(world, reflect(-view, n), glass ? 0.69 : 2.1);
    float edge = fresnel(abs(dot(n, view)), 0.05);
    float reflection = glass ? 0.41 + 0.56 * edge : 0.095 + 0.32 * edge;
    lit = mix(lit, scene * vec3(0.79, 0.9, 0.99), reflection);
  } else if (finish == 5.0 || finish == 6.0) {
    // Rough paint reveals the cast mouldings in raking light. A wider
    // lobe on the socket keeps the patina and grit from looking polished.
    vec3 halfRay = normalize(view + sunDirection);
    float highlight = pow(max(0.0, dot(n, halfRay)), finish == 6.0 ? 22.0 : 49.0);
    float paint = 0.87 + 0.23 * noiseAt(world.xz * 17.0 + world.yy * vec2(11.0, 19.0));
    float edge = fresnel(abs(dot(n, view)), 0.04);
    lit = lit * paint + sunlight * direct * highlight * 0.2 + skyTop * 0.19 * edge;
  } else if (finish == 7.0) {
    lit = daylight(albedo, 0.38 + 0.51 * exposure, n);
    lit += albedo * dusk() * vec3(0.88, 0.6, 0.31);
  } else if (finish == 3.0) {
    vec3 reflected = reflect(-view, n);
    vec3 scene = facadeEnvironment(world, reflected, 1.15);
    float reflection = 0.26 + 0.66 * fresnel(abs(dot(n, view)), 0.045);
    lit = mix(lit * 0.69, scene * vec3(0.77, 0.87, 0.94), reflection);
    float room = smoothstep(0.61, 0.73, baseColor.r);
    lit += dusk() * room * vec3(0.51, 0.31, 0.13) * (1.0 - reflection);
  }
  if (h < 4.0) {
    float incident = fieldAt(lampField, squareLamps, world.xz).r;
    lit += lamplight(incident * (1.0 - smoothstep(0.0, 4.0, h))) * albedo;
  }
  if (meshCoverage < 1.0 && coverageRank(gl_FragCoord.xy) >= meshCoverage) discard;
  frag = vec4(aerialPerspective(lit, world - cam), 1.0);
}
