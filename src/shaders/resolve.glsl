varying vec2 vUv;
uniform sampler2D radiance,depthMap;
uniform vec2 resolution,detailRange;
uniform mat4 inverseProjection,cameraWorld;
uniform sampler2D history;
uniform mat4 previousClip;
uniform bool valid;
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
// MSAA covers triangle edges but misses shading within a pane. Filter along
// high-contrast edges and suppress isolated samples in the LOD overlap.
vec3 resolveDetail(vec3 color,vec3 p,float ao){
  float range=length((mat3(cameraWorld)*p).xz);
  vec2 texel=1./resolution;
  vec3 x0=texture2D(radiance,vUv-vec2(texel.x,0.)).rgb;
  vec3 x1=texture2D(radiance,vUv+vec2(texel.x,0.)).rgb;
  vec3 y0=texture2D(radiance,vUv-vec2(0.,texel.y)).rgb;
  vec3 y1=texture2D(radiance,vUv+vec2(0.,texel.y)).rgb;
  vec3 avg=(x0+x1+y0+y1)*.25;
  vec3 luma=vec3(.2126,.7152,.0722);
  vec4 taps=vec4(dot(x0,luma),dot(x1,luma),dot(y0,luma),dot(y1,luma));
  float center=dot(color,luma);
  float high=max(center,max(max(taps.x,taps.y),max(taps.z,taps.w)));
  float low=min(center,min(min(taps.x,taps.y),min(taps.z,taps.w)));
  float contrast=(high-low)/(.025+high);

  vec2 gradient=taps.yw-taps.xz;
  float variation=abs(center-dot(taps,vec4(.25)));
  float isolated=variation/(variation+length(gradient)+.003);
  float band=smoothstep(detailRange.x-2.,detailRange.x+6.,range)*
    (1.-smoothstep(detailRange.y-6.,detailRange.y+2.,range));
  float strength=smoothstep(.10,.44,contrast);
  float farDetail=smoothstep(12.,detailRange.x,range);
  vec3 filtered=mix(color,avg,strength*(band*.32+isolated*mix(.26,.53,farDetail)));
  // Bilinear taps along the tangent preserve straight mullions and rooflines.
  if(length(gradient)>.12*high){
    vec2 offset=vec2(-gradient.y,gradient.x)*(.72/length(gradient))*texel;
    vec3 along=.5*(texture2D(radiance,vUv-offset).rgb+texture2D(radiance,vUv+offset).rgb);
    filtered=mix(filtered,along,.38*strength*(1.-band));
  }
  filtered*=ao;
  // Project this surface into the last frame. History alpha is positive
  // view depth in metres, interpolated with the same footprint as colour.
  if(!valid || -p.z>900.)return filtered;
  vec4 clip=previousClip*vec4(p,1.);
  if(clip.w<=0.)return filtered;
  vec2 uv=.5+.5*clip.xy/clip.w;
  if(any(greaterThan(abs(uv-.5),.5-.5*texel)))return filtered;
  float speed=length((uv-vUv)*resolution);
  if(speed<=.005)return filtered;
  vec4 past=texture2D(history,uv);
  float error=abs(past.a-clip.w)/clip.w;
  float confidence=1.-smoothstep(.004,.025,error);
  vec3 minimum=min(color,min(min(x0,x1),min(y0,y1)));
  vec3 maximum=max(color,max(max(x0,x1),max(y0,y1)));
  vec3 margin=.04*filtered+.001;
  vec3 bounded=clamp(past.rgb,minimum*ao-margin,maximum*ao+margin);
  // MSAA already covers silhouettes. Preserve fine stationary detail and
  // rely less on spatial smoothing where motion supplies new samples.
  confidence*=smoothstep(.005,.10,speed);
  // Keep spatial support across the dithered overlap. Reprojection alone
  // follows the wall, while its competing samples stay in screen space.
  float restore=mix(.62,.32,smoothstep(75.,180.,range))*(1.-.75*band);
  filtered=mix(filtered,color*ao,restore*confidence);
  float weight=mix(.54+.12*band,.14,smoothstep(2.,12.,speed));
  return mix(filtered,bounded,confidence*weight);
}
void main(){
  vec3 p=pointAt(gl_FragCoord.xy);
  // Alpha is zero in rooms. Their solved light already darkens the corners, so
  // keep only a trace of contact shading there.
  vec4 color=texture2D(radiance,vUv);
  float ao=pow(visibility(p),mix(.15,1.,color.a));
  gl_FragColor=vec4(resolveDetail(color.rgb,p,ao),-p.z);
}
