varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform mat4 inverseProjection,cameraWorld;
uniform vec3 sun,horizon,sunlight;
uniform float twilight,night,hazeDensity;
uniform sampler2D glow,exposureRange;
uniform float adaptation;
void main(){
  vec3 color=texture2D(radiance,vUv).rgb;
  float depth=texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r;
  vec4 view=inverseProjection*vec4(vec3(vUv,depth)*2.-1.,1.);
  vec3 p=view.xyz/view.w;
  if(p.z> -1250.){
    // Looking toward the sun, aerosol scatter veils the far bank first.
    vec3 ray=mat3(cameraWorld)*normalize(p);
    float mu=max(0.,dot(ray,sun));
    float lobe=pow(mu,8.);
    float depth=max(0.,length(p)-8.)*exp(-max(0.,ray.y)*3.);
    float haze=1.-exp(-depth*(hazeDensity+.00155*twilight)*(.48+lobe));
    vec3 air=horizon*.66+cloudSun(cameraWorld[3].xyz+ray*length(p)*.5)*sunlight*(.11+.013/(1.018-mu))*lobe;
    air+=vec3(.94,.31,.065)*twilight*lobe;
    color=mix(color,air,haze);
  }
  if(night>0.){
    vec3 halo=texture2D(glow,vUv).rgb*.24;
    color+=night*halo;
    color*=1.+night*.55;
  }
  vec2 range=texelFetch(exposureRange,ivec2(0),0).rg;
  color*=.8+.51*mix(range.r,range.g,adaptation);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
