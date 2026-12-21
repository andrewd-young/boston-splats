uniform sampler2D growth;
uniform vec4 lawnGrid;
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
uniform sampler2D letters,tar,tarNR,clay,clayNR,lawn,lawnNR,slab,slabNR,board,boardNR;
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
vec3 surface(vec3 base,vec3 course,vec3 world){
 float kind=floor(course.z+.5);
 vec2 p=vec2(world.x,-world.z);
 float detail=1.-smoothstep(.018,.32,length(fwidth(p)));
 float patchiness=noiseAt(p*1.4)-.5;
 float age=noiseAt(p*.19)-.5;
 if(kind==14.)return pow(texture2D(letters,course.xy).rgb,vec3(2.2));
 if(kind==26.){
   vec2 weave=course.xy*235.;
   float filterWeight=1.-smoothstep(.12,.55,length(fwidth(weave)));
   float cloth=sin(weave.x*6.28)*sin(weave.y*6.28);
   return base*(.91+.13*cloth*filterWeight+.17*noiseAt(course.xy*7.));
 }
 if(kind==27.)return base;
 if(kind==11.||kind>=16.){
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
     vec3 ink=pow(texture2D(letters,course.xy).rgb,vec3(2.2));
     float rim=1.-smoothstep(.003,.009+aa,abs(d+.024));
     return ink*(1.+.19*patina-.29*rim*(1.-smoothstep(.025,.14,aa)));
   }
   if(kind==20.){
     float grit=noiseAt(q*240.);
     float wear=.86+.17*noiseAt(q*3.)+.32*stain+.21*film+.39*(grit-.5)+.45*speck*nearby;
     return base*wear*(.76+.24*smoothstep(.0,.35,world.y-clamp(world.z*.003,-.36,.36)));
   }
   if(kind==23.){
     vec2 grainUV=vec2(q.x*6.,world.y*310.+q.y*55.);
     return base*(.66+.57*noiseAt(grainUV+noiseAt(q*12.)*3.)+.2*patina);
   }
   if(kind==16.||kind==17.||kind==24.)return base*(1.+.07*patina);
   float chip=smoothstep(.27,.46,speck+.33*stain)*nearby;
   return base*(1.+.44*patina)+vec3(.083,.075,.063)*chip;
 }
 if(kind==1.||kind==2.){
   float splash=smoothstep(.0,.94,world.y-clamp(world.z*.003,-.36,.36)+.24*patchiness);
   vec3 wall;
   if(kind==1.){
     vec3 brick=sampleFinish(clay,clayNR,course.xy/1.56,.72,.93);
     wall=base*(.42+brick*vec3(1.65,2.2,2.8))+vec3(.15,.14,.12)*smoothstep(.37,.68,brick.g);
   }else wall=masonry(course.xy,base);
   return wall*mix(.48,1.,splash);
 }
 float contact=1.;
 if((kind>=4.&&kind<=7.)||kind==9.){
   vec2 uv=(p-shadeOrigin)/128.;
   float weight=1.-smoothstep(.34,.49,max(abs(uv.x),abs(uv.y)));
   contact=mix(1.,textureLod(groundShade,uv+.5,0.).r,weight);
 }
 // The flat footprint under the raised path exposes soil at worn margins.
 if(kind==7. && course.x<0. && distance(cameraPosition,world)<54.)kind=15.;
 if(kind==7.){
   vec3 gravel=sampleFinish(tar,tarNR,p/1.52,1.65,.98);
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
   vec3 dust=(vec3(.04,.022,.011)+gravel*vec3(.76,.46,.25))*(.7+.52*erosion+.57*grit);
   return mix(tarColor,dust,soil*.78)*contact;
 }
 if(kind==4.){
   vec3 aggregate=sampleFinish(tar,tarNR,p/2.08,1.25,.98);
   float repair=smoothstep(.63,.66,noiseAt(p*vec2(.75,.08)));
   return aggregate*vec3(.54,.69,.86)*contact*(1.+.26*age+.15*patchiness-.18*repair);
 }
 if(kind==5.){
   vec2 q=p/vec2(.104,.208);
   vec2 wear=vec2(noiseAt(p*18.),noiseAt(p.yx*29.))-.5;
   q+=.048*wear+.065*patchiness;
   vec2 aa=max(fwidth(q),vec2(.001));
   q.y+=mod(floor(q.x),2.)*.5;
   float chip=.7+.68*noiseAt(52.*p);
   vec2 joint=vec2(jointAt(q.x,aa.x,.033*chip),jointAt(q.y,aa.y,.018*chip));
   vec3 grit=sampleFinish(tar,tarNR,p/1.26,.68,.98);
   slope+=joint*sign(fract(q)-.5)*detail*.35;
   float fired=grain(floor(q))-.5;
   vec3 clayTint=base*vec3(.95+fired*.17,.98,1.02-fired*.17);
   return clayTint*contact*(.42+grit*3.55+.33*age+.23*patchiness+detail*(.38*fired+.21*wear.x-.39*max(joint.x,joint.y)));
 }
 if(kind==6.||kind==15.){
   float density=texture2D(growth,(p-lawnGrid.xy)/lawnGrid.zw).r;
   float breakup=noiseAt(p*5.3)*.22+noiseAt(p*17.4)*.17+noiseAt(p*38.)*.13;
   float grassMix=kind==15.?0.:smoothstep(.43,.71,density+1.4*(breakup-.26));
   vec3 grit=texture2D(tar,p*.87).rgb;
   vec3 dirt=(vec3(.042,.026,.014)+grit*vec3(.94,.55,.31))*(.35+breakup*2.05+.52*age+.42*patchiness);
   float gravel=noiseAt(p*72.)*.68+noiseAt(p*125.)*.32;
   dirt*=1.+detail*(.65*(gravel-.5)+.78*smoothstep(.75,.88,gravel));
   dirt+=vec3(.035,.026,.017)*smoothstep(.42,.88,noiseAt(p*8.));
   vec3 turf=sampleFinish(lawn,lawnNR,p/2.,.65,1.);
   vec3 dry=mix(vec3(1.04,1.04,.85),vec3(2.1,1.2,.83),smoothstep(.24,.6,1.-density));
   slope=mix((texture2D(tarNR,p*.87).rg*2.-1.)*.92,slope,grassMix);
   return mix(dirt,turf*dry*(.91+age*.74+.26*patchiness),grassMix)*contact;

 }
 if(kind==9.){
   vec3 cement=sampleFinish(slab,slabNR,p/3.4,1.,.95);
   return cement*base*vec3(2.,2.32,2.78)*contact*(1.+.18*age);
 }
 if(kind==10.)return sampleFinish(board,boardNR,course.xy/2.,.83,.92)*base*vec3(4.,4.65,5.6);
 if(kind==13.)return base*(.62+.34*patchiness+sampleFinish(tar,tarNR,p/1.3,.9,.99)*4.3);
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
