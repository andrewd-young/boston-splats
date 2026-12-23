uniform vec4 trail[CONTACTS];
void applyPressure(inout vec3 tip, float softness) {
  vec3 base = instanceMatrix[3].xyz;
  vec3 delta = base - trail[0].xyz;
  if (dot(delta,delta) > 36.) return;
  float pressure = 0.;
  vec2 away = vec2(0.);
  for (int i=0; i<CONTACTS; ++i) {
    vec3 offset = base - trail[i].xyz;
    float weight = (1.-smoothstep(.015,.49,dot(offset,offset))) * trail[i].w;
    pressure = max(pressure,weight);
    away += offset.xz * weight * weight;
  }
  if (pressure <= 0.) return;
  // Return the horizontal bend to the plant's local axes. Pin the root.
  vec2 local = away * mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
  float bend = pressure * softness;
  tip.xz += local * inversesqrt(dot(local,local)+.00001) * max(0.,tip.y) * bend;
  tip.y *= 1. - bend;
}
