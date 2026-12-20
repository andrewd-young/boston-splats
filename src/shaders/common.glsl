#version 300 es
precision highp float;
uniform vec2 res;
uniform vec3 cam;
uniform float assembly, clock;
uniform mat3 basis;
const float focal = 0.86;
uniform highp sampler2D field;
uniform highp sampler2D edgeField;
// Positive inside. Roads, lawn, fountain, deck.
vec4 distancesAt(vec2 p) {
  return textureLod(edgeField, p / 256.0 + 0.5, 0.0) * 3.0 - 1.5;
}
float ambientAt(vec2 p) {
  return mix(1.0, textureLod(field, p / 256.0 + 0.5, 0.0).r, smoothstep(0.65, 1.0, assembly));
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
vec3 emission(vec3 p, float kind) {
  if (kind == 6.0 || kind == 7.0) return vec3(1.0, 0.79, 0.43) * dusk();
  if (kind != 3.0) return vec3(0.0);
  vec3 room = floor(p / vec3(5.0, 4.0, 5.0));
  float key = fract(sin(dot(room, vec3(12.5, 41.1, 9.7))) * 871.9);
  return dusk() * step(0.67, key) * vec3(0.91, 0.62, 0.3) * key;
}
vec3 skyRadiance(vec3 ray) {
  float alignment = max(dot(ray, sunDirection), 0.0);
  vec3 sky = mix(horizon, skyTop, pow(max(0.0, ray.y), 0.55));
  sky = mix(sky, vec3(0.38, 0.48, 0.57), 0.39 * smoothstep(0.0, 0.24, sunDirection.y));
  return sky + sunlight * (0.52 * pow(alignment, 24.0) + 1.8 * pow(alignment, 1700.0));
}

// Apply warm light to exposed surfaces, retaining cool skylight in shade.
vec3 daylight(vec3 albedo, float exposure) {
  return albedo * mix(ambientLight, directColor, clamp(exposure, 0.0, 1.0));
}

vec3 aerialPerspective(vec3 color, vec3 viewOffset) {
  float distanceMeters = length(viewOffset);
  vec3 ray = viewOffset / max(distanceMeters, 0.001);
  float extinction = 0.0027 * exp(-max(viewOffset.y, 0.0) * 0.011);
  float haze = 1.0 - exp(-extinction * max(distanceMeters - 12.0, 0.0));
  float glare = pow(max(dot(ray, sunDirection), 0.0), 12.0);
  return mix(color, horizon + sunlight * glare * 0.55, haze);
}

// Orthographic light space centered on the square. Nearer to the sun is smaller depth.
const float shadowSpan = 232.0;
vec3 lightSpace(vec3 p) {
  vec3 side = normalize(cross(vec3(0, 1, 0), sunDirection));
  vec3 up = cross(sunDirection, side);
  vec3 offset = p - vec3(0, 18, 24);
  return vec3(
    dot(offset, side) / shadowSpan,
    dot(offset, up) / shadowSpan,
    -dot(offset, sunDirection) / 700.0
  ) +
  0.5;
}
uniform highp sampler2DShadow shadowMap;
float directLight(vec3 point, float bias) {
  if (sunDirection.y <= 0.0) return 0.0;
  vec3 uv = lightSpace(point + sunDirection * bias);
  if (any(greaterThan(abs(uv.xy - 0.5), vec2(0.498)))) return 1.0;
  // A rotated four-tap filter softens the edges of small canopy shadows.
  vec2 texel = 1.0 / vec2(textureSize(shadowMap, 0));
  vec3 a = vec3(texel * vec2(0.79, 0.35), 0.0);
  vec3 b = vec3(-a.y, a.x, 0.0);
  float sun =
    0.25 *
    (textureLod(shadowMap, uv + a, 0.0) +
      textureLod(shadowMap, uv - a, 0.0) +
      textureLod(shadowMap, uv + b, 0.0) +
      textureLod(shadowMap, uv - b, 0.0));
  return mix(1.0, sun, smoothstep(0.65, 1.0, assembly));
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
const vec3 origins[3] = vec3[3](
  vec3(-37.0, 0.28, 58.0),
  vec3(-66.0, 1.7, -10.0),
  vec3(0.0, 3.0, 12.0)
);
// Stereographic projection packs the sky and a strip below the horizon.
vec2 probeXY(vec3 ray) {
  return 0.77 * ray.xz / max(0.55, 1.0 + ray.y);
}
vec3 environment(vec3 p, vec3 ray, int layer, float roughness) {
  vec3 base = mix(
    daylight(vec3(0.29, 0.25, 0.21), 0.2),
    skyRadiance(ray),
    smoothstep(-0.24, 0.04, ray.y)
  );
  vec3 local = normalize(ray + clamp((p - origins[layer]) / 55.0, vec3(-0.52), vec3(0.52)));
  vec2 uv = 0.5 + 0.5 * probeXY(local);
  vec4 sampleColor = textureLod(probes, vec3(uv, float(layer)), roughness);
  float weight = smoothstep(-0.24, -0.08, local.y) * smoothstep(0.65, 1.0, assembly);
  return base * (1.0 - sampleColor.a * weight) + sampleColor.rgb * weight;
}
float fresnel(float cosine, float reflectance) {
  return reflectance + (1.0 - reflectance) * pow(1.0 - clamp(cosine, 0.0, 1.0), 5.0);
}

// Illustrative nozzles along the long axis of the mapped basin.
// The water plane stays level while the surrounding paving slopes.
const float poolLevel = -0.115;
const vec2 jets[3] = vec2[3](vec2(-37.0, 51.0), vec2(-37.0, 58.0), vec2(-37.0, 65.0));

// Crossfade two fixed spacings in metres. Each layer stays attached to
// its surface while its projected diameter passes through a pixel.
uniform bool pointCloud;
uniform highp sampler2D densityMap;
float pointDensity(vec2 p, float pixel, vec2 offset, float lod) {
  float scale = log2(max(0.001, pixel) * 190.0);
  vec2 uv = p * exp2(-floor(scale));
  return mix(
    textureLod(densityMap, uv + offset, lod).r,
    textureLod(densityMap, uv * 0.5 + offset, lod).r,
    smoothstep(0.0, 1.0, fract(scale))
  );
}
