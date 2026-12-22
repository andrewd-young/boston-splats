varying vec2 vUv;
uniform sampler2D radiance;
void main(){
  vec2 offset=1./vec2(textureSize(radiance,0));
  vec3 c=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 d=vec2(i%2,i/2)*2.-1.;
    c+=max(texture2D(radiance,vUv+offset*d).rgb-.34,0.);
  }
  gl_FragColor=vec4(c*.25,1.);
}
