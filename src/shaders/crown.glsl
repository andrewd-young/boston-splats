uniform sampler2D crownDepth;
// Continuous optical depths above 0, 4, 8 and 12 m. Sample overlapping
// sprays together before converting depth to transmitted solar energy.
vec3 throughCrown(vec2 uv, float height){
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge>=.49 || height>=16.)return vec3(1.);
  vec4 layers=textureLod(crownDepth,uv,.65);
  vec4 weights=max(vec4(0.),1.-abs(max(0.,height)*.25-vec4(0.,1.,2.,3.)));
  float density=dot(layers,weights)*(1.-smoothstep(.39,.49,edge));
  return exp2(-vec3(6.6,5.6,8.)*density);
}
