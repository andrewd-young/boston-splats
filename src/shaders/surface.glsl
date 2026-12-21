uniform sampler2D groundShade;
uniform vec2 shadeOrigin;
uniform vec3 captureOrigin;
uniform samplerCube streetView;
float grain(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// A continuous, world-anchored grain avoids magnifying the map grid up close.
float noiseAt(vec2 p) {
  vec2 cell = floor(p);
  vec2 w = smoothstep(vec2(0), vec2(1), fract(p));
  return mix(
    mix(grain(cell), grain(cell + vec2(1, 0)), w.x),
    mix(grain(cell + vec2(0, 1)), grain(cell + 1.0), w.x),
    w.y
  );
}
float jointAt(float p, float footprint, float width) {
  float edge = min(fract(p), 1.0 - fract(p));
  return (clamp(edge + footprint * 0.5 + width, 0.0, footprint) -
    clamp(edge + footprint * 0.5 - width, 0.0, footprint)) /
  footprint;
}
vec3 masonry(vec2 uv, bool stone,vec3 baseColor) {
  vec2 unit = stone ? vec2(0.62, 0.285) : vec2(0.207, 0.066);
  vec2 p = uv / unit;
  vec2 pixel = max(fwidth(p), vec2(0.0001));
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 joint = vec2(
    jointAt(p.x, pixel.x, stone ? 0.009 : 0.022),
    jointAt(p.y, pixel.y, stone ? 0.014 : 0.066)
  );
  float fine = 1.0 - smoothstep(0.42, 1.3, max(pixel.x, pixel.y));
  float mortar = max(joint.x, joint.y) * fine;
  float kiln = (grain(floor(p)) - 0.5) * (stone ? 0.23 : 0.64) * fine;
  float mottling = (noiseAt(uv * 3.2) - 0.5) * 0.15;
  float grit =
    (noiseAt(uv * 53.0) - 0.5) *
    (1.0 - smoothstep(0.004, 0.024, max(pixel.x * unit.x, pixel.y * unit.y)));
  vec3 clay = baseColor * (0.85 + kiln + mottling + 0.42 * grit);
  vec3 fill = mix(baseColor, stone ? vec3(0.36, 0.3, 0.24) : vec3(0.48, 0.4, 0.31), 0.55);
  float lip = (smoothstep(.06,.16,fract(p.y))-smoothstep(.16,.28,fract(p.y)))*fine;
  float weather=noiseAt(uv*vec2(4.,.58));
  clay*=vec3(1.,.94+.16*weather,.86+.24*weather)*(1.+.23*lip);
  return mix(clay,fill,mortar*.68)*(.88+.22*weather);
}
vec3 surface(vec3 base,vec3 course,vec3 world){
 float kind=floor(course.z+.5);
 vec2 p=world.xz;
 float detail=1.-smoothstep(.018,.32,length(fwidth(p)));
 float grit=(grain(floor(p*360.))-.5)*(1.-smoothstep(.005,.026,length(fwidth(p))));
 float patchiness=noiseAt(p*1.4)-.5;
 if(kind==1.||kind==2.){
   float splash=smoothstep(.0,.94,world.y-clamp(world.z*.003,-.36,.36)+.24*patchiness);
   return masonry(course.xy,kind==2.,base)*mix(.54,1.,splash);
 }
 if(kind==4.||kind==5.||kind==6.){
   vec2 uv=(vec2(p.x,-p.y)-shadeOrigin)/128.;
   float weight=1.-smoothstep(.34,.49,max(abs(uv.x),abs(uv.y)));
   base*=mix(1.,textureLod(groundShade,uv+.5,1.).r,weight);
 }
 if(kind==4.)return base*(.64+.48*grit+.21*patchiness+.33*(noiseAt(p*.23)-.5)
    +.21*(noiseAt(p*44.)-.5)*detail+.14*(noiseAt(p*8.)-.5));
 if(kind==5.){
 vec2 q=p/vec2(.104,.208);
 vec2 aa=max(fwidth(q),vec2(.001));
 q.y+=mod(floor(q.x),2.)*.5;
 vec2 joint=vec2(jointAt(q.x,aa.x,.03),jointAt(q.y,aa.y,.017));
 float seam=max(joint.x,joint.y);
 float wear=noiseAt(p*vec2(.85,2.));
 vec3 paving=base*vec3(.91,1.,1.09)*(.64+.36*grit+.27*patchiness+.18*wear+detail*(.54*(grain(floor(q))-.5)-.44*seam+.18*(noiseAt(p*32.)-.5)));
 return paving;
 }
 if(kind==6.)return base*(.88+.53*patchiness+grit);
 if(kind==8.)return base*(.81+.51*noiseAt(world.xz*72.+world.yy*vec2(2.,3.)));
 if(kind==7.)return base*(.91+.5*noiseAt(p*vec2(1.,16.)));
 return base;
}
