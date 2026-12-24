uniform mat4 inverseProjection,cameraWorld,shadowMatrix;
uniform highp sampler2DShadow solidDepth;
uniform sampler2D resolved;
void main(){
  ivec2 size=textureSize(resolved,0);
  ivec2 pixel=min(ivec2(gl_FragCoord.xy)*cell+cell/2,size-1);
  vec2 vUv=(vec2(pixel)+.5)/vec2(size);
  vec3 view=vec3((2.*vUv-1.)*vec2(inverseProjection[0].x,inverseProjection[1].y),-1.);
  float depth=texelFetch(resolved,pixel,0).a;
  float range=min(fogLimit,depth*length(view));
  vec3 ray=mat3(cameraWorld)*normalize(view);
  float mu=max(0.,dot(ray,sun)),lobe=pow(mu,8.);
  const int steps=5;
  float stride=max(0.,range-fogStart())/float(steps);
  float decay=exp(-extinction(ray,lobe)*stride);
  // Fixed interleaved gradient noise keeps a stationary eye still.
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 stepWorld=ray*stride;
  vec3 p=cameraWorld[3].xyz+ray*fogStart()+stepWorld*jitter;
  vec3 uvz=(shadowMatrix*vec4(p,1.)).xyz;
  vec3 delta=mat3(shadowMatrix)*stepWorld;
  vec3 lit=vec3(0.);
  float transmission=1.;
  for(int i=0;i<steps;i++){
    vec3 edge=abs(uvz-.5);
    float fade=smoothstep(.39,.49,max(max(edge.x,edge.y),edge.z));
    float visible=mix(texture(solidDepth,uvz),1.,fade);
    lit+=transmission*visible*throughCrown(uvz.xy,p.y)*cloudSun(p);
    transmission*=decay;
    p+=stepWorld;
    uvz+=delta;
  }
  vec3 beam=forwardLight(mu,lobe)+.085*sunlight+sunset(lobe)*.8*directSun();
  vec3 scattered=beam*lit*(1.-decay);
  if(depth>=skyDepth){
    // Only the deficit relative to open air belongs on the sky.
    scattered-=beam*(1.-transmission);
    range=skyMarker;
  }else{
    scattered+=diffuseAir(lobe)*(1.-transmission);
  }
  gl_FragColor=vec4(scattered,range);
}
