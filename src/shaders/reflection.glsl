float finishId=floor(vCourse.z+.5);
if(finishId==3.||finishId==27.){
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  vec3 r=reflect(ray,n);
  float fresnel=pow(1.-abs(dot(ray,n)),3.);

  // Project the reflected ray into the local capture for depth along the sidewalk.
  vec3 offset=vWorld-captureOrigin;
  float wobble=noiseAt(vCourse.xy*1.3)-.5;
  r=normalize(r+offset*.016);
  r.y+=.008*wobble;
  vec3 reflected=textureLod(streetView,r,.65).rgb;
  float height=vWorld.y-clamp(.003*vWorld.z,-.36,.36);
  float blinds=smoothstep(.77,.86,fract(vCourse.y*10.))*step(4.,height);
  float slatLight=1.-smoothstep(.018,.062,fwidth(vCourse.y));
  float shade=step(.48,grain(floor(vWorld.xz*.06)+floor(height*.25)));
  outgoingLight+=vec3(.064,.047,.032)*blinds*shade*slatLight;
  if(finishId==27.){
    float fold=.78+.22*abs(n.z)+.09*noiseAt(vWorld.xy*38.);
    outgoingLight=outgoingLight*.62+vColor.rgb*.32*fold;
  }
  outgoingLight=mix(outgoingLight,reflected*vec3(.69,.82,.89),.16+.63*fresnel);
}
if(finishId==11.||finishId==16.||finishId==17.||finishId==19.||finishId==22.||finishId==24.){
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=inverseTransformDirection(normal,viewMatrix);
  float grazing=pow(1.-abs(dot(ray,n)),4.);
  vec3 r=reflect(ray,n);
  bool glazing=finishId==17.||finishId==24.;
  float gloss=glazing?1.65:finishId==16.?1.55:finishId==19.?2.5:3.9;
  vec3 light=textureLod(streetView,r,gloss+patina*.3).rgb;
  float strength=glazing?.19:finishId==19.?.38:finishId==16.?.078:.055;
  outgoingLight=mix(outgoingLight,light,strength+grazing*.46);
}
