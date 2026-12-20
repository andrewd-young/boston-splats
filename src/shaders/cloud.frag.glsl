flat in vec2 compression;
flat in float cutoff;
flat in float relief;
flat in float rootShade;
flat in float meshFacade;
uniform float meshCoverage;
in vec3 rgb;
in float opacity;
uniform bool multisampled;
// Complementary screen-door masks keep depth opaque through a tile fade.
uniform vec2 lodInterval;
out vec4 frag;
void main() {
  if (district && (lodInterval.x > 0.0 || lodInterval.y < 1.0 || meshFacade * meshCoverage > 0.0)) {
    float rank = coverageRank(gl_FragCoord.xy);
    float lower = max(lodInterval.x, meshFacade * meshCoverage);
    if (rank < lower || rank >= lodInterval.y) discard;
  }
  vec2 v = gl_PointCoord * 2.0 - 1.0;
  // Point coordinates have a downward y axis, camera space has an upward one.
  // Ground contact darkens the root. Narrow the tip along the minor axis.
  float tip = clamp(0.5 - 0.76 * v.y, 0.0, 1.0) * rootShade;
  float weight = gaussian(v, compression * (1.0 + 0.42 * tip * tip));
  // Filter the Gaussian contour over the pixel footprint. Alpha becomes a
  // sample mask, never a mix with the sky written into opaque depth.
  float width = clamp(0.6 * fwidth(weight), 0.63 * cutoff, cutoff);
  float coverage = smoothstep(cutoff - width, cutoff + width, weight) * opacity;
  if (coverage < 0.01) discard;
  if (!multisampled) {
    // Ordered coverage for contexts without a multisampled default framebuffer.
    float threshold = coverageRank(gl_FragCoord.xy);
    if (coverage <= threshold) discard;
  }
  float shoulder = mix(0.92 + 0.065 * relief, 1.0, smoothstep(cutoff, 0.85, weight));
  frag = vec4(rgb * shoulder * (1.0 - 0.33 * rootShade + 0.43 * tip), coverage);
}
