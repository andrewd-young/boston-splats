uniform sampler2D growth;
uniform vec4 lawnGrid;
uniform sampler2D groundShade;
uniform float night,seconds;
uniform vec3 skyLow,skyHigh;
float pool=0.;
uniform vec2 shadeOrigin;
uniform vec3 captureOrigin;
uniform samplerCube streetView;
uniform sampler2D skyField;
uniform vec3 skyBounds;
uniform vec3 streetSun,streetBeam;
vec3 streetLight(vec3 world,vec3 n){
  vec2 facing=n.xz*vec2(1.,-1.);
  vec2 uv=(world.xz*vec2(1.,-1.)+facing*.85-skyBounds.xy)/skyBounds.z;
  // Both planes have the same footprint. A 30 m refresh leaves the
  // full 60 m lighting radius inside the filtered part of the atlas.
  float distanceXZ=length(world.xz-cameraPosition.xz);
  float weight=(1.-night)*(1.-smoothstep(39.,60.,distanceXZ));
  if(weight<=0.)return vec3(1.);
  uv.y*=.5;
  vec4 field=textureLod(skyField,uv,0.);
  vec4 moment=(textureLod(skyField,uv+vec2(0.,.5),0.)*255.-128.)/127.;
  float h=max(0.,world.y-clamp(.003*world.z,-.36,.36));
  float belowRoof=1.-smoothstep(0.,max(2.,field.a*40.),h);
  // Cosine response of vertical surfaces to the lateral sky and canopy.
  // Upward receivers retain the full overhead contribution.
  float wallView=clamp(1.+.87*dot(facing,moment.xy),.12,1.5)*belowRoof;
  float walls=min(1.,field.r*wallView);
  float crown=field.b*(1.-smoothstep(3.,12.,h));
  crown*=clamp(.72+.28*n.y+.64*dot(facing,moment.zw),.1,1.15);
  float pavement=(1.-smoothstep(0.,5.,h))*(1.-max(n.y,0.));
  // A wall across the street catches the sun when it faces back toward it.
  vec2 sunMap=streetSun.xz*vec2(1.,-1.);
  float lit=max(0.,-dot(moment.xy,sunMap))*(1.-.7*crown);
  vec3 reflected=mix(vec3(.092,.088,.08),vec3(.21,.084,.034),field.g/max(.004,field.r));
  vec3 bounce=walls*reflected*(1.+.42*lit*streetBeam)
             +vec3(.13,.096,.062)*pavement*(1.-.5*crown);
  // Green light survives passage through the crown more readily than blue.
  vec3 transmission=1.-vec3(.34,.245,.425)*crown;
  return mix(vec3(1.),(1.-.48*walls+bounce)*transmission,weight);
}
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
vec3 masonry(vec2 uv,vec3 baseColor) {
  vec2 unit = vec2(0.62, 0.285);
  vec2 p = uv / unit;
  vec2 pixel = max(fwidth(p), vec2(0.0001));
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 joint = vec2(
    jointAt(p.x, pixel.x, 0.009),
    jointAt(p.y, pixel.y, 0.014)
  );
  float fine = 1.0 - smoothstep(0.42, 1.3, max(pixel.x, pixel.y));
  float mortar = max(joint.x, joint.y) * fine;
  float kiln = (grain(floor(p)) - 0.5) * 0.23 * fine;
  float mottling = (noiseAt(uv * 3.2) - 0.5) * 0.15;
  float grit =
    (noiseAt(uv * 53.0) - 0.5) *
    (1.0 - smoothstep(0.004, 0.024, max(pixel.x * unit.x, pixel.y * unit.y)));
  vec3 clay = baseColor * (0.85 + kiln + mottling + 0.42 * grit);
  vec3 fill = mix(baseColor, vec3(0.36, 0.3, 0.24), 0.55);
  float lip = (smoothstep(.06,.16,fract(p.y))-smoothstep(.16,.28,fract(p.y)))*fine;
  float weather=noiseAt(uv*vec2(4.,.58));
  clay*=vec3(1.,.94+.16*weather,.86+.24*weather)*(1.+.23*lip);
  return mix(clay,fill,mortar*.68)*(.88+.22*weather);
}
uniform sampler2D letters,clay,clayNR,slab,slabNR,board,boardNR;
uniform sampler2DArray earth,earthNR;
const float tar=0., grass=1., sand=2., loam=3.;
vec2 metric,slope;
float patina=0.;
bool mapped=false;
float finishRough;
vec3 sampleFinish(sampler2D albedo,sampler2D nr,vec2 uv,float relief,float dry){
  metric=uv;
  mapped=true;
  vec3 data=texture2D(nr,uv).rgb;
  slope=(data.rg*2.-1.)*relief;
  finishRough=mix(dry,data.b,.43);
  return texture2D(albedo,uv).rgb;
}
vec3 soilFinish(float layer,vec2 uv,float relief,float dry){
  metric=uv;
  mapped=true;
  vec3 data=texture(earthNR,vec3(uv,layer)).rgb;
  slope=(data.rg*2.-1.)*relief;
  finishRough=mix(dry,data.b,.43);
  return texture(earth,vec3(uv,layer)).rgb;
}
// Keep tangent slopes and roughness in step with windblown grit.
vec3 deposit(vec3 base,vec2 p,float amount){
  vec3 uv=vec3(p/1.46,sand);
  vec3 data=texture(earthNR,uv).rgb;
  slope=mix(slope,(data.rg*2.-1.)*1.25,amount);
  finishRough=mix(finishRough,data.b,amount);
  return mix(base,texture(earth,uv).rgb,amount);
}
// Reconstruct the gradient of a height in metres in the pavement's X/north frame.
// Fade subpixel relief before it turns into moving highlights at grazing angles.
void pavementBump(vec2 p,float height){
  vec2 dx=dFdx(p),dy=dFdy(p);
  float det=dx.x*dy.y-dy.x*dx.y;
  vec2 gradient=vec2(dy.y,-dy.x)*dFdx(height)+vec2(-dx.y,dx.x)*dFdy(height);
  float fade=1.-smoothstep(.025,.19,max(length(dx),length(dy)));
  slope-=fade*clamp(gradient*sign(det)/max(abs(det),1.e-10),vec2(-.28),vec2(.28));
}
// Rotate the second aggregate sample and return its normals to the first frame.
vec3 resurface(vec3 base,vec2 p,float amount,vec3 tint){
  vec3 uv=vec3(vec2(p.y,-p.x)/1.37,tar);
  vec3 data=texture(earthNR,uv).rgb;
  vec2 relief=data.rg*2.-1.;
  slope=mix(slope,vec2(-relief.y,relief.x)*.93,amount);
  finishRough=mix(finishRough,mix(.94,data.b,.43),amount);
  return mix(base,texture(earth,uv).rgb*tint,amount);
}
#include <ground_skin>
vec3 surface(vec3 base,vec3 course,vec3 world){
 float kind=floor(course.z+.5);
 vec2 p=vec2(world.x,-world.z);
 float detail=1.-smoothstep(.018,.32,length(fwidth(p)));
 float patchiness=noiseAt(p*1.4)-.5;
 float age=noiseAt(p*.19)-.5;
 if(kind==38.){
   float footprint=length(fwidth(p));
   vec3 stones=base*(.88+.24*age+.55*patchiness);
   metric=p;
   mapped=true;
   slope=vec2(0.);
   finishRough=.93;
   gravel(stones,p,.103,1.,footprint);
   gravel(stones,p*.8+17.,.052,.85,footprint);
   return stones;
 }
 if(kind==40.)kind=16.;
 if(kind==36.)kind=20.;
 if(kind==30.||kind==31.)return base;
 if(kind==14.)return pow(texture2D(letters,course.xy*vec2(1.,.75)).rgb,vec3(2.2));
 if(kind==26.){
   vec2 weave=course.xy*235.;
   float filterWeight=1.-smoothstep(.12,.55,length(fwidth(weave)));
   float cloth=sin(weave.x*6.28)*sin(weave.y*6.28);
   return base*(.91+.13*cloth*filterWeight+.17*noiseAt(course.xy*7.));
 }
 if(kind==27.)return base;
 if(kind==32.){
   vec2 q=vec2(world.x+world.z,world.y)/vec2(.28,.19);
   vec2 pixel=max(fwidth(q),vec2(.0001));
   q.x+=.5*mod(floor(q.y),2.);
   float lap=jointAt(q.y,pixel.y,.064);
   float fine=1.-smoothstep(.46,1.5,max(pixel.x,pixel.y));
   return base*(.79+.14*age+.18*patchiness+fine*(.43*(grain(floor(q))-.5)-.52*lap-.31*jointAt(q.x,pixel.x,.026)));
 }
 if(kind==11.||(kind>=16.&&kind<=28.)){
   vec2 q=vec2(world.x+.72*world.z,world.y-.63*world.z);
   float nearby=1.-smoothstep(.0007,.009,length(fwidth(q)));
   float speck=noiseAt(q*690.)-.5;
   float stain=noiseAt(q*18.)-.5;
   float film=noiseAt(q*vec2(166.,54.))-.5;
   patina=stain*.64+nearby*(speck+film*.6);
   if(kind==21.||kind==25.){
     vec2 grid=course.xy*(kind==25.?vec2(4.,48.):vec2(1.,12.));
     vec2 q=abs((fract(grid)-.5)*vec2(2.,1.))-vec2(.915,.415);
     float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.067;
     float aa=max(.002,length(fwidth(grid)));
     vec3 ink=pow(texture2D(letters,course.xy*vec2(1.,.75)).rgb,vec3(2.2));
     float rim=1.-smoothstep(.003,.009+aa,abs(d+.024));
     return ink*(1.+.19*patina-.29*rim*(1.-smoothstep(.025,.14,aa)));
   }
   if(kind==20.){
     float grit=noiseAt(q*240.);
     float wear=.86+.17*noiseAt(q*3.)+.32*stain+.21*film+.39*(grit-.5)+.45*speck*nearby;
     return base*wear*(.76+.24*smoothstep(.0,.35,world.y-clamp(world.z*.003,-.36,.36)));
   }
   if(kind==23.||kind==28.){
     vec2 grainUV=vec2(q.x*6.,world.y*310.+q.y*55.);
     return base*(.66+.57*noiseAt(grainUV+noiseAt(q*12.)*3.)+.2*patina);
   }
   if(kind==16.||kind==17.||kind==24.)return base*(1.+.07*patina);
   float chip=smoothstep(.27,.46,speck+.33*stain)*nearby;
   return base*(1.+.44*patina)+vec3(.083,.075,.063)*chip;
 }
 if(kind==1.||kind==2.||kind==33.){
   float splash=smoothstep(.0,.94,world.y-clamp(world.z*.003,-.36,.36)+.24*patchiness);
   vec3 wall;
   if(kind==1.){
     vec3 brick=sampleFinish(clay,clayNR,course.xy/1.56,.72,.93);
     wall=base*(.42+brick*vec3(1.65,2.2,2.8))+vec3(.15,.14,.12)*smoothstep(.37,.68,brick.g);
   }else wall=masonry(course.xy,base);
   float runoff=noiseAt(course.xy*vec2(1.6,.21))-.5;
   wall=mix(wall,vec3(dot(wall,vec3(.299,.587,.114))),.18);
   return wall*mix(.48,1.,splash)*(.93+.28*runoff+.18*age);
 }
 float contact=1.;
 if((kind>=4.&&kind<=7.)||kind==9.||kind==10.||kind==13.||kind==29.||kind==39.){
   vec2 uv=(p-shadeOrigin)/128.;
   // The 64 m half extent still covers 33 m after a 30 m walk.
   float weight=1.-smoothstep(22.,33.,length(world.xz-cameraPosition.xz));
   vec2 field=textureLod(groundShade,uv+.5,0.).rg;
   contact=mix(1.,field.r,weight);
   pool=field.g*weight;
 }
 if(kind==29.){
   vec2 q=p/vec2(.24,.64);
   vec2 pixel=max(fwidth(q),vec2(.0001));
   q.y+=floor(grain(vec2(floor(q.x),4.))*4.)*.25;
   float seam=max(jointAt(q.x,pixel.x,.012),jointAt(q.y,pixel.y,.005));
   float variation=(grain(floor(q))-.5)*(1.-smoothstep(.48,1.4,max(pixel.x,pixel.y)));
   vec3 cement=sampleFinish(slab,slabNR,p/3.4,.56,.9);
   return contact*base*cement*vec3(1.91,2.26,2.84)*(.91+.86*variation-.53*seam+.14*age+.15*patchiness);
 }
 // The flat footprint under the raised path exposes soil at worn margins.
 if(kind==7. && course.x<0. && distance(cameraPosition,world)<54.)kind=15.;
 if(kind==7.){
   vec3 gravel=soilFinish(tar,p/1.52,1.65,.98);
   float grit=noiseAt(p*97.)-.5;
   float erosion=noiseAt(p*13.)-.5;
   float wear=noiseAt(p*4.7)+.6*erosion;
   float edge=course.x<0.?1.:course.x+.087*erosion+.056*grit;
   float shoulder=1.-smoothstep(.02,.29+.19*patchiness,edge);
   float soil=1.-smoothstep(.012,.084,edge+.078*(wear-.5));
   float bloom=smoothstep(.6,1.,wear+.55*patchiness+.3*age);
   // Broken hairline fractures along weathered areas, filtered at distance.
   float fault=noiseAt(p*1.1+erosion*.065+noiseAt(p*4.2)*.21)-.49;
   float aa=max(.002,fwidth(fault));
   float split=(1.-smoothstep(.002,.006+aa,abs(fault)))*min(1.,.009/aa);
   split*=smoothstep(.53,.8,noiseAt(p*.72)+.4*shoulder+.22*erosion);
   vec3 tarColor=gravel*vec3(.78,.94,1.12)*(1.+.39*age+.22*patchiness+.18*erosion+.52*grit*detail);
   tarColor+=vec3(.014,.013,.012)*bloom;
   tarColor*=1.-.34*shoulder+.22*shoulder*grit-.58*split;
   float debris=smoothstep(.28,.73,wear+.25*age);
   return deposit(tarColor,p,clamp(.88*soil+.62*shoulder*debris+.055*debris,0.,1.))*contact;
 }
 if(kind==4.||kind==39.){
   vec3 aggregate=soilFinish(tar,p/2.08,1.25,.98);
   float join=noiseAt(p*vec2(.75,.08)+.036*patchiness)-.64;
   float repair=smoothstep(-.02,.02,join);
   // Long patch edges fracture into finer, irregular fissures.
   float weather=noiseAt(p*.58+.14*patchiness);
   float fault=noiseAt(p*vec2(.95,.34)+.15*patchiness+.04*noiseAt(p*12.))-.51;
   float aa=max(.001,fwidth(fault));
   float split=(1.-smoothstep(.001,.004+aa,abs(fault)))*min(1.,.013/aa);
   float grit=noiseAt(p*112.)-.5;
   float wear=1.+.39*age+.26*patchiness-.21*repair+.43*detail*grit;
   wear-=.83*split*smoothstep(.32,.61,weather);
   float gritPatch=smoothstep(.59,.92,weather+.5*patchiness+.15*grit);
   float blend=clamp(.46+.72*age+.27*repair+.27*patchiness,.04,.96);
   vec3 asphalt=resurface(aggregate,p,blend,vec3(.92,.96,.98))*vec3(.43,.57,.77);
   float lip=1.-smoothstep(.0,.023,abs(join));
   float rut=smoothstep(.51,.89,weather+.31*patchiness);
   pavementBump(p,.012*patchiness+.006*repair-.004*lip-.019*rut-.003*split);
   if(kind==39.)asphalt=mix(asphalt,base,.78+.24*patchiness);
   return deposit(asphalt*wear,p,.17*gritPatch)*contact;
 }
 if(kind==5.){
   vec2 q=p/vec2(.104,.208);
   vec2 wear=vec2(noiseAt(p*18.),noiseAt(p.yx*29.))-.5;
   q+=.048*wear+.065*patchiness;
   vec2 aa=max(fwidth(q),vec2(.001));
   q.y+=mod(floor(q.x),2.)*.5;
   float chip=.7+.68*noiseAt(52.*p);
   vec2 joint=vec2(jointAt(q.x,aa.x,.033*chip),jointAt(q.y,aa.y,.018*chip));
   vec3 grit=soilFinish(tar,p/1.26,.68,.98);
   slope+=joint*sign(fract(q)-.5)*detail*.35;
   float fired=grain(floor(q))-.5;
   vec3 clayTint=base*vec3(.95+fired*.17,.98,1.02-fired*.17);
   vec3 brick=clayTint*(.41+grit*2.71+.48*age+.21*patchiness+detail*(.29*fired+.21*wear.x-.39*max(joint.x,joint.y)));
   pavementBump(p,.003*fired*detail+.007*patchiness);
   float sandInJoint=.29*detail*max(joint.x,joint.y);
   return contact*deposit(brick,p,sandInJoint+.16*smoothstep(.09,.54,patchiness-age));
 }
 if(kind==6.||kind==15.){
   vec2 habitat=texture2D(growth,(p-lawnGrid.xy)/lawnGrid.zw).rg;
   vec3 up=normalize(cross(dFdx(world),dFdy(world)));
   return groundColour(p,kind==15.,habitat,up)*contact;
 }
 if(kind==9.){
   // Upright slabs need a vertical texture axis and no projected pavement dirt.
   vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
   if(abs(normal.y)<.5){
     vec2 uv=vec2(abs(normal.x)>abs(normal.z)?world.z:world.x,world.y);
     vec3 castSlab=sampleFinish(slab,slabNR,uv/3.4,.56,.94);
     return base*(.61+castSlab*1.28+.08*noiseAt(uv*1.2));
   }
   vec3 cement=sampleFinish(slab,slabNR,p/3.4,1.,.95);
   float pores=noiseAt(p*83.)-.5;
   float stains=smoothstep(.21,.59,age-.54*patchiness+.21*pores);
   vec3 slabColor=cement*base*vec3(1.91,2.26,2.84)*(1.+.32*age+.14*patchiness+.17*detail*pores);
   float spall=smoothstep(.27,.52,patchiness+.22*age+.09*pores);
   slabColor=resurface(slabColor,p,.34*spall,base*vec3(1.33,1.52,1.78));
   pavementBump(p,.006*patchiness-.004*spall+.0007*pores*detail);
   return contact*deposit(slabColor,p,.46*stains);
 }
 if(kind==10.){
   vec3 timber=sampleFinish(board,boardNR,course.xy/2.,.96,.92)*base*vec3(4.,4.65,5.6);
   float bleach=noiseAt(course.xy*vec2(27.,1.6));
   return mix(timber,timber*.74+vec3(.072,.065,.058),bleach)*(.94+.32*age+.19*patchiness);
 }
 if(kind==13.){
   vec3 grit=soilFinish(tar,p/1.3,.9,.99);
   float depositMask=smoothstep(.04,.54,patchiness+.36*age);
   return deposit(base*(.59+.34*patchiness+grit*4.3),p,.57*depositMask)*contact;
 }
 if(kind==12.){vec2 pane=fract(course.xy/vec2(3.1,3.64));float glass=step(.16,pane.x)*step(.32,pane.y);return mix(base,vec3(.085,.12,.15),glass*.87);}
 if(kind==8.){
   vec2 bark=world.xz*vec2(46.,38.)+world.yy*vec2(1.7,1.2);
   float crack=noiseAt(bark+noiseAt(vec2(world.x+world.z,world.y)*6.)*1.6);
   float grain=noiseAt(bark*2.6+world.yy*12.);
   float flecks=noiseAt(bark*5.+world.yy*43.);
   return base*(.44+.48*smoothstep(.25,.62,crack)+.34*grain+.39*(flecks-.5)+.24*patchiness);
 }
 return base;
}
