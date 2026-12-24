varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform mat4 inverseProjection,cameraWorld;
uniform float night;
uniform sampler2D fogMap;
uniform bool localFog;
uniform sampler2D glow,exposureRange;
uniform float adaptation;
vec3 upsample(float depth,vec3 fallback){
  vec2 pos=(gl_FragCoord.xy-float(cell/2)-.5)/float(cell);
  vec2 f=fract(pos);
  vec3 sum=vec3(0.);
  float total=0.;
  for(int i=0;i<4;i++){
    ivec2 offset=ivec2(i%2,i/2);
    ivec2 tap=clamp(ivec2(floor(pos))+offset,ivec2(0),textureSize(fogMap,0)-1);
    vec4 sampleFog=texelFetch(fogMap,tap,0);
    vec2 w=mix(1.-f,f,vec2(offset));
    float weight=w.x*w.y*fogWeight(depth,sampleFog.a);
    sum+=sampleFog.rgb*weight;
    total+=weight;
  }
  // Thin silhouettes can miss every tap. Use analytic air there.
  return total>.001?sum/total:fallback;
}
void main(){
  vec3 color=texture2D(radiance,vUv).rgb;
  float depth=texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r;
  vec4 view=inverseProjection*vec4(vec3(vUv,depth)*2.-1.,1.);
  vec3 p=view.xyz/view.w;
  float range=length(p);
  vec3 ray=mat3(cameraWorld)*normalize(p);
  float mu=max(0.,dot(ray,sun)),lobe=pow(mu,8.);
  float density=extinction(ray,lobe);
  bool sky=p.z<=-skyDepth;
  float path=min(range,fogLimit);
  vec3 beam=forwardLight(mu,lobe);
  float start=localFog?fogLimit:8.;
  if(!sky && range>start){
    float haze=1.-exp(-(range-start)*density);
    vec3 air=horizon*.66+sunset(lobe)+cloudSun(cameraWorld[3].xyz+ray*(range+(localFog?start:0.))*.5)*beam;
    color=mix(color,air,haze);
  }
  if(localFog){
    float transmission=sky?1.:exp(-density*max(0.,path-fogStart()));
    vec3 fog=upsample(sky?skyMarker:path,(1.-transmission)*diffuseAir(lobe));
    color=max(vec3(0.),fog+transmission*color);
  }
  if(night>0.){
    vec3 halo=texture2D(glow,vUv).rgb*.24;
    color+=night*halo;
    color*=1.+night*.55;
  }
  vec2 exposure=texelFetch(exposureRange,ivec2(0),0).rg;
  color*=.8+.51*mix(exposure.r,exposure.g,adaptation);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
