flat in vec2 compression;
flat in float cutoff;
flat in float rootShade;
flat in vec4 patchData;
in vec3 rgb;
in float opacity;
uniform bool multisampled;
out vec4 frag;
void main() {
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
  float pigment = 1.0;
  if (pointCloud) {
    float density = pointDensity(v * patchData.z, patchData.w, patchData.xy, 0.65);
    float detail = 1.0 - 0.65 * smoothstep(28.0, 90.0, 1.0 / gl_FragCoord.w);
    coverage *= mix(1.0, min(1.0, 0.53 + density * 1.5 + weight * 0.35), detail);
    pigment += detail * 0.73 * (density - 0.3);
  }
  if (!multisampled) {
    // Ordered coverage for contexts without a multisampled default framebuffer.
    float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (coverage <= threshold) discard;
  }
  float shoulder = mix(0.92, 1.0, smoothstep(cutoff, 0.85, weight));
  frag = vec4(rgb * pigment * shoulder * (1.0 - 0.33 * rootShade + 0.43 * tip), coverage);
}
