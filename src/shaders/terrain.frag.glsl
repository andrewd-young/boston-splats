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
  float patches = noiseAt(p * 1.4);
  return foliageTint(p) *
  mix(vec3(0.15, 0.31, 0.105), vec3(0.38, 0.57, 0.19), patches) *
  (1.0 - 0.16 * nearDetail);
}
// Evaluate small elliptical splats in the tangent plane of the ground.
// Jitter stays inside each cell. Tapering at its borders avoids seams.
// Filter samples smaller than the pixel footprint to avoid sparkling.
float surfaceSplat(vec2 uv, float pixelSize) {
  vec2 cell = floor(uv);
  vec2 local = fract(uv) - 0.5;
  float seed = grain(cell);
  vec2 offset = vec2(seed, grain(cell + 17.8)) - 0.5;
  vec2 delta = local - 0.47 * offset;
  const float variance = 0.046;
  float spread = variance + pixelSize * pixelSize * 0.25;
  float weight = gaussian(delta * inversesqrt(3.6 * spread), vec2(0.0));
  float mask = 1.0 - smoothstep(0.32, 0.5, max(abs(local.x), abs(local.y)));
  return (grain(cell + 5.6) - 0.5) * weight * mask * (variance / spread);
}

float groundStipple(vec2 p, float footprint) {
  vec2 rotated =
    mat2(
       0.8, -0.6,
       0.6,  0.8
    ) *
    p;
  float patches = surfaceSplat(rotated * vec2(2.8, 3.25), footprint * 2.95);
  float flecks = surfaceSplat(p * vec2(10.0, 14.0) + 7.8, footprint * 12.0);
  return 0.88 * patches + flecks;
}
float band(float d, float halfWidth, float aa) {
  return 1.0 - smoothstep(halfWidth - aa, halfWidth + aa, abs(d));
}
// Approximate road paint around Boylston and Dartmouth in local metres.
float crossing(vec2 p, float aa) {
  float stripe = band(mod(p.x + 0.5, 1.0) - 0.5, 0.245, aa);
  return band(p.x, 7.85, aa) * band(abs(p.y) - 10.5, 1.78, aa) * stripe;
}
vec3 asphalt(vec2 p, float pixel) {
  vec2 q = p + vec2(66.0, 45.0);
  float aa = clamp(pixel * 0.8, 0.004, 0.42);
  float through = smoothstep(8.0, 8.25, abs(q.y));
  float dashed = band(mod(q.y, 8.0) - 4.0, 1.55, aa) * band(abs(q.x - 0.96) - 1.81, 0.072, aa);
  float bike = band(q.x + 6.56, 1.05, aa);
  float bikeDivider = band(abs(q.x + 5.06) - 0.29, 0.086, aa);
  float white = max(crossing(q, aa), crossing(q.yx, aa));
  white = max(white, through * max(bikeDivider, dashed) * band(q.x, 7.95, aa));
  float wear = noiseAt(p * 2.3);
  float grit = (noiseAt(p * 64.0) - 0.5) * (1.0 - smoothstep(0.004, 0.024, pixel));
  vec3 base =
    vec3(0.255, 0.255, 0.267) * (0.85 + 0.18 * wear + 0.12 * noiseAt(p * 0.45) + 0.38 * grit);
  base = mix(base, vec3(0.15, 0.51, 0.36), bike * band(q.y, 18.0, aa) * 0.86);
  return mix(base, vec3(0.93, 0.91, 0.81), white * (0.72 + 0.22 * wear));
}
vec3 sidewalk(vec2 p, float pixel) {
  vec2 brick = p * vec2(9.0, 4.5);
  brick.y += 0.5 * mod(floor(brick.x), 2.0);
  vec2 seams = abs(fract(brick) - 0.5);
  vec2 joint = (0.5 - seams) / vec2(9.0, 4.5);
  float gap = min(joint.x, joint.y);
  float aa = clamp(pixel * 0.45, 0.0008, 0.015);
  float mortar = 1.0 - smoothstep(0.003 - aa, 0.003 + aa, gap);
  vec3 clay = mix(vec3(0.46, 0.235, 0.17), vec3(0.72, 0.45, 0.34), grain(floor(brick)));
  clay *= 0.9 + 0.1 * smoothstep(0.0, 0.009, gap) + 0.09 * (noiseAt(p * 25.0) - 0.5);
  return mix(
    mix(clay, vec3(0.31, 0.22, 0.17), 0.73 * mortar),
    vec3(0.56, 0.33, 0.25),
    smoothstep(0.012, 0.08, pixel)
  );
}
// Broad wind patches keep the skyline legible. Smaller disturbances
// break up the reflection near the spray without striping the whole basin.
vec3 basinWater(vec3 world, vec2 p, float edge, float pixel, float sun, vec3 view) {
  float fine = 1.0 - smoothstep(0.025, 0.16, pixel);
  vec2 parcel = windParcel(p, clock);
  vec2 flow = windAt(parcel, 0.0) / length(windVelocity);
  float strength = length(flow);
  vec2 chop = eddy(parcel / 28.0);
  bool river = district && p.x < -480.0;
  vec2 slope = strength * (0.035 * fine * chop + 0.014 * flow);
  if (river) {
    float exposure = mix(0.42, 1.0, smoothstep(624.0, 710.0, -p.x));
    slope += exposure * strength * (0.066 * eddy(parcel / vec2(10.0, 34.0)) + 0.038 * chop * fine);
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 ray = reflect(view, normal);
    vec3 reflection = environment(world, ray, 3, 1.8 + strength);
    float shine = fresnel(dot(-view, normal), 0.09);
    vec3 body = daylight(vec3(0.065, 0.17, 0.19), 0.4 + 0.4 * sun);
    float sparkle = pow(max(0.0, dot(ray, sunDirection)), 280.0);
    return mix(body, reflection, 0.29 + 0.65 * shine) * (0.7 + 0.3 * smoothstep(0.0, 1.4, edge)) +
    sunlight * sun * sparkle;
  }
  float foam = 0.0;
  float activeJets = smoothstep(0.56, 0.98, assembly);
  for (int i = 0; i < 3; i++) {
    // A representative droplet sets the centre of each jet's impact patch.
    vec2 offset = p - jets[i] - sprayDrift(jets[i], flightTime(jetSpeed(i, 0.5)));
    float r = length(offset);
    float wave = r * 13.0 - clock * 7.5 + dot(chop, offset) * 0.82;
    float packet = 0.5 + 0.5 * cos(r * 3.2 - clock * 2.7);
    slope +=
      activeJets *
      offset /
      max(0.04, r) *
      (0.031 + 0.05 * packet) *
      sin(wave) *
      exp(-0.74 * r) *
      fine;
    foam += activeJets * exp(-1.7 * r * r) * (0.62 + 0.28 * sin(wave));
  }
  float depth = smoothstep(0.0, 1.4, edge);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 ray = reflect(view, n);
  vec3 reflection = environment(world, ray, 0, 1.65 + 0.72 * strength + 1.35 * (1.0 - fine));
  float shine = fresnel(dot(-view, n), 0.046);
  // Refract the same mineral grain and stipple as the surrounding paving.
  vec2 bed = p + 0.16 * view.xz / max(0.35, -view.y) + slope * 0.74;
  vec3 granite = mix(vec3(0.39, 0.37, 0.32), vec3(0.155, 0.218, 0.21), depth);
  granite *= 0.72 + 0.22 * sun + 0.16 * noiseAt(bed * 2.4) + 0.2 * groundStipple(bed, pixel);
  // Keep the stone bed visible through a broken reflection.
  float broken =
    0.76 + 0.24 * noiseAt(p * 5.0 + flow) + 0.27 * groundStipple(p + chop * 0.08, pixel);
  vec3 water = mix(
    daylight(granite, 0.28 + 0.52 * sun),
    reflection,
    (0.105 + 0.55 * shine) * broken
  );
  water *= 0.61 + 0.39 * smoothstep(0.14, 0.44, edge);
  float dots = surfaceSplat(p * vec2(7.0, 11.0) + chop * 0.65, pixel * 9.0) * strength;
  float glint = pow(max(0.0, dot(ray, sunDirection)), 440.0) * sun;
  water += sunlight * glint * 0.82 + daylight(vec3(0.17, 0.19, 0.2), sun) * max(0.0, dots);
  float froth = foam * (0.55 + 0.68 * noiseAt(p * 23.0 + clock) + dots);
  return mix(water, daylight(vec3(0.91, 0.97, 1.0), 0.28 + 0.37 * sun), clamp(froth, 0.0, 1.0));
}

