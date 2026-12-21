float finishId=floor(vCourse.z+.5);
if(finishId==3.||finishId==7.){
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  vec3 r=reflect(ray,n);
  float fresnel=pow(1.-abs(dot(ray,n)),3.);
  float water=step(6.,finishId);
  // Project the reflected ray into the local capture for depth along the sidewalk.
  vec3 offset=vWorld-captureOrigin;
  float wobble=noiseAt(vCourse.xy*1.3)-.5;
  r=normalize(r+offset*.02*(1.-water));
  r.y+=mix(.016*wobble,.055*(noiseAt(vWorld.xz*vec2(2.,19.))-.5),water);
  vec3 reflected=textureLod(streetView,r,.45+water).rgb;
  float height=vWorld.y-clamp(.003*vWorld.z,-.36,.36);
  float blinds=smoothstep(.77,.86,fract(vCourse.y*10.))*step(4.,height);
  float slatLight=1.-smoothstep(.018,.062,fwidth(vCourse.y));
  float shade=step(.48,grain(floor(vWorld.xz*.06)+floor(height*.25)));
  outgoingLight+=vec3(.064,.047,.032)*blinds*shade*slatLight;
  outgoingLight=mix(outgoingLight,reflected*vec3(.69,.82,.89),.26+.39*fresnel);
}
