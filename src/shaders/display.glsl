varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform vec2 resolution;
uniform mat4 inverseProjection,cameraWorld;
uniform vec3 sun,horizon,sunlight;
uniform float twilight,night;
uniform sampler2D glow;
vec3 pointAt(vec2 pixel){
  vec2 uv=clamp(pixel,vec2(.5),resolution-.5)/resolution;
  float depth=texture2D(depthMap,uv).r;
  vec4 p=inverseProjection*vec4(vec3(uv,depth)*2.-1.,1.);
  return p.xyz/p.w;
}
// Choose the nearer depth difference to avoid bridging silhouette edges.
vec3 tangentAt(vec3 p,vec2 axis){
  vec3 a=pointAt(gl_FragCoord.xy+axis)-p;
  vec3 b=p-pointAt(gl_FragCoord.xy-axis);
  return abs(a.z)<abs(b.z)?a:b;
}
float visibility(vec3 p){
  if(p.z < -90.)return 1.;
  vec3 n=cross(tangentAt(p,vec2(1,0)),tangentAt(p,vec2(0,1)));
  n/=max(length(n),1e-12);
  // Rotate a spiral per pixel and concentrate samples near the contact point.
  float radius=min(96.,resolution.y*.96/-p.z);
  float phase=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec2 dir=vec2(cos(phase),sin(phase));
  float blocked=0.;
  for(int i=0;i<20;i++){
    float t=(float(i)+.5)*.05;
    vec3 delta=pointAt(gl_FragCoord.xy+round(dir*(1.+radius*t*t)))-p;
    float d2=dot(delta,delta);
    blocked+=max(0.,dot(n,delta)*inversesqrt(d2+.000025)-.085)*max(0.,1.-d2*.65);
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  return exp(-.165*blocked*(1.-smoothstep(36.,90.,-p.z)));
}
void main(){
  vec3 color=texture2D(radiance,vUv).rgb;
  vec3 p=pointAt(gl_FragCoord.xy);
  color*=visibility(p);
  if(p.z> -1250.){
    // Looking toward the sun, aerosol scatter veils the far bank first.
    vec3 ray=mat3(cameraWorld)*normalize(p);
    float mu=max(0.,dot(ray,sun));
    float lobe=pow(mu,8.);
    float depth=max(0.,length(p)-8.)*exp(-max(0.,ray.y)*3.);
    float haze=1.-exp(-depth*(.00036+.00155*twilight)*(.48+lobe));
    vec3 air=horizon*.66+sunlight*(.11+.013/(1.018-mu))*lobe;
    air+=vec3(.94,.31,.065)*twilight*lobe;
    color=mix(color,air,haze);
  }
  if(night>0.){
    vec3 halo=texture2D(glow,vUv).rgb*.24;
    color+=night*halo;
    color*=1.+night*.55;
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
