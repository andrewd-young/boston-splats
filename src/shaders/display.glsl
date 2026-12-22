varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform vec2 resolution,detailRange;
uniform mat4 inverseProjection,cameraWorld;
uniform vec3 sun,horizon,sunlight;
uniform float twilight,night;
uniform sampler2D glow,exposureRange;
uniform float adaptation;
vec3 pointAt(vec2 pixel){
  pixel=clamp(pixel,vec2(.5),resolution-.5);
  float depth=texelFetch(depthMap,ivec2(pixel),0).r;
  // Symmetric perspective camera. Only the diagonal and depth terms vary.
  float w=inverseProjection[2].w*(depth*2.-1.)+inverseProjection[3].w;
  vec2 ray=(pixel*(2./resolution)-1.)*vec2(inverseProjection[0].x,inverseProjection[1].y);
  return vec3(ray,-1.)/w;
}
// Choose the nearer depth difference to avoid bridging silhouette edges.
vec3 tangentAt(vec3 p,vec2 axis){
  vec3 a=pointAt(gl_FragCoord.xy+axis)-p;
  vec3 b=p-pointAt(gl_FragCoord.xy-axis);
  return abs(a.z)<abs(b.z)?a:b;
}
float obstruction(vec3 p,vec3 n,vec2 offset){
  vec3 d=pointAt(gl_FragCoord.xy+round(offset))-p;
  float d2=dot(d,d);
  float elevation=max(0.,dot(n,d)*inversesqrt(d2+.000025)-.085);
  return elevation*max(0.,1.-d2*.65);
}
float visibility(vec3 p){
  if(p.z < -90.)return 1.;
  vec3 n=cross(tangentAt(p,vec2(1,0)),tangentAt(p,vec2(0,1)));
  n/=max(length(n),1e-12);
  // Keep the strongest horizon on each ray. A near ledge and the
  // wall behind it hide overlapping sky, so count them only once.
  float radius=min(96.,resolution.y*.96/-p.z);
  // Opposing rays use the same radii. A fixed basis avoids a new noise
  // pattern every time the same surface moves across a pixel boundary.
  vec2 dir=vec2(.980785,.19509);
  float blocked=0.;
  for(int i=0;i<8;i++){
    float t=fract(float(i)*.75+.125);
    float nearTap=obstruction(p,n,dir*(1.+radius*.14*t*t));
    float farTap=obstruction(p,n,dir*(1.+radius*(.16+.84*t*t)));
    blocked+=max(nearTap,farTap*.82);
    dir=mat2(.707107,.707107,-.707107,.707107)*dir;
  }
  return exp(-.31*blocked*(1.-smoothstep(36.,90.,-p.z)));
}
// Resolve alternating LOD samples in linear light. A single outlying
// pixel gets more help than a continuous edge. Leave near detail untouched.
vec3 resolveDetail(vec3 color,vec3 p){
  float range=length((mat3(cameraWorld)*p).xz);
  if(range<detailRange.x-2.)return color;
  vec2 texel=1./resolution;
  vec3 x0=texture2D(radiance,vUv-vec2(texel.x,0.)).rgb;
  vec3 x1=texture2D(radiance,vUv+vec2(texel.x,0.)).rgb;
  vec3 y0=texture2D(radiance,vUv-vec2(0.,texel.y)).rgb;
  vec3 y1=texture2D(radiance,vUv+vec2(0.,texel.y)).rgb;
  vec3 avg=(x0+x1+y0+y1)*.25;
  float contrast=length(color-avg);
  float edge=length(x0-x1)+length(y0-y1);
  float isolated=contrast/(contrast+edge+.003);
  float band=smoothstep(detailRange.x-2.,detailRange.x+6.,range)*
    (1.-smoothstep(detailRange.y-6.,detailRange.y+2.,range));
  return mix(color,avg,band*.27+isolated*.54);
}
void main(){
  vec3 color=texture2D(radiance,vUv).rgb;
  vec3 p=pointAt(gl_FragCoord.xy);
  color=resolveDetail(color,p)*visibility(p);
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
  vec2 range=texelFetch(exposureRange,ivec2(0),0).rg;
  color*=.8+.51*mix(range.r,range.g,adaptation);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
