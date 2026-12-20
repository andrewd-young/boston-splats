layout(location = 3) in float incidentLight;
layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
flat out vec2 compression;
flat out float cutoff;
flat out float relief;
flat out float rootShade;
flat out float meshReplay;
uniform float meshCoverage;
out vec3 rgb;
out float opacity;
uniform float facadeRange;
void main() {
  float kind = materialKind(surface.w);
  meshReplay = float(useMeshReplay(surface.w));
  relief = float(mod(surface.w, meshReplayBit) >= facadeBit);
  if (meshReplay > 0.0 && meshCoverage >= 1.0) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  float detail = 0.0;
  if (relief > 0.0 && meshReplay == 0.0) {
    detail =
      (1.0 - smoothstep(10.0, facadeRange, distance(pos.xyz, cam))) *
      smoothstep(0.88, 1.0, assembly);
  }

  float k = color.w;

  // Stagger individual points only while the asset is actually changing.
  float delay = 0.19 + clamp(pos.x * 0.0018 + pos.y * 0.002, -0.12, 0.12) + (k - 0.5) * 0.12;
  float phase = 1.0 - smoothstep(delay, delay + 0.62, assembly);
  if (phase >= 1.0 || gl_InstanceID > 0 && detail <= 0.0) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  float densityCoverage = 1.0;
  float diameterScale = 1.0;
  if (surface.w == plantDetailBit + 2.0) {
    float thinning =
      0.28 * smoothstep(27.0, 58.0, distance(pos.xyz, cam)) * smoothstep(0.88, 1.0, assembly);
    float rank = fract(k * 105.739);
    densityCoverage = smoothstep(thinning, min(1.0, thinning + 0.1), rank + 0.1);
    if (densityCoverage <= 0.0) {
      gl_Position = vec4(2, 2, 2, 1);
      gl_PointSize = 1.0;
      return;
    }
    diameterScale = inversesqrt(1.0 - max(0.0, thinning - 0.05));
  }
  vec3 p = pos.xyz;
  if (detail > 0.0) {
    vec3 along = surface.y == 0.0 ? normalize(vec3(surface.z, 0, -surface.x)) : vec3(1, 0, 0);
    vec3 up = cross(normalize(surface.xyz), along);
    // Instance zero stays at the parent. Eight neighbours open along
    // the surface as the footprint narrows, sharing the parent's lighting.
    int cell = (gl_InstanceID + 4) % 9;
    vec2 corner = vec2(cell % 3, cell / 3) - 1.0;
    p += (along * corner.x + up * corner.y) * pos.w * 0.276 * detail;
    diameterScale = 1.0 - 0.54 * detail;
  }
  bool grass = kind == 4.0;
  float fade = grass ? 1.0 - smoothstep(12.0, 26.0, distance(cam.xz, pos.xz)) : 1.0;
  rootShade = grass ? fade : 0.0;
  vec2 bend = vec2(0.0);
  vec3 halfBlade = vec3(0.0);
  bool leaf = kind == 2.0;
  bool treeWood = movingWood(surface.w);
  vec3 flutter = vec3(0.0);
  if (grass) {
    bend = windAt(windParcel(pos.xz, clock), 0.0) / length(windVelocity);
    // Store the root in xz. The same half-vector controls the centre
    // and the projected length, so a gust cannot translate the foot.
    float height = max(0.0, pos.y - grade(pos.z) - 0.12);
    float growth = 1.0 + 0.3 * eddy(pos.xz / 18.0).x;
    vec2 lean = surface.xz / 127.0 * 0.44 + bend * 0.28;
    halfBlade = vec3(lean.x, 1.0, lean.y) * height * growth;
    p.y -= height;
    p += halfBlade;
  } else if (leaf) {
    flutter = leafFlutter(pos.xyz, k);
    p += treeFlex(pos.xyz) + flutter;
  } else if (treeWood) {
    p = treePosition(p);
  }
  vec3 displacement = p - pos.xyz;
  if (phase > 0.0) {
    float a = k * 79.0 + clock * 0.65;
    p.y += phase * phase * (5.0 + k * 23.0);
    p.xz += vec2(cos(a), sin(a)) * phase * phase * (2.0 + 9.0 * k);
  }
  vec3 q = transpose(basis) * (p - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
  float projectedDiameter =
    diameterScale * pos.w * res.y * focal * 2.15 / max(0.1, q.z) * (1.0 - phase * 0.69);
  gl_PointSize = clamp(projectedDiameter, 1.35, 124.0);
  // Even the widest leaf or bent blade fits inside this margin.
  if (q.z < 0.099 || any(greaterThan(abs(gl_Position.xy), q.z * (1.0 + 178.0 / res)))) {
    gl_Position = vec4(2, 2, 2, 1);
    return;
  }
  // A tilted circular patch projects to an ellipse. Its short axis follows
  // the projected normal. Keep a finite thickness for grazing views.
  cutoff = leaf || grass ? 0.17 : 0.22;
  bool car = kind == 5.0;
  bool glass = kind == 3.0 || car;
  vec3 normal = kind > 0.0 ? normalize(surface.xyz) : vec3(0, 1, 0);
  if (grass) normal = normalize(normal + vec3(bend.x, 0.0, bend.y) * 0.28);
  if (leaf) normal = normalize(treeNormal(pos.xyz, normal, displacement - flutter) + 2.3 * flutter);
  if (treeWood) normal = treeNormal(pos.xyz, normal, displacement);
  vec3 view = normalize(cam - p);
  vec3 cameraNormal = transpose(basis) * normal;
  vec2 axis = cameraNormal.xy;
  axis /= max(length(axis), 0.001);
  float facing = abs(dot(normal, view));
  gl_PointSize *= leaf ? mix(0.78, 1.42, k) : 1.11;
  float ratio = leaf ? 0.48 + 0.22 * k : mix(0.52, 1.0, facing);
  if (kind == 0.0) ratio = 1.0;
  if (grass) {
    vec3 blade = transpose(basis) * halfBlade;
    // Perspective displacement from the blade centre back to its foot.
    vec2 projected = (blade.xy * q.z - q.xy * blade.z) / max(0.1, q.z - blade.z);
    float span = length(projected);
    axis = vec2(projected.y, -projected.x) / max(0.0001, span);
    float width = pos.w * mix(0.195, 0.31, k);
    ratio = width / max(width, span);
    float diameter =
      2.0 * max(width, span) * res.y * focal / (max(0.1, q.z) * sqrt(-log(cutoff) / 3.6));
    gl_PointSize = mix(clamp(diameter, 1.35, 124.0), gl_PointSize, phase);
  }
  ratio = mix(ratio, 1.0, phase);
  // Convolve both ellipse axes with a pixel-sized footprint.
  float minor = gl_PointSize * ratio;
  float resolved = smoothstep(1.0, 6.0, minor);
  // Compensate for the widened edge footprint while keeping sufficient
  // sample coverage for small silhouettes against the sky.
  float variance = leaf || grass ? 3.24 : 0.64;
  float leafCoverage = 1.0;
  if (leaf) {
    float leafDiameter = min(projectedDiameter, 124.0) * mix(0.78, 1.42, k);
    float area =
      leafDiameter *
      leafDiameter *
      ratio /
      sqrt((gl_PointSize * gl_PointSize + variance) * (minor * minor + variance));
    leafCoverage = mix(0.82, 1.0, area);
  }
  gl_PointSize = sqrt(gl_PointSize * gl_PointSize + variance);
  ratio = sqrt(minor * minor + variance) / gl_PointSize;
  compression = axis * sqrt(max(0.0, 1.0 / (ratio * ratio) - 1.0));
  float height = max(0.0, p.y - grade(p.z));
  float ambient = 1.0;
  if (height < 3.0) {
    ambient = mix(ambientAt(p.xz), 1.0, smoothstep(0.0, 3.0, height));
  }
  rootShade *= 1.0 - phase;
  float incidence = dot(normal, sunDirection);
  float diffuse = leaf || grass ? abs(incidence) : max(incidence, 0.0);
  float visibilityToSun = directLight(p, 0.09 + pos.w * 0.84);
  float exposure = surfaceExposure(normal, diffuse, visibilityToSun);
  if (leaf || grass) {
    float throughLeaf = pow(max(0.0, dot(-view, sunDirection)), 3.0);
    exposure += visibilityToSun * (0.18 * max(-incidence, 0.0) + 0.28 * throughLeaf);
  }
  // Keep material boundaries. Only the per-point tint fades toward its mean.
  float grainSeed = fract(k * 73.0 + float(gl_InstanceID) * 0.381966);
  float tint =
    0.98 +
    (mix(fract(k * 73.0), grainSeed, detail) - 0.5) *
      mix(0.36, 0.245, detail) *
      mix(0.28, 1.0, resolved);
  // On a continuous wall, sub-samples share most of the parent pigment.
  tint = mix(tint, 0.98, relief * 0.48);
  vec3 albedo = color.rgb * tint;
  vec3 lit = daylight(albedo, exposure, normal) * ambient;
  if (grass || leaf) lit *= foliageTint(pos.xz);
  if (leaf) lit *= mix(1.0, mix(0.87, 1.12, k), resolved);
  if (glass) {
    vec3 reflected = reflect(-view, normal);
    vec3 scene = facadeEnvironment(p, reflected, car ? 0.69 : 1.45);
    lit = mix(
      lit,
      scene * vec3(0.79, 0.9, 0.99),
      (car ? 0.41 : 0.32) + 0.56 * fresnel(facing, car ? 0.05 : 0.12)
    );
  }
  lit += emission(pos.xyz, kind);
  float localLight = incidentLight;
  if (district && height < 4.0)
    localLight = max(
      localLight,
      (1.0 - squareWeight(p.xz)) *
        textureLod(lampField, mapUV(p.xz), 0.0).r *
        (1.0 - smoothstep(0.0, 4.0, height))
    );
  lit += lamplight(localLight) * albedo;
  vec3 base = aerialPerspective(lit, p - cam);
  rgb = mix(
    base,
    mix(vec3(0.68, 0.85, 0.91), vec3(1.0, 0.92, 0.66), step(0.78, k)),
    smoothstep(0.01, 0.37, phase)
  );
  rgb += vec3(0.22, 0.235, 0.25) * exp(-abs(phase - 0.23) * 23.0);
  opacity =
    (gl_InstanceID == 0
      ? 1.0
      : smoothstep(0.0, 0.4, detail)) *
    smoothstep(0.14, 0.42, q.z) *
    fade *
    densityCoverage *
    leafCoverage *
    (1.0 - smoothstep(0.52, 1.0, phase));
}
