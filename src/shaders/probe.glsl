uniform vec3 captureOrigin,previousOrigin;
uniform samplerCube streetView,previousView;
uniform float reflectionBlend;
// The probe hangs this far above the pavement.
const float probeHeight=3.1;
// Alpha stores inverse depth along the face axis, zero for the sky. Step to
// the captured surface so each point sees its own part of the street. The
// broad mip follows walls and pavement but not the leaves and railings in
// front of them, which would tear the image. Treat the canopy overhead as a
// smooth layer because its gaps alternate between a few metres and the sky.
vec3 probeColor(samplerCube view,vec3 offset,vec3 ray,float lod){
  float along=dot(offset,ray), above=smoothstep(-.05,.3,ray.y);
  // Start at the pavement or a typical facade, close enough for one step.
  float reach=min(20.,max(.3,offset.y+probeHeight)/max(.01,-ray.y));
  vec3 aim=offset+ray*reach, side=abs(aim);
  float depth=clamp(textureLod(view,aim,5.+2.*above).a,.002,mix(1.,.07,above));
  float d=length(aim)/(max(side.x,max(side.y,side.z))*depth);
  reach=max(.3,sqrt(max(0.,along*along-dot(offset,offset)+d*d))-along);
  return textureLod(view,offset+ray*reach,lod).rgb;
}
// Curved panels squeeze the street into a few pixels. Widen the base
// roughness to at least one texel per pixel before sampling.
float probeLod(vec3 ray,float lod){
  return max(lod,log2(max(1.e-6,length(fwidth(ray)))*256.));
}
vec3 streetReflection(vec3 world,vec3 ray,float lod){
  vec3 current=probeColor(streetView,world-captureOrigin,ray,lod);
  if(reflectionBlend>=1.)return current;
  return mix(probeColor(previousView,world-previousOrigin,ray,lod),current,reflectionBlend);
}
// Brushed metal, moving water and distant panes blur away any parallax.
vec3 softReflection(vec3 ray,float lod){
  vec3 current=textureLod(streetView,ray,lod).rgb;
  if(reflectionBlend>=1.)return current;
  return mix(textureLod(previousView,ray,lod).rgb,current,reflectionBlend);
}