in vec3 world;
in vec3 groundNormal;
out vec4 frag;
void main() {
  vec2 p = world.xz;
  vec3 normal = normalize(groundNormal);
  vec3 view = normalize(world - cam);
  float footprint = max(0.001, max(length(dFdx(p)), length(dFdy(p))));
  vec2 tile = p * vec2(1.35, 2.7);
  tile.x += mod(floor(tile.y), 2.0) * 0.5;
  vec2 edge = abs(fract(tile) - 0.5);
  // Integrate the narrow mortar line over the projected paving sample.
  float blur = min(0.24, footprint * 1.35);
  float joint = smoothstep(0.44 - blur, 0.5, max(edge.x, edge.y)) * 0.06 / (0.06 + blur);
  joint = mix(joint, 0.06, smoothstep(0.09, 0.27, footprint));
  vec3 stone =
    vec3(0.72, 0.64, 0.525) *
    (0.89 +
      0.2 * (grain(floor(tile)) - 0.5) * (1.0 - 0.8 * smoothstep(0.045, 0.43, footprint)) -
      0.17 * joint);
  vec4 edges = distancesAt(p);

  float detail = 1.0 - smoothstep(0.005, 0.065, footprint);
  vec4 ground = surfaceAt(edges, clamp(footprint, 0.01, 0.25));
  vec3 lawn = turf(p, detail);
  stone = mix(stone, lawn, ground.y);
  stone = mix(
    stone,
    mix(vec3(0.36, 0.235, 0.16), vec3(0.56, 0.4, 0.28), fract(p.y * 5.0)),
    ground.z
  );
  float localBrick = float(p.x < -74.0 || p.y < -53.0);
  float brick = district
    ? mix(float(p.x > -550.0 && p.x < -80.0) * (1.0 - ground.y), localBrick, squareWeight(p))
    : localBrick;
  if (brick > 0.0 && ground.x < 1.0) stone = mix(stone, sidewalk(p, footprint), brick);
  if (ground.x > 0.0) stone = mix(stone, asphalt(p, footprint), ground.x);
  // Filter across the curb, even when the pixel extends far along it.
  float nearest = min(abs(edges.x), min(abs(edges.y), abs(edges.z)));
  float edgeWidth = clamp(0.65 * fwidth(nearest), 0.006, 0.15);
  float curb = curbCoverage(edges, 0.145, edgeWidth);
  float fleck = noiseAt(p * 110.0);
  vec3 granite =
    vec3(0.65, 0.59, 0.51) * (0.92 + 0.15 * noiseAt(p * 3.0) + detail * 0.35 * (fleck - 0.5));
  float rim = 1.0 - smoothstep(0.2, 0.34, abs(edges.z));
  granite *= 1.0 - rim * (0.18 + 0.34 * smoothstep(-0.04, 0.1, edges.z));
  stone = mix(stone, granite, max(curb, rim));
  if (district && p.x < -480.0 && abs(edges.z) < 0.77) {
    float soil = smoothstep(-0.6, -0.24, edges.z + 0.19 * (noiseAt(p * 2.5) - 0.5));
    vec3 bank = mix(lawn, vec3(0.32, 0.275, 0.19) * (0.78 + 0.42 * noiseAt(p * 5.0)), soil);
    stone = mix(stone, bank, smoothstep(-0.76, -0.5, edges.z));
  }
  float marks = footprint < 0.32 ? groundStipple(p, footprint) : 0.0;
  stone *= 1.0 + marks * (0.34 + 0.42 * ground.y) * (1.0 - ground.w);
  vec2 lamp = fieldAt(lampField, squareLamps, p).rg;
  float contact = lamp.g;
  float shade = ambientAt(p) * (1.0 - 0.58 * contact * smoothstep(0.72, 1.0, assembly));
  float dust = (fleck - 0.5) * detail;
  float diffuse = max(0.0, dot(normal, sunDirection));
  float visibilityToSun = directLight(
    world,
    mix(0.19, 0.085, smoothstep(0.18, 0.65, sunDirection.y))
  );
  float exposure = surfaceExposure(normal, diffuse, visibilityToSun);
  vec3 col =
    (daylight(stone, exposure) + stone * lamplight(lamp.r) * smoothstep(0.72, 1.0, assembly)) *
      shade +
    dust * 0.07;
  float wet = ground.w * (1.0 - max(curb, rim));
  if (district && p.x < -480.0) wet = smoothstep(0.38, 0.58, edges.z);
  if (wet > 0.001)
    col = mix(col, basinWater(world, p, edges.z, footprint, visibilityToSun, view), wet);
  col = aerialPerspective(col, world - cam);
  // Fade only at the outside boundary of the finite terrain patch.
  float edgeDistance = district ? distance(p, cam.xz) * 0.55 : max(abs(p.x), abs(p.y - 20.0));
  col = mix(col, horizon, smoothstep(125.0, 195.0, edgeDistance));
  if (assembly < 1.0) {
    float dissolve = clamp(assembly + 0.36 * marks + 0.14 * (noiseAt(p * 1.8) - 0.5), 0.0, 1.0);
    float weight = smoothstep(0.28, 0.92, dissolve);
    float sparks = max(marks, 0.0) * sin(3.14159 * assembly) * smoothstep(0.1, 0.45, assembly);
    col = mix(night, col, weight * sceneLight()) + sparks * vec3(0.59, 0.78, 0.92);
  }
  frag = vec4(col, 1.0);

}
