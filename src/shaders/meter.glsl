uniform samplerCube surroundings;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
varying vec2 vUv;
void main(){
  vec3 ray=(inverseProjection*vec4(vUv*2.-1.,1.,1.)).xyz;
  vec3 radiance=textureLod(surroundings,mat3(cameraWorld)*ray,4.).rgb;
  float luminance=dot(radiance,vec3(.2126,.7152,.0722));
  gl_FragColor=vec4(vec3((clamp(log2(max(luminance,.004)),-8.,2.)+8.)*.1),1.);
}
