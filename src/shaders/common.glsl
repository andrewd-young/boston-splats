#version 300 es
precision highp float;
const bool district = false;

vec2 mapUV(vec2 p) {
  return district
    ? (p + 320.0) / 2048.0 + 0.5
    : p / 256.0 + 0.5;
}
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
float coverageRank(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
uniform vec2 res;
uniform vec3 cam;
uniform float assembly, clock;
uniform mat3 basis;
const float focal = 0.86;
uniform highp sampler2D field;
uniform highp sampler2D edgeField;
uniform highp sampler2D squareField, squareEdges, squareLamps;
float squareWeight(vec2 p) {
  return district
    ? 1.0 - smoothstep(101.0, 124.0, max(abs(p.x), abs(p.y)))
    : 0.0;
}
vec4 fieldAt(highp sampler2D wide, highp sampler2D local, vec2 p) {
  vec4 base = textureLod(wide, mapUV(p), 0.0);
  float weight = squareWeight(p);
  if (weight > 0.0) return mix(base, textureLod(local, p / 256.0 + 0.5, 0.0), weight);
  return base;
}
// Positive inside. Roads, lawn, fountain, deck.
vec4 distancesAt(vec2 p) {
  return fieldAt(edgeField, squareEdges, p) * 3.0 - 1.5;
}
float ambientAt(vec2 p) {
  return mix(1.0, fieldAt(field, squareField, p).r, smoothstep(0.65, 1.0, assembly));
}
vec4 surfaceAt(vec4 edges, float width) {
  return smoothstep(vec4(-width), vec4(width), edges.rgab);
}
float curbCoverage(vec4 edges, float radius, float width) {
  float d = min(abs(edges.x), min(abs(edges.y), abs(edges.z)));
  return 1.0 - smoothstep(radius - width, radius + width, d);
}
float grade(float z) {
  return clamp(-0.003 * z, -0.36, 0.36);
}

// Keep sky, surface reflections and aerial perspective in one daylight model.
uniform vec3 sunDirection, horizon, sunlight, skyTop, ambientLight, directColor;
uniform vec3 skyAverage, skyVertical, skySolar;
uniform highp sampler2D lampField;
float dusk() {
  return 1.0 - smoothstep(-0.095, 0.09, sunDirection.y);
}
vec3 lamplight(float incident) {
  return vec3(0.96, 0.62, 0.31) * dusk() * incident;
}
float surfaceExposure(vec3 normal, float diffuse, float visibilityToSun) {
  return 0.28 + 0.08 * normal.y + visibilityToSun * (0.18 + 0.74 * diffuse);
}
// The wall refinement bit shares the packed material byte.
const float facadeBit = 8.0;
const float meshReplayBit = 16.0;
const float plantDetailBit = 32.0;
const float treeFinish = 25.0;
float materialKind(float tag) {
  return mod(tag, facadeBit);
}
bool useMeshReplay(float tag) {
  return mod(tag, plantDetailBit) >= meshReplayBit || materialKind(tag) == 6.0;
}
bool movingWood(float tag) {
  return tag == plantDetailBit ||
  tag == plantDetailBit + meshReplayBit ||
  tag == plantDetailBit + meshReplayBit + 1.0;
}
vec3 emission(vec3 p, float kind) {
  if (kind == 6.0 || kind == 7.0) return vec3(1.0, 0.79, 0.43) * dusk();
  if (kind != 3.0) return vec3(0.0);
  vec3 room = floor(p / vec3(5.0, 4.0, 5.0));
  float key = fract(sin(dot(room, vec3(12.5, 41.1, 9.7))) * 871.9);
  return dusk() * step(0.67, key) * vec3(0.91, 0.62, 0.3) * key;
}
// A broad molecular phase and a forward aerosol lobe. The fitted palette
// provides optical colors as solar elevation changes.
vec3 molecularLight(float cosine) {
  float phase = 0.75 * (1.0 + cosine * cosine);
  return horizon * (0.89 + 0.11 * phase);
}
vec3 aerosolLight(float alignment) {
  return sunlight * (0.48 * pow(alignment, 24.0));
}
vec3 scatteredLight(vec3 ray) {
  float cosine = dot(ray, sunDirection);
  return molecularLight(cosine) + aerosolLight(max(cosine, 0.0));
}

vec3 skyRadiance(vec3 ray) {
  float cosine = dot(ray, sunDirection);
  float alignment = max(cosine, 0.0);
  return mix(molecularLight(cosine), skyTop, pow(max(0.0, ray.y), 0.55)) +
  aerosolLight(alignment) +
  sunlight * 1.8 * pow(alignment, 1700.0);
}

// Evaluate the cosine-convolved sky and add Lambertian direct light.
vec3 daylight(vec3 albedo, float exposure, vec3 normal) {
  vec3 indirect = skyAverage + skyVertical * normal.y + skySolar * dot(normal, sunDirection);
  float direct = clamp(exposure, 0.0, 1.0);
  return albedo * (max(indirect, vec3(0.0)) + (directColor - ambientLight) * direct);
}

vec3 aerialPerspectiveFrom(vec3 color, vec3 viewOffset, float altitude) {
  float distanceMeters = length(viewOffset);
  vec3 ray = viewOffset / max(distanceMeters, 0.001);
  // Average exponential density along the segment using Simpson's rule.
  float altitudeChange = clamp(viewOffset.y * 0.014, -2.0, 2.0);
  float halfDensity = exp(-0.5 * altitudeChange);
  float column = (1.0 + 4.0 * halfDensity + halfDensity * halfDensity) / 6.0;
  float extinction = 0.0027 * exp(-max(altitude, 0.0) * 0.014);
  float transmittance = exp(-extinction * column * max(distanceMeters - 9.0, 0.0));
  return mix(scatteredLight(ray), color, transmittance);
}

vec3 aerialPerspective(vec3 color, vec3 viewOffset) {
  return aerialPerspectiveFrom(color, viewOffset, cam.y);
}

// Orthographic light space centered on the square. Nearer to the sun is smaller depth.
const float shadowSpan = district ? 2500.0 : 232.0;
uniform vec3 closeRegion;
uniform highp sampler2DShadow closeDepth;
vec3 projectSun(vec3 offset, float span, float depth) {
  vec3 side = normalize(cross(vec3(0, 1, 0), sunDirection));
  vec3 up = cross(sunDirection, side);

  return vec3(
    dot(offset, side) / span,
    dot(offset, up) / span,
    -dot(offset, sunDirection) / depth
  ) +
  0.5;
}
vec3 lightSpace(vec3 p, bool wide) {
  return projectSun(
    p - (wide ? vec3(-320, 18, -320) : vec3(0, 18, 24)),
    wide
      ? 2500.0
      : 232.0,
    wide
      ? 3600.0
      : 700.0
  );
}
vec3 closeSpace(vec3 p) {
  return projectSun(p - vec3(closeRegion.x, 5.0, closeRegion.y), closeRegion.z, 500.0);
}
uniform highp sampler2DShadow shadowMap;
uniform highp sampler2DShadow localShadowMap;
float filteredSun(highp sampler2DShadow depthMap, vec3 uv) {
  if (any(greaterThan(abs(uv.xy - 0.5), vec2(0.498)))) return 1.0;
  // A rotated four-tap filter softens the edges of small canopy shadows.
  vec2 texel = 1.0 / vec2(textureSize(depthMap, 0));
  vec3 a = vec3(texel * vec2(0.79, 0.35), 0.0);
  vec3 b = vec3(-a.y, a.x, 0.0);
  float sun =
    0.25 *
    (textureLod(depthMap, uv + a, 0.0) +
      textureLod(depthMap, uv - a, 0.0) +
      textureLod(depthMap, uv + b, 0.0) +
      textureLod(depthMap, uv - b, 0.0));
  return mix(1.0, sun, smoothstep(0.65, 1.0, assembly));
}

float directLight(vec3 point, float bias) {
  if (sunDirection.y <= 0.0) return 0.0;
  vec3 p = point + sunDirection * bias;
  vec3 uv = lightSpace(p, district);
  bool local = false;
  if (district && squareWeight(point.xz) > 0.0) {
    vec3 squareUV = lightSpace(p, false);
    local = all(lessThan(abs(squareUV.xy - 0.5), vec2(0.498)));
    if (local) uv = squareUV;
  }
  if (closeRegion.z > 0.0) {
    float weight = 1.0 - smoothstep(20.0, 38.0, distance(point.xz, closeRegion.xy));
    vec3 fineUV = closeSpace(p);
    if (weight > 0.0 && all(lessThan(abs(fineUV.xy - 0.5), vec2(0.497)))) {
      // Distant buildings can still block the sun, especially when it is low.
      // At higher elevations the close map replaces the resting silhouettes.
      float broad = local ? textureLod(localShadowMap, uv, 0.0) : textureLod(shadowMap, uv, 0.0);
      float fine = textureLod(closeDepth, fineUV, 0.0);
      fine = mix(min(fine, broad + 0.28), fine, smoothstep(0.22, 0.67, sunDirection.y));
      return mix(1.0, mix(broad, fine, weight), smoothstep(0.65, 1.0, assembly));
    }
  }
  if (local) return filteredSun(localShadowMap, uv);
  return filteredSun(shadowMap, uv);
}
// The same parcel travels 3 m/s over land and water. The broad gust
// persists through the crown, while smaller eddies vary with height.
const vec2 windVelocity = vec2(2.4, 1.8);
uniform highp sampler2D flowField;
vec2 windParcel(vec2 p, float time) {
  return p - windVelocity * time;
}
vec2 eddy(vec2 uv) {
  return textureLod(flowField, uv, 0.0).rg * 2.0 - 1.0;
}
vec2 windAt(vec2 parcel, float height) {
  vec2 broad = eddy(parcel / 128.0);
  vec2 local = eddy((parcel + vec2(0.46, -0.31) * height) / 56.0);
  float gust = smoothstep(-0.62, 0.72, broad.x + 0.35 * local.y);
  return windVelocity * (0.24 + 1.12 * gust) + 0.84 * local + 0.55 * broad;
}
// The low trunk stays fixed. Trunk and branches share a continuous shear
// field, and the outer sprays add a delayed response to the same gust.
vec3 treeFlex(vec3 p) {
  float h = max(0.0, p.y - grade(p.z));
  vec2 wind = windAt(windParcel(p.xz, clock - 0.3 - 0.023 * h), h) / length(windVelocity);
  float flex = smoothstep(0.48, 10.0, h) * 0.18;
  return vec3(wind.x, -0.13 * dot(wind, wind), wind.y) * flex;
}
vec3 leafFlutter(vec3 p, float seed) {
  float h = max(0.0, p.y - grade(p.z));
  vec2 wake = eddy(windParcel(p.xz, clock - 0.62) / 56.0);
  vec2 wind = normalize(windVelocity) * (0.74 + 0.26 * wake.x) + 0.22 * wake;
  float phase = dot(p.xz, vec2(2.55, 1.15)) + 6.283 * seed + clock * 3.4;
  float flex = mix(0.03, 0.14, smoothstep(1.0, 8.0, h));
  float flutter = flex * (0.47 + 0.53 * sin(phase));
  return vec3(wind.x, -0.2 * cos(phase), wind.y) * flutter;
}
vec3 leafPosition(vec3 p, float seed) {
  return p + treeFlex(p) + leafFlutter(p, seed);
}
float jetSpeed(int nozzle, float seed) {
  return (nozzle == 1 ? 6.25 : 4.75) * (0.62 + 0.38 * seed);
}
float flightTime(float speed) {
  return 2.0 * speed / 9.81;
}
vec2 sprayDrift(vec2 source, float flight) {
  return windAt(windParcel(source, clock - flight), 0.0) * (0.135 * flight * flight);
}
// Stable patches of warm and cool pigment cross the seam between
// ground cover and the individual plant samples.
vec3 foliageTint(vec2 p) {
  vec2 variation = textureLod(flowField, p / 23.0, 0.0).rg - 0.5;
  return vec3(1.0) + vec3(0.41, 0.29, 0.14) * variation.x + vec3(0.18, 0.025, -0.15) * variation.y;
}
const vec3 night = vec3(0.003, 0.006, 0.013);
float sceneLight() {
  return smoothstep(0.31, 0.97, assembly);
}
float gaussian(vec2 delta, vec2 compression) {
  float projected = dot(vec2(delta.x, -delta.y), compression);
  return exp(-3.6 * (dot(delta, delta) + projected * projected));
}

uniform highp sampler2DArray probes;
const vec3 origins[4] = vec3[4](
  vec3(-37.0, 0.28, 58.0),
  vec3(-66.0, 1.7, -10.0),
  vec3(0.0, 3.0, 12.0),
  vec3(-748.0, 1.1, -176.0)
);
// Stereographic projection packs the sky and a strip below the horizon.
vec2 probeXY(vec3 ray) {
  return 0.77 * ray.xz / max(0.55, 1.0 + ray.y);
}
vec3 environment(vec3 p, vec3 ray, int layer, float roughness) {
  vec3 base = mix(
    daylight(vec3(0.29, 0.25, 0.21), 0.2, vec3(0.0, 1.0, 0.0)),
    skyRadiance(ray),
    smoothstep(-0.24, 0.04, ray.y)
  );
  // Intersect the reflected ray with a local proxy sphere, then look from
  // the capture centre toward the hit. Far receivers fade into the live sky.
  float radius = layer == 3 ? 122.0 : 58.0;
  vec3 offset = (p - origins[layer]) / radius;
  float along = dot(offset, ray);
  float distanceSquared = dot(offset, offset);
  float influence = 1.0 - smoothstep(0.55, 1.18, distanceSquared);

  float hit = -along + sqrt(max(0.0, along * along + 1.0 - distanceSquared));
  vec3 local = normalize(mix(ray, offset + ray * max(0.01, hit), influence));
  vec2 uv = 0.5 + 0.5 * probeXY(local);
  vec4 sampleColor = textureLod(
    probes,
    vec3(uv, float(layer)),
    roughness + 2.0 * (1.0 - influence)
  );
  float weight =
    mix(0.62, 1.0, influence) * smoothstep(-0.24, -0.08, local.y) * smoothstep(0.65, 1.0, assembly);
  return base * (1.0 - sampleColor.a * weight) + sampleColor.rgb * weight;
}
vec3 facadeEnvironment(vec3 p, vec3 ray, float roughness) {
  if (district && p.x < -510.0) return environment(p, ray, 3, roughness);
  float east = smoothstep(-59.0, -43.0, p.x);
  if (east <= 0.0) return environment(p, ray, 1, roughness);
  if (east >= 1.0) return environment(p, ray, 2, roughness);
  return mix(environment(p, ray, 1, roughness), environment(p, ray, 2, roughness), east);
}
float fresnel(float cosine, float reflectance) {
  return reflectance + (1.0 - reflectance) * pow(1.0 - clamp(cosine, 0.0, 1.0), 5.0);
}

// Illustrative nozzles along the long axis of the mapped basin.
// The water plane stays level while the surrounding paving slopes.
const float poolLevel = -0.115;
const vec2 jets[3] = vec2[3](vec2(-37.0, 51.0), vec2(-37.0, 58.0), vec2(-37.0, 65.0));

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

vec3 treePosition(vec3 p) {
  float datum = grade(p.z);
  float h = p.y - datum;
  if (h < 0.48) {
    p.y += (groundHeight(p.xz) - datum) * (1.0 - smoothstep(0.0, 0.48, h));
    return p;
  }
  return p + treeFlex(p);
}
vec3 treeNormal(vec3 p, vec3 normal, vec3 displacement) {
  float h = p.y - grade(p.z);
  float t = clamp((h - 0.48) / 9.52, 0.0, 1.0);
  // Inverse-transpose of the vertical shear, dropping the much smaller
  // horizontal gust gradient. The normal follows the bending silhouette.
  float slope = t < 0.001 ? 0.0 : 6.0 * (1.0 - t) / (9.52 * t * (3.0 - 2.0 * t));
  return normalize(normal - vec3(0.0, dot(normal, displacement) * slope, 0.0));
}

// Match the lamp skirt to the terrain through its socket. The top of
// the shaft and the emitting centre keep their existing grade offset.
vec3 meshPosition(vec3 p, float tag) {
  if (tag == treeFinish) return treePosition(p);
  if (tag < 8.0 || tag >= 16.0) return p;
  float datum = grade(p.z);
  float height = p.y - datum;
  if (height < 0.88) {
    p.y += (groundHeight(p.xz) - datum) * (1.0 - smoothstep(0.12, 0.88, height));
  }
  return p;
}
