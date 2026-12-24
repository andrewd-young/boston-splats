uniform vec3 sun,horizon,sunlight;
uniform float twilight,hazeDensity;
uniform int cell;
const float fogLimit=40.;
const float skyDepth=1250.;
const float skyMarker=2.*fogLimit; // Keep sky outside the surface filter range.
// Ease into the analytic near cutoff as the sun sets.
float directSun(){
  return smoothstep(0.,.12,sun.y);
}
float fogStart(){
  return 8.*(1.-directSun());
}
float extinction(vec3 ray,float lobe){
  return hazeDensity<=0.?0.:(hazeDensity+.00155*twilight)*(.48+lobe)*exp(-max(0.,ray.y)*3.);
}
vec3 sunset(float lobe){
  return vec3(.94,.31,.065)*twilight*lobe;
}
// The forward glow is mostly directional while the disk is above the
// horizon. Keep only diffuse twilight on the shaded side of a wall.
vec3 diffuseAir(float lobe){
  return horizon*.66+sunset(lobe)*(1.-.8*directSun());
}
vec3 forwardLight(float mu,float lobe){
  return sunlight*(.11+.013/(1.018-mu))*lobe;
}
// Encode transmission as path length so thin air survives half precision.
// Display reconstructs T at the full-resolution surface, including the cutoff.
// Keep the centre depth through both filters for silhouette rejection.
float fogWeight(float a,float b){
  return max(0.,1.-abs(a-b)*8./a);
}
