in vec2 uv;
out vec4 frag;
float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec3 ray = normalize(basis * vec3(uv * res / res.y / (2.0 * focal), 1));
  vec3 col = skyRadiance(ray);
  frag = vec4(mix(night, col + (hash(gl_FragCoord.xy) - 0.5) * 0.026, sceneLight()), 1.0);
}
