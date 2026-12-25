varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform vec2 range;
// Inverse depth is linear across any flat wall or pavement. Its mips
// therefore stay on the surface instead of rounding it off.
void main(){
  float depth=texture2D(depthMap,vUv).r;
  float inverse=depth>=1.?0.:(range.y-depth*(range.y-range.x))/(range.x*range.y);
  gl_FragColor=vec4(min(texture2D(radiance,vUv).rgb,vec3(48.)),inverse);
}
