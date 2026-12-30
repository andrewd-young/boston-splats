uniform sampler2D growth,roadPaint,roadSymbols;
uniform vec4 lawnGrid;
uniform highp sampler2D gradeMap;
uniform vec3 pageGrid;
vec3 habitatAt(vec2 p){
 vec2 pixel=(p-lawnGrid.xy)/lawnGrid.z;
 float size=lawnGrid.w;
 ivec2 cell=ivec2(floor(pixel/size));
 if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(pageGrid.xy))))return vec3(0.,.502,0.);
 int index=cell.y*int(pageGrid.x)+cell.x;
 int width=textureSize(gradeMap,0).x;
 float page=texelFetch(gradeMap,ivec2(index%width,int(pageGrid.z)+index/width),0).r;
 if(page==0.)return vec3(0.,.502,0.);
 float side=float(textureSize(growth,0).x);
 float across=side/(size+1.);
 vec2 origin=vec2(mod(page,across),floor(page/across))*(size+1.);
 vec2 channels=texture2D(growth,(origin+mod(pixel,size)+.5)/side).rg;
 return vec3(max(0.,1.-channels.r*1.5),channels.g,smoothstep(.67,.98,channels.r));
}
uniform sampler2D groundShade;
uniform float night,seconds;
uniform vec3 skyLow,skyHigh;
float pool=0.;
uniform vec2 shadeOrigin;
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
  float h=max(0.,world.y-vGrade);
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
uniform sampler2D letters;
uniform sampler2DArray earth,earthNR;
const float tar=0., grass=1., sand=2., loam=3.;
const float paleClay=4., redClay=5., wornClay=6., brickWalk=7., castStone=8.;
const float aggregate=9., oxidizedSteel=10., boards=11.;
const float pebbles=13., rockySoil=14., slab=15., hessian=18.;
const float slates=19., bitumen=20.;
vec2 metric,slope;
float patina=0.;
bool mapped=false;
float finishRough;
// Reconstruct OpenGL normal Z before scaling. Limit the steepest texels.
vec2 normalSlope(vec2 encoded){
  vec2 xy=encoded*2.-1.;
  return xy*inversesqrt(max(.25,1.-dot(xy,xy)));
}
vec3 layerSample(float layer,vec2 uv,float relief,out float rough){
  metric=uv;
  mapped=true;
  vec3 data=texture(earthNR,vec3(uv,layer)).rgb;
  slope=normalSlope(data.rg)*relief;
  rough=data.b;
  return texture(earth,vec3(uv,layer)).rgb;
}
vec3 layerFinish(float layer,vec2 uv,float relief,float dry){
  float rough;
  vec3 color=layerSample(layer,uv,relief,rough);
  finishRough=mix(dry,rough,.43);
  return color;
}
// Intersect a shallow height field in metres. Keep derivatives on the
// original face so the lip of a joint never pulls in a blurry mip.
uniform sampler2D reliefMap;
vec3 reliefFinish(float layer,vec2 metres,vec2 repeatSize,vec3 channel){
  vec2 uv=metres/repeatSize;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  // Keep subpixel changes in position precise even far from the map origin.
  vec3 n=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
  vec3 view=normalize(vViewPosition)*getTangentFrame(-vViewPosition,n,metres);
  bool ballast=layer==aggregate;
  float nearWeight=1.-smoothstep(.003,ballast?.036:.022,length(fwidth(metres)));
  float depth=0.;
  if(nearWeight>.001){
    vec2 stepUV=-view.xy/max(.23,view.z)*((ballast?.052:.012)*nearWeight)/repeatSize;
    float previous=0.;
    // Use the coarser footprint for height probes. Reserve anisotropic
    // filtering for the final gravel normal and colour.
    float lod=log2(max(length(dx),length(dy))*float(textureSize(earthNR,0).x));
    for(int i=0;i<=5;i++){
      float z=float(i)*.2;
      vec2 q=uv+stepUV*z;
      float height=ballast?textureLod(earthNR,vec3(q,layer),lod).b:
                           dot(textureGrad(reliefMap,q,dx,dy).rgb,channel);
      float gap=1.-height-z;
      if(gap<=0.){
        depth=z-.2*(-gap)/max(.0001,previous-gap);
        break;
      }
      previous=gap;
    }
    uv+=depth*stepUV;
  }
  metric=metres;
  mapped=true;
  vec3 data=textureGrad(earthNR,vec3(uv,layer),dx,dy).rgb;
  slope=normalSlope(data.rg)*(ballast?1.05:1.32);
  // Gravel stores height in B. Keep the dry stone matte at every mip.
  finishRough=ballast?.95:mix(.92,data.b,.43);
  return textureGrad(earth,vec3(uv,layer),dx,dy).rgb*(1.-.32*depth*nearWeight);
}
vec3 masonry(vec2 uv,vec3 baseColor) {
  vec3 mineral=layerFinish(castStone,uv/1.6,1.24,.89);
  baseColor*=.6+.4*mineral.g*4.35;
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
  // Bevel the two sides of each bed and head joint in the wall frame.
  vec2 edge=(fract(p+.5)-.5)*unit;
  vec2 bevel=1.-smoothstep(vec2(.002),vec2(.011),abs(edge));
  slope-=.42*sign(edge)*bevel*(1.-smoothstep(.006,.03,pixel*unit));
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
// Keep tangent slopes and roughness in step with windblown grit.
vec3 deposit(vec3 base,vec2 p,float amount){
  vec3 uv=vec3(p/1.46,sand);
  vec3 data=texture(earthNR,uv).rgb;
  slope=mix(slope,normalSlope(data.rg)*1.25,amount);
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
  vec2 relief=normalSlope(data.rg);
  slope=mix(slope,vec2(-relief.y,relief.x)*.93,amount);
  finishRough=mix(finishRough,mix(.94,data.b,.43),amount);
  return mix(base,texture(earth,uv).rgb*tint,amount);
}
// Pick three overlapping pieces of the scan on a skew grid. Adjacent
// triangles agree on both shared samples. Differentiate before offsetting
// so the mip level stays continuous across the triangle boundaries.
vec3 looseFinish(float layer,vec2 uv,float strength,float dry){
  vec2 grid=vec2(uv.x-.57735*uv.y,1.1547*uv.y)*1.65;
  vec2 cell=floor(grid),f=fract(grid);
  float side=1.;
  if(f.x+f.y>1.){cell+=1.;f=1.-f;side=-1.;}
  vec3 w=vec3(1.-f.x-f.y,f);
  w*=w;
  w/=dot(w,vec3(1.));
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec3 colour=vec3(0.),data=vec3(0.);
  for(int i=0;i<3;i++){
    vec2 id=cell+side*vec2(i==1,i==2);
    vec3 sampleUV=vec3(uv+vec2(grain(id),grain(id+37.)),layer);
    colour+=w[i]*textureGrad(earth,sampleUV,dx,dy).rgb;
    data+=w[i]*textureGrad(earthNR,sampleUV,dx,dy).rgb;
  }
  mapped=true;
  slope=normalSlope(data.rg)*strength;
  finishRough=mix(dry,data.b,.43);
  return colour;
}
// Crushed stone in metres. Blend the three pieces by height so whole stones
// cover their neighbors, then march the same heights for parallax.
vec3 crushedStone(vec2 metres,out float height){
  const float repeat=2.1;
  vec2 uv=metres/repeat;
  vec2 grid=vec2(uv.x-.57735*uv.y,1.1547*uv.y)*1.65;
  vec2 cell=floor(grid),f=fract(grid);
  float side=1.;
  if(f.x+f.y>1.){cell+=1.;f=1.-f;side=-1.;}
  vec3 w=vec3(1.-f.x-f.y,f);
  w*=w*w;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec2 at[3];
  for(int i=0;i<3;i++){
    vec2 id=cell+side*vec2(i==1,i==2);
    at[i]=uv+vec2(grain(id),grain(id+37.));
  }
  vec3 n=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
  vec3 view=normalize(vViewPosition)*getTangentFrame(-vViewPosition,n,metres);
  float nearWeight=1.-smoothstep(.003,.02,length(fwidth(metres)));
  float lod=log2(max(length(dx),length(dy))*float(textureSize(earthNR,0).x));
  vec2 stepUV=-view.xy/max(.27,view.z)*.036*nearWeight/repeat;
  vec2 shift=vec2(0.);
  if(nearWeight>.001){
    float previous=0.;
    for(int i=0;i<=5;i++){
      float z=float(i)*.2;
      vec3 h;
      for(int j=0;j<3;j++)h[j]=textureLod(earthNR,vec3(at[j]+stepUV*z,pebbles),lod).b;
      vec3 k=w*exp2(9.*h);
      float gap=1.-dot(k,h)/dot(k,vec3(1.))-z;
      if(gap<=0.){
        shift=(z+.2*gap/max(.0001,previous-gap))*stepUV;
        break;
      }
      previous=gap;
    }
  }
  vec3 colours[3],data[3];
  vec3 h;
  for(int i=0;i<3;i++){
    colours[i]=textureGrad(earth,vec3(at[i]+shift,pebbles),dx,dy).rgb;
    data[i]=textureGrad(earthNR,vec3(at[i]+shift,pebbles),dx,dy).rgb;
    h[i]=data[i].b;
  }
  vec3 k=w*exp2(9.*h);
  k/=dot(k,vec3(1.));
  height=dot(k,h);
  mapped=true;
  metric=metres;
  slope=normalSlope(k.x*data[0].rg+k.y*data[1].rg+k.z*data[2].rg)*1.6;
  finishRough=.95;
  // Little sky reaches the gaps between stones.
  float cavity=mix(.86,.2+.86*smoothstep(.12,.66,height),nearWeight);
  return (k.x*colours[0]+k.y*colours[1]+k.z*colours[2])*cavity;
}
#include <ground_skin>
vec3 groundBase(vec3 base,vec3 course,vec3 world,float contact,float verge){
 float kind=floor(course.z+.5);
 vec2 p=vec2(world.x,-world.z);
 float detail=1.-smoothstep(.018,.32,length(fwidth(p)));
 float patchiness=noiseAt(p*1.4)-.5;
 float age=noiseAt(p*.19)-.5;
 if(kind==54.){
   // Fine rubber granules, without the road crack or concrete slab patterns.
   vec3 granules=layerFinish(tar,p/.82,.72,.98);
   return contact*base*(.67+.76*granules.g+.08*patchiness);
 }
 if(kind==50.||kind==51.||kind==53.)return contact*pitchColour(course.xy,kind==51.,kind==53.);
 if(kind==29.){
   vec2 q=p/vec2(.24,.64);
   vec2 pixel=max(fwidth(q),vec2(.0001));
   q.y+=floor(grain(vec2(floor(q.x),4.))*4.)*.25;
   float seam=max(jointAt(q.x,pixel.x,.012),jointAt(q.y,pixel.y,.005));
   float variation=(grain(floor(q))-.5)*(1.-smoothstep(.48,1.4,max(pixel.x,pixel.y)));
   vec3 cement=layerFinish(slab,p/slabRepeat,.56,.9);
   vec3 paving=base*cement*vec3(1.91,2.26,2.84)*(.91+.86*variation-.53*seam+.14*age+.15*patchiness);
   return contact*mix(paving,vec3(.09,.073,.037),verge*(.26+.38*seam));
 }
 // The flat footprint stays asphalt at hard joins. The raised mesh carries soft shoulders.
 if(kind==7.){
   vec3 gravel=layerFinish(tar,p/1.52,1.65,.98);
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
   return contact*deposit(tarColor,p,clamp(.88*soil+.62*shoulder*debris+.055*debris,0.,1.));
 }
 if(kind==4.||kind==39.||(kind>=47.&&kind<=49.)){
   vec3 aggregate=layerFinish(tar,p/tarRepeat,1.25,.98);
   float join=noiseAt(p*vec2(.75,.08)+.036*patchiness)-.64;
   float repair=smoothstep(-.02,.02,join);
   // Long patch edges fracture into finer, irregular fissures.
   float weather=noiseAt(p*.58+.14*patchiness);
   float fault=noiseAt(p*vec2(.95,.34)+.15*patchiness+.04*noiseAt(p*12.))-.51;
   float aa=max(.001,fwidth(fault));
   float split=(1.-smoothstep(.001,.004+aa,abs(fault)))*min(1.,.013/aa);
   float grit=noiseAt(p*112.)-.5;
   float wear=1.+.43*age+.34*patchiness-.28*repair+.43*detail*grit;
   wear-=(kind==39.?.16:.83)*split*smoothstep(.32,.61,weather);
   float gritPatch=smoothstep(.59,.92,weather+.5*patchiness+.15*grit);
   float blend=clamp(.46+.72*age+.27*repair+.27*patchiness,.04,.96);
   vec3 asphalt=resurface(aggregate,p,blend,vec3(.92,.96,.98))*vec3(.62,.71,.845);
   float lip=1.-smoothstep(.0,.023,abs(join));
   float rut=smoothstep(.51,.89,weather+.31*patchiness);
   pavementBump(p,.012*patchiness+.006*repair-.004*lip-.019*rut-.003*split);
   if(kind==39.)asphalt=mix(asphalt,base,.78+.24*patchiness);
   if(kind==49.)asphalt=mix(asphalt,vec3(.314,.076,.06),.78+.24*patchiness);
   vec3 pavement=deposit(asphalt*wear,p,.17*gritPatch);
   if(kind>=47.){
     // Let aggregate and cracks continue through the pigment. Keep wear
     // anchored to the pavement even when a lane changes direction.
     float worn=smoothstep(.29,.83,weather+.48*age+.25*patchiness);
     float coverage;
     if(kind==47.){
       vec3 mask=texture2D(roadPaint,course.xy).rgb;
       coverage=mix(mix(mask.r,mask.g,min(1.,2.*worn)),mask.b,max(0.,2.*worn-1.));
     }else{
       coverage=texture2D(roadSymbols,course.xy).r*(1.-.18*worn);
     }
     coverage*=1.-.85*split*smoothstep(.32,.61,weather);
     float tooth=clamp(.72+1.4*asphalt.g+.32*grit*detail+.14*patchiness,.4,1.);
     pavement=mix(pavement,base*tooth,coverage);
   }
   return contact*pavement;
 }
 if(kind==5.){
   vec3 clay=layerFinish(brickWalk,p/vec2(6.64,3.32),1.32,.94);
   metric=p;
   vec3 brick=clay*base*vec3(3.95,6.85,9.2)*(1.+.31*age+.19*patchiness);
   brick=mix(brick,vec3(dot(brick,vec3(.3,.59,.11))),.16);
   pavementBump(p,.007*patchiness);
   return contact*deposit(brick,p,.46*verge+.16*smoothstep(.09,.54,patchiness-age));
 }
 if(kind==6.||kind==15.){
   vec3 habitat=habitatAt(p);
   vec3 up=normalize(cross(dFdx(world),dFdy(world)));
   return groundColour(p,kind==15.,habitat,up,verge)*contact;
 }
 if(kind==9.){
   // Upright slabs need a vertical texture axis and no projected pavement dirt.
   vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
   if(abs(normal.y)<.5){
     vec2 uv=vec2(abs(normal.x)>abs(normal.z)?world.z:world.x,world.y);
     vec3 castSlab=layerFinish(castStone,uv/1.65,1.32,.94);
     float h=world.y-vGrade;
     float damp=1.-smoothstep(.0,.28+.19*patchiness,h);
     return base*(.61+castSlab*1.28+.08*noiseAt(uv*1.2))*(1.-damp*vec3(.39,.32,.28));
   }
   vec3 cement=layerFinish(slab,p/slabRepeat,1.,.95);
   float pores=noiseAt(p*83.)-.5;
   float stains=smoothstep(.21,.59,age-.54*patchiness+.21*pores);
   vec3 slabColor=cement*base*vec3(1.91,2.26,2.84)*(1.+.32*age+.14*patchiness+.17*detail*pores);
   float spall=smoothstep(.27,.52,patchiness+.22*age+.09*pores);
   slabColor=resurface(slabColor,p,.34*spall,base*vec3(1.33,1.52,1.78));
   pavementBump(p,.006*patchiness-.004*spall+.0007*pores*detail);
   return contact*deposit(slabColor,p,.42*verge+.46*stains);
 }
 if(kind==10.){
   vec3 timber=layerFinish(boards,course.xy/2.,1.18,.92)*base*vec3(4.,4.65,5.6);
   float bleach=noiseAt(course.xy*vec2(27.,1.6));
   return mix(timber,timber*.74+vec3(.072,.065,.058),bleach)*(.94+.32*age+.19*patchiness);
 }
 if(kind==13.){
   vec3 grit=layerFinish(tar,p/1.3,.9,.99);
   float depositMask=smoothstep(.04,.54,patchiness+.36*age);
   return deposit(base*(.59+.34*patchiness+grit*4.3),p,.57*depositMask)*contact;
 }
 if(kind==8.){
   vec2 bark=world.xz*vec2(46.,38.)+world.yy*vec2(1.7,1.2);
   float crack=noiseAt(bark+noiseAt(vec2(world.x+world.z,world.y)*6.)*1.6);
   float grain=noiseAt(bark*2.6+world.yy*12.);
   float flecks=noiseAt(bark*5.+world.yy*43.);
   return base*(.44+.48*smoothstep(.25,.62,crack)+.34*grain+.39*(flecks-.5)+.24*patchiness);
 }
 return base;
}
vec3 surface(vec3 base,vec3 course,vec3 world){
 float kind=floor(course.z+.5);
 vec2 p=vec2(world.x,-world.z);
 float detail=1.-smoothstep(.018,.32,length(fwidth(p)));
 float patchiness=noiseAt(p*1.4)-.5;
 float age=noiseAt(p*.19)-.5;
 if(kind==52.){
   // Truncated domes on a matte cast plate. Filter both the shoulder
   // and the joint shadow before the grid drops below pixel resolution.
   metric=course.xy;
   mapped=true;
   vec2 cell=metric*10., q=fract(cell)-.5;
   float radius=length(q), footprint=length(fwidth(cell));
   float fade=1.-smoothstep(.18,.88,footprint);
   float shoulder=smoothstep(.074,.15,radius)*(1.-smoothstep(.18,.24,radius));
   slope=q*(fade*.70*shoulder/max(.01,radius));
   finishRough=.84+.11*patchiness;
   vec2 fw=max(fwidth(metric),vec2(.0001));
   float seam=max(jointAt(metric.x,fw.x,.003),jointAt(metric.y,fw.y,.003));
   float ring=smoothstep(.16,.23,radius)*(1.-smoothstep(.23,.32,radius));
   return base*(.93+.14*patchiness+.08*age-.43*seam+fade*(.12-.12*smoothstep(.1,.2,radius)-.36*ring));
 }
 if(kind==38.){
   vec3 stones=reliefFinish(aggregate,p,vec2(3.15),vec3(0.));
   // Contact at timber edges and iron dust under the two running lines.
   float track=abs(abs(course.y)-1.96);
   float end=abs(mod(course.x+.23,.67)-.335);
   float shadow=(1.-smoothstep(.105,.19,end))*(1.-smoothstep(1.33,1.42,track));
   float dust=1.-smoothstep(.07,.48,abs(track-.7175));
   stones*=mix(vec3(1.),vec3(.81,.68,.6),dust)*(.99-.38*shadow);
   // Keep stone-to-stone variation while cooling the yellow beach gravel.
   float grey=dot(stones,vec3(.28,.58,.14));
   return mix(vec3(grey),stones,.32)*base*(.74+.27*age+.17*patchiness);
 }
 if(kind==44.||kind==45.){
   vec3 steel=layerFinish(oxidizedSteel,course.xy/1.25,.76,.78);
   if(kind==44.)return base*steel*(4.6+1.5*patchiness);
   // Wheel wear buffs the crown lengthwise, leaving oxide on the shoulders.
   float edge=abs(course.y);
   float brush=noiseAt(course.xy*vec2(2.,370.))-.5;
   float wear=smoothstep(.018,.032,edge+.004*brush);
   slope*=.12+.55*wear;
   finishRough=.26+.09*brush+.31*wear;
   return mix(base*(.86+.22*steel.r+.15*brush),steel*vec3(.68,.41,.24),wear);
 }
 if(kind==40.)kind=16.;
 if(kind==36.)kind=20.;
 if(kind==30.||kind==31.)return base;
 if(kind==14.)return pow(texture2D(letters,course.xy*vec2(1.,3072./5824.)).rgb,vec3(2.2));
 if(kind==26.){
   // Project in metres, including on curved, instanced chair backs.
   vec3 n=abs(cross(dFdx(world),dFdy(world)));
   vec2 uv=n.y>max(n.x,n.z)?p:vec2(n.x>n.z?world.z:world.x,world.y);
   vec3 yarn=layerFinish(hessian,uv/.74,1.14,.92);
   float weave=clamp(dot(yarn,vec3(1.4,2.2,1.55)),.34,1.62);
   return base*weave*(.91+.17*noiseAt(uv*5.));
 }
 if(kind==27.)return base;
 if(kind==32.){
   // Tabs of 24 cm in 13.5 cm courses. The scan sets the relief and the
   // difference between tabs, and the roof keeps its own colour.
   vec3 tabs=layerFinish(slates,course.xy/vec2(4.4,3.5),1.15,.96)/vec3(.1395,.1339,.1183);
   return base*mix(vec3(dot(tabs,vec3(.28,.58,.14))),tabs,.4)*(.86+.12*age+.16*patchiness);
 }
 if(kind==12.){
   // Sheets of rubber lapped every three metres, dulled by standing water.
   vec3 sheet=layerFinish(bitumen,course.xy/9.,.8,.9)/vec3(.0436,.0375,.0346);
   return base*sheet*(.84+.2*age+.3*patchiness);
 }
 if(kind==20.||kind==63.){
   // Project by face so nosings, risers and narrow jambs keep the same grain.
   vec3 n=abs(cross(dFdx(world),dFdy(world)));
   vec2 uv=n.y>max(n.x,n.z)?p:vec2(n.x>n.z?world.z:world.x,world.y);
   if(kind==63.){
     // Pebbles embedded in a darker matrix, projected down the cut faces.
     vec3 clasts=layerFinish(aggregate,uv/1.84,1.26,.91);
     float value=dot(clasts,vec3(.28,.58,.14));
     float crust=noiseAt(uv*4.)+.4*noiseAt(uv*19.);
     float dry=smoothstep(.0,.46,world.y-vGrade+.14*(crust-.7));
     return base*(.53+1.98*value+.37*crust)*mix(vec3(.48,.53,.39),vec3(1.),dry);
   }
   vec3 mineral=layerFinish(castStone,uv/1.15,1.45,.9);
   // Splash line breaks up along the base. Vertical grime follows the grain
   // on risers and jambs, while horizontal treads keep their lighter finish.
   float elevation=world.y-vGrade;
   float mottling=noiseAt(uv*3.);
   float wet=1.-smoothstep(.01,.56,elevation+.37*(mottling-.5)+.16*age);
   float vertical=1.-n.y/max(1.e-9,length(n));
   float stain=vertical*smoothstep(.42,.83,noiseAt(uv*vec2(7.,.92))+.19*patchiness);
   finishRough=mix(finishRough,.96,.5*stain);
   vec3 stone=base*(.35+2.56*mineral.g+.22*mottling);
   return stone*(1.-.19*stain-wet*vec3(.37,.34,.31));
 }
 // Horizontal siding and painted joinery use the timber scan as relief
 // under opaque paint. Filter laps independently of the grain texture.
 if(kind==62.){
   vec2 q=vec2(course.x+world.y,course.x-world.y)/.154;
   vec2 pixel=max(fwidth(q),vec2(.001));
   float a=jointAt(q.x,pixel.x,.105), b=jointAt(q.y,pixel.y,.105);
   float fade=smoothstep(.18,.95,max(pixel.x,pixel.y));
   return base*mix(.055+.66*a+.48*b*(1.-a),.28,fade);
 }
 if(kind>=57.&&kind<=61.){
   vec3 n=abs(cross(dFdx(world),dFdy(world)));
   vec2 uv=n.y>max(n.x,n.z)?p:vec2(n.x>n.z?world.z:world.x,world.y);
   bool trim=kind==61., shake=kind==58., vinyl=kind==59., panel=kind==60.;
   vec2 grainUV=(trim||shake)?uv.yx:uv;
   vec3 wood=layerFinish(boards,grainUV/vec2(2.15,1.48),trim?.29:vinyl?.045:.18,vinyl?.51:.78);
   float streak=noiseAt(uv*vec2(5.3,.67))-.5;
   float splash=1.-smoothstep(.08,1.22,world.y-vGrade+.27*streak);
   vec3 paint=base*(.99+.085*streak+.07*age-.21*splash);
   if(trim)return paint*(.87+.56*min(.51,wood.g)+.046*patina);
   float v=uv.y/(shake?.158:panel?.214:vinyl?.107:.134);
   float keep=1.-smoothstep(.17,.72,fwidth(v));
   float lap=jointAt(v,max(.0001,fwidth(v)),.085);
   float shade=1.-.34*lap+(.5-fract(v))*.14;
   slope.y+=keep*(.09-.56*lap);
   if(shake||panel){
     float x=uv.x/(panel?.56:.165);
     float pixel=max(.0001,fwidth(x));
     x+=floor(v)*.5+.14*grain(vec2(floor(v),17.));
     shade+=.25*(grain(vec2(floor(x),floor(v)))-.5)-(panel?.18:.36)*jointAt(x,pixel,panel?.009:.032);
   }
   return paint*mix(.955,shade,keep)*(1.+(wood.g-.19)*(vinyl?.09:shake?.72:.32));
 }
 if(kind==23.){
   vec3 n=abs(cross(dFdx(world),dFdy(world)));
   vec2 uv=n.y>max(n.x,n.z)?p:vec2(n.x>n.z?world.z:world.x,world.y);
   float keep=1.-smoothstep(.002,.018,length(fwidth(uv)));
   float brush=noiseAt(uv*vec2(175.,6.)+noiseAt(uv*4.)*2.)-.5;
   float worn=smoothstep(.82,.965,noiseAt(uv*vec2(119.,58.))+.21*brush)*keep;
   vec3 grainMap=layerFinish(boards,uv/vec2(1.64,1.08),.28,.54);
   slope+=vec2(.18*brush,.035*(noiseAt(uv*95.)-.5))*keep;
   finishRough+=.24*worn+.075*brush;
   float grainTone=clamp(.73+1.35*grainMap.g,.68,1.42);
   return mix(base*(grainTone+.09*noiseAt(uv*3.)+.32*brush*keep),vec3(.26,.156,.076),.28*worn);
 }
 if(kind==11.||(kind>=16.&&kind<=28.)){
   vec2 q=vec2(world.x+.72*world.z,world.y-.63*world.z);
   float nearby=1.-smoothstep(.0007,.009,length(fwidth(q)));
   // Fade submillimetre chips before their footprint aliases in motion.
   float speck=(noiseAt(q*690.)-.5)*(1.-smoothstep(.00045,.0015,length(fwidth(q))));
   float stain=noiseAt(q*18.)-.5;
   float film=noiseAt(q*vec2(166.,54.))-.5;
   patina=stain*.64+nearby*(speck+film*.6);
   if(kind==21.||kind==25.){
     vec2 grid=course.xy*(kind==25.?vec2(4.,48.):vec2(1.,12.));
     vec2 q=abs((fract(grid)-.5)*vec2(2.,1.))-vec2(.915,.415);
     float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.067;
     float aa=max(.002,length(fwidth(grid)));
     vec3 ink=pow(texture2D(letters,course.xy*vec2(1.,3072./5824.)).rgb,vec3(2.2));
     float rim=1.-smoothstep(.003,.009+aa,abs(d+.024));
     return ink*(1.+.19*patina-.29*rim*(1.-smoothstep(.025,.14,aa)));
   }
   if(kind==28.){
     vec2 grainUV=vec2(q.x*6.,world.y*310.+q.y*55.);
     return base*(.66+.57*noiseAt(grainUV+noiseAt(q*12.)*3.)+.2*patina);
   }
   if(kind==16.||kind==17.||kind==24.)return base*(1.+.07*patina);
   float chip=smoothstep(.37,.55,speck+.28*stain)*nearby;
   return base*(1.+.44*patina)+vec3(.083,.075,.063)*chip;
 }
 if(kind==1.||kind==2.||kind==33.||kind==41.||kind==42.||kind==46.){
   float splash=smoothstep(.0,.94,world.y-vGrade+.24*patchiness);
   vec3 wall;
   if(kind==2.||kind==33.) wall=masonry(course.xy,base);
   else if(kind==1.||kind==46.){
     vec3 brick=reliefFinish(paleClay,course.xy,vec2(1.34),vec3(0,0,1));
     wall=base*(.42+brick*vec3(1.65,2.2,2.8))+vec3(.15,.14,.12)*smoothstep(.37,.68,brick.g);
   }else{
     // Fit 46 and 16 courses to a common 67 mm rise.
     bool worn=kind==42.;
     vec3 brick=reliefFinish(worn?wornClay:redClay,course.xy,
         worn?vec2(2.144,1.072):vec2(3.082),worn?vec3(0,1,0):vec3(1,0,0));
     float mortar=1.-smoothstep(.018,.105,brick.r-brick.g);
     vec3 body=base*(.21+brick*(worn?vec3(3.8,5.,7.):vec3(4.,5.5,6.)));
     wall=mix(body,brick.g*vec3(1.06,.92,.79),.74*mortar);
     // Salts collect along damp joints, especially on older clay near grade.
     float damp=1.-smoothstep(.15,1.85,world.y-vGrade);
     float salt=damp*smoothstep(.12,.48,patchiness-.54*age+.19*mortar);
     wall=mix(wall,vec3(.55,.49,.41),salt*(worn?.26:.12));
     finishRough=mix(finishRough,.97,salt);
   }
   if(kind==46.){
     // Alternate two and three courses. Keep the same datum around every return.
     float cycle=(world.y-vGrade)/.335;
     float aa=min(.19,fwidth(cycle)*.5);
     float band=1.-smoothstep(.2-aa,.201+aa,abs(fract(cycle)-.5));
     wall*=mix(vec3(1.14,1.16,1.09),vec3(.72,.59,.66),mix(band,.4,smoothstep(.2,.8,fwidth(cycle))));
   }
   float runoff=noiseAt(course.xy*vec2(1.6,.21))-.5;
   #ifdef USE_COLOR_ALPHA
   // The same shelter gradient that shades window heads marks masonry
   // immediately below projecting sills and cornices.
   float streak=noiseAt(course.xy*vec2(13.,.84));
   float shelter=vColor.a;
   float rain=shelter*smoothstep(.34,.77,streak+.3*runoff);
   float crust=smoothstep(.76,.98,shelter)*smoothstep(.42,.7,streak-.4*runoff);
   wall*=1.-vec3(.43,.39,.35)*rain;
   wall+=vec3(.041,.035,.028)*crust;
   finishRough=mix(finishRough,.97,rain*.65);
   #endif
   wall=mix(wall,vec3(dot(wall,vec3(.299,.587,.114))),.2);
   return wall*mix(.48,1.,splash)*(.93+.28*runoff+.18*age);
 }
 bool looseWalk=kind==55.||kind==56.;
 vec3 borders=vec3(0.);
 float edgeWeight=0.;
 float contact=1., verge=0.;
 if((kind>=4.&&kind<=7.)||kind==9.||kind==10.||kind==13.||kind==15.||kind==29.||kind==39.||(kind>=47.&&kind<=51.)||(kind>=53.&&kind<=56.)){
   vec2 uv=(p-shadeOrigin)/128.;
   // The 64 m half extent still covers 33 m after a 30 m walk.
   float weight=1.-smoothstep(22.,33.,length(world.xz-cameraPosition.xz));
   uv=uv*vec2(1.,.5)+vec2(.5,.25);
   vec3 field=textureLod(groundShade,uv,0.).rgb;
   contact=mix(1.,field.r,weight);
   pool=field.g*weight;
   if(looseWalk)verge=weight*field.b;
   if(weight>0.&&abs(world.y-vGrade)<.18&&(kind==4.||kind==5.||kind==7.||kind==9.||kind==29.)){
     borders=textureLod(groundShade,uv+vec2(0.,.5),0.).rgb;
     edgeWeight=weight;
   }
   if(field.b>0. && (kind==5.||kind==6.||kind==9.||kind==15.||kind==29.)){
     float grit=noiseAt(p*21.)-.5;
     verge=weight*field.b*clamp(.84+.66*patchiness+.68*grit*detail,.15,1.25);
     contact*=1.-.32*verge;
   }
 }
 vec3 paving=vec3(0.);
 float footprint=length(fwidth(p));
 float scatter=0.;
 if(!looseWalk){
   paving=groundBase(base,course,world,contact,verge);
   float offset=(borders.b-.5)*.49;
   if(borders.r+borders.g==0.&&abs(offset)>=.125)return paving;
   if(kind==9.&&abs(normalize(cross(dFdx(world),dFdy(world))).y)<.5)return paving;
   // Set the structural joint first. Soil and gravel can cover it independently.
   float hard=edgeWeight*(1.-smoothstep(.46,.85,max(borders.r,borders.g)));
   if(abs(offset)<.125&&hard>0.)
     paving=driveJoint(paving,p,offset,hard,contact,footprint);
   if(borders.r+borders.g==0.)return paving;
   scatter=.49*(soilWave(p,.44,footprint)+.63*soilWave(p,.13,footprint))
                +.51*(soilWave(p,.041,footprint)+.58*soilWave(p,.016,footprint));
   float amount=edgeWeight*smoothstep(.56,.91,borders.r+scatter);
   if(borders.r>0.&&amount>0.)paving=plantedEdge(paving,p,amount,footprint,contact);
   if(borders.g<=0.)return paving;
 }
 vec2 pavingSlope=looseWalk?vec2(0.):slope;
 float pavingRough=looseWalk?1.:finishRough;
 // Exposed stones collect in patches and along the less travelled margins.
 float fleck=soilWave(p,.082,footprint)+.63*soilWave(p,.024,footprint);
 float wear=.49*age+.52*patchiness+.34*fleck;
 // Soil creeps in from the lawn by uneven amounts instead of tracing its outline.
 float creep=soilWave(p,.52,footprint)+.62*soilWave(p,.15,footprint)+.3*fleck;
 float dirt=0.;
 if(kind==56.)dirt=1.;
 else if(kind==55.)dirt=smoothstep(.07,.4,verge*(1.+2.1*creep+.5*wear));
 // Wheels push stone aside in broad open areas and leave packed earth between.
 if(kind!=56.)dirt=max(dirt,.85*smoothstep(.1,.3,soilWave(p,3.4,footprint)+.4*soilWave(p,.9,footprint)+.2*creep));
 float loose=smoothstep(.08,.88,.64-.52*dirt+wear);
 vec2 drift=vec2(noiseAt(p*.73),noiseAt(p*.86+41.))-.5;
 vec2 tread=p+.38*drift;
 vec3 soil=looseFinish(rockySoil,tread/1.18,1.14,.96);
 // Compaction exposes finer grains in the tread, leaving rockier pockets.
 float fines=smoothstep(.18,.8,.46-wear);
 vec3 dust=texture(earth,vec3(p/1.46,sand)).rgb;
 soil=mix(soil,dust*vec3(.48,.43,.37),.48*fines);
 slope*=1.-.38*fines;
 vec2 dirtSlope=slope;
 float dry=finishRough;
 metric=p;
 float height;
 vec3 stones=crushedStone(p,height);
 // Fines fill the gaps first. The tallest stones stay clear of them.
 loose=smoothstep(.28,.72,loose+.75*(height-.5));
 soil=mix(soil,stones*vec3(3.6,3.45,3.3),loose);
 slope=mix(dirtSlope,slope,loose);
 finishRough=mix(dry,finishRough,loose);
 vec3 tint=(looseWalk?base:vec3(.753,.624,.429))*mix(vec3(1.),vec3(.65,.59,.52),dirt);
 vec3 path=soil*tint*(1.86+.36*age+.26*patchiness);
 if(!looseWalk){
   // Shared stone heights break the margin along individual pieces of gravel.
   float cover=edgeWeight*smoothstep(.36,.78,borders.g+scatter+.62*(height-.5)*loose);
   cover=max(cover,edgeWeight*smoothstep(.72,.91,borders.g));
   cover*=1.-smoothstep(.32,.91,borders.r)*smoothstep(.02,.44,creep+.18);
   slope=mix(pavingSlope,slope,cover);
   finishRough=mix(pavingRough,finishRough,cover);
   // Loose chips thin out over the exposed slabs beyond the packed edge.
   vec3 colour=mix(paving,contact*path,cover);
   float spill=edgeWeight*(1.-cover)*smoothstep(.04,.5,borders.g)
               *smoothstep(-.36,.31,creep+.28*wear);
   gravel(colour,p,.056,.52*spill,footprint);
   gravel(colour,p,.021,.74*spill,footprint);
   return colour;
 }
 if(kind==55.)verge=max(0.,(verge-.31)/.69);
 if(verge==0.)return contact*path;
 vec2 pathSlope=slope;
 float rough=finishRough;
 // Carry the same ground cover across the surveyed line. Irregular
 // tongues of soil reach farther into the walk than the grass does.
 float spread=soilWave(p,.47,footprint)+.64*fleck+.56*patchiness;
 float edge=smoothstep(.06,.66,verge*max(.45,1.14+1.44*spread+.74*age));
 vec3 habitat=habitatAt(p);
 habitat.r=max(habitat.r,smoothstep(.12,.57,spread)*smoothstep(.16,.54,verge));
 vec3 lawn=groundColour(p,false,habitat,vec3(0.,1.,0.),verge*.66);
 slope=mix(pathSlope,slope,edge);
 finishRough=mix(rough,finishRough,edge);
 return contact*mix(path,lawn*(1.-.22*verge),edge);
}

// Trace a box behind a sash in the pane's local frame. Furnishings, shade
// and curtains occupy different depths and move independently in projection.
vec3 roomLight(vec2 packedUV,vec3 ray,vec3 n){
  float id=floor((packedUV.x+.5)*.5);
  vec2 uv=packedUV-vec2(id*2.,0.);
  bool office=id>=512.&&id<768.;
  bool home=id>=256.&&!office;
  vec2 key=vec2(mod(id,256.),17.);
  vec2 origin=(uv-.5)*vec2(1.45,2.);
  vec2 dir=vec2(dot(ray,cross(vec3(0.,1.,0.),n)),ray.y)/max(.12,-dot(ray,n));
  vec2 hit=(vec2(2.05,1.55)-sign(dir)*origin)/max(abs(dir),vec2(.001));
  float depth=min(4.1,min(hit.x,hit.y));
  vec2 q=origin+dir*depth;
  // The last two banks know whether the room behind has a lamp on.
  float lit=night*(id>=768.?step(id,1023.5):step(office?.79:.53,grain(key)));
  vec3 paint=mix(vec3(.84,.69,.5),vec3(.49,.62,.67),grain(key+4.));
  vec3 light=vec3(.126,.142,.16)*(1.-night)+mix(vec3(.014,.018,.025),vec3(.94,.62,.31),lit)*night;
  if(office)light=mix(vec3(.22,.24,.26),mix(vec3(.012,.019,.032),vec3(.78,.84,.88),lit),night);
  // Daylight varies with the drawn blinds behind each sash.
  light*=mix(.62,1.42,grain(key+12.));
  vec3 room=paint*(.38+.38*smoothstep(-1.5,1.5,q.y));
  if(hit.y<min(4.1,hit.x))room=q.y<0.?vec3(.13,.075,.05):vec3(.7,.67,.59);
  else if(depth>=4.1){
    vec2 art=abs(q-vec2(grain(key+5.)-.5,.19));
    if(art.x<.65&&art.y<.46)room=art.x<.58&&art.y<.39?vec3(.23,.32,.33):vec3(.08,.062,.05);
  }
  // A bookcase sits against the rear wall. Filter the spines as they recede.
  vec2 shelf=origin+dir*3.72;
  float mirror=grain(key+19.)>.5?1.:-1.;
  shelf.x=shelf.x*mirror-1.02;
  float detail=1.-smoothstep(.035,.13,fwidth(shelf.x));
  if(home&&depth>3.72&&abs(shelf.x)<.68&&shelf.y<.84&&grain(key+6.)>.32){
    float row=(shelf.y+1.55)*2.5;
    vec2 book=vec2(floor(shelf.x*12.),floor(row));
    float tone=grain(key+book);
    vec3 spine=mix(vec3(.42,.14,.07),vec3(.09,.23,.25),tone);
    if(fract(row)>.51+.4*grain(book+7.))spine=vec3(.064,.041,.032);
    room=mix(vec3(.2,.125,.095),spine,detail);
    if(fract(row)<.09||abs(shelf.x)>.63)room=vec3(.35,.18,.09);
  }
  // Looking up from the pavement, the ceiling occupies most of the pane.
  if(home){
    vec2 pendant=origin+dir*1.7-vec2(.48*mirror,.83);
    if(q.y>=1.54)room*=.44+.7*lit*exp(-.81*dot(vec2(q.x-.48*mirror,depth-1.7),vec2(q.x-.48*mirror,depth-1.7)));
    if(depth>1.7&&grain(key+18.)>.31){
      if(abs(pendant.x)<.015&&pendant.y>0.)room=vec3(.035);
      if(abs(pendant.y)<.14&&abs(pendant.x)<.28-.42*pendant.y)
        room=vec3(.85,.66,.43)*(1.+2.*lit);
    }
  }
  vec2 table=origin+dir*2.7;
  if(depth>2.7&&abs(table.x+.45)<1.04&&table.y<-.64)room=vec3(.14,.085,.05);
  vec2 lamp=table-vec2(-.86,-.32);
  if(office){
    // Ceiling panels, monitor, stand and low desk at separate depths.
    if(hit.y<min(hit.x,4.1)&&q.y>0.&&abs(q.x)<.62&&abs(depth-2.35)<.32)
      room=vec3(1.45,1.51,1.58)*(1.+lit);
    if(depth>2.7&&table.y<-.61&&table.y>-.7)room=vec3(.55,.52,.44);
    vec2 screen=origin+dir*2.54-vec2(-.42*mirror,-.27);
    if(depth>2.54&&abs(screen.x)<.39&&abs(screen.y)<.235)
      room=abs(screen.x)<.36&&abs(screen.y)<.21?vec3(.09,.18,.26):vec3(.025);
    if(depth>2.54&&abs(screen.x)<.04&&screen.y<-.22&&screen.y>-.38)room=vec3(.09);
  }else if(depth>2.7&&grain(key+9.)>.47){
    if(abs(lamp.y)<.155&&abs(lamp.x)<.24-.24*lamp.y)room=vec3(.91,.73,.46)*(1.+lit);
    if(abs(lamp.x)<.018&&lamp.y<0.)room=vec3(.21,.16,.09);
  }
  // A plant close to the sill crosses the distant furniture in parallax.
  vec2 plant=origin+dir*.39;
  plant.x=plant.x*mirror-.32;
  if(home&&depth>.39&&grain(key+23.)>.68){
    if(plant.y<-.78&&abs(plant.x)<.23+.14*plant.y)room=vec3(.47,.17,.085);
    vec2 leaf=plant-vec2(0.,-.65);
    if(abs(leaf.x)<.009&&abs(leaf.y)<.15)room=vec3(.055,.1,.035);
    leaf.x=abs(leaf.x);
    leaf.y-=leaf.x*.84;
    leaf.y=abs(leaf.y)-.065;
    if(length((leaf-vec2(.075,0.))*vec2(10.,23.))<1.)room=vec3(.09,.23,.056);
  }
  vec2 cloth=origin+dir*.22;
  float edge=.38+.44*grain(key+3.)+.034*cos(cloth.y*3.);
  float pleat=.68+.25*sin(cloth.x*38.)+.07*sin(cloth.x*75.);
  if(!office&&grain(key+16.)>.29&&abs(cloth.x)>edge)room=mix(paint,vec3(.92,.87,.78),.62)*pleat;
  float blind=office?.59+.33*grain(key+7.):grain(key+7.);
  if(blind>.51&&origin.y+dir.y*.09>2.8-3.8*blind){
    float slat=(origin.y+dir.y*.09)*17.;
    room=mix(vec3(.32,.26,.21),vec3(1.15,1.1,1.),grain(key+11.))*(.85+.15*cos(6.283*slat)*(1.-smoothstep(.18,.55,fwidth(slat))));
  }
  if(home){
    // Less transmission at the edges of the reveals, and varied bulb temperatures.
    vec2 border=min(uv,1.-uv);
    light*=.66+.34*smoothstep(.0,.15,min(border.x,border.y));
    light*=mix(vec3(1.),mix(vec3(.49,.36,.29),vec3(.76,.84,1.05),grain(key+21.)),lit);
  }
  return room*light;
}
