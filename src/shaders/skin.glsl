// Adapted from Mote's field, stones and skin stages (public/licenses/Mote.txt).
// Repeat lengths in metres must agree on both sides of a joint.
const float tarRepeat=2.08,slabRepeat=3.4,loamRepeat=2.36,litterRepeat=2.30;

// Narrow waves fade to their mean instead of shimmering at grazing angles.
float soilWave(vec2 p,float width,float footprint){
  float keep=1.-smoothstep(.18,.72,footprint/width);
  return keep*(noiseAt(p/width)-.5);
}
// Smallest stone classes. Solve the top of the implicit stone for its
// gradient. Beyond the resolution limit retain the class's mean coverage.
void gravel(inout vec3 albedo,vec2 p,float cell,float share,float footprint){
  vec2 q=p/cell,id=floor(q);
  float tint=grain(id+cell*157.);
  vec2 centre=.28+.44*vec2(grain(id+17.),grain(id-51.));
  vec2 d=(fract(q)-centre)/(.18+.134*grain(id+95.));
  d.y*=1.24;
  float r2=dot(d,d);
  float keep=1.-smoothstep(.11,.55,footprint/cell);
  float exists=step(grain(id+25.9),share);
  float alpha=exists*(1.-smoothstep(.68,1.06,r2));
  vec3 stone=mix(vec3(.058,.047,.036),vec3(.28,.25,.21),tint);
  float edge=exists*smoothstep(.5,1.,r2)*(1.-smoothstep(1.,2.,r2));
  albedo*=1.-.47*edge*keep;
  albedo=mix(albedo,mix(vec3(.122,.109,.093),stone,keep),mix(.16*share,alpha,keep));
  slope=mix(slope,.82*d,keep*alpha);
  finishRough=mix(finishRough,.76,keep*alpha);
}
vec3 groundColour(vec2 p,bool bare,vec3 habitat,vec3 terrainNormal,float verge){
  float footprint=length(fwidth(p));
  float bank=max(0.,1.-habitat.g*2.);
  float relief=1.-smoothstep(.89,.994,terrainNormal.y);
  float fine=soilWave(p,.23,footprint)+.65*soilWave(p,.057,footprint)+.45*soilWave(p,.014,footprint);
  float broad=soilWave(p,4.6,footprint)+.52*soilWave(p,1.1,footprint);
  float leaves=bare?0.:habitat.b;
  float density=bare?0.:habitat.r;
  float grassMix=smoothstep(.36,.69,density+.23*fine-.16*relief-.16*verge);
  float wet=clamp(bank+.28*broad+.16*fine,0.,1.);
  float rock=bank*clamp(.64+.36*relief+.55*broad+.29*fine,0.,1.)*(1.-grassMix);
  float shadedBank=leaves*smoothstep(.01,.56,bank);
  rock*=1.-.92*shadedBank;
  float mowing=smoothstep(.38,.94,habitat.g*2.-1.);
  vec3 turf=layerFinish(grass,p/2.,.68,.96);
  vec2 roughSlope=slope;
  float rough=finishRough;
  vec3 shortGrass=layerFinish(12.,p/1.6,.42,.95);
  turf=mix(turf,shortGrass*vec3(.66,1.06,.82),mowing);
  slope=mix(roughSlope,slope,mowing);
  finishRough=mix(rough,finishRough,mowing);
  vec3 tint=mix(vec3(.92,1.,.82),vec3(1.76,1.17,.76),smoothstep(.16,.62,1.-density));
  vec3 packedSoil=texture(earthNR,vec3(p/loamRepeat,loam)).rgb;
  vec3 soil=texture(earth,vec3(p/loamRepeat,loam)).rgb;
  vec3 moss=mix(vec3(.057,.081,.023),vec3(.114,.131,.04),noiseAt(p*1.62));
  soil=mix(soil,vec3(.121,.073,.04),.28);
  soil=mix(soil,moss,(.53*wet+.24*verge)*(1.-rock));
  slope=mix(normalSlope(packedSoil.rg)*1.24,slope,grassMix);
  finishRough=mix(packedSoil.b,finishRough,grassMix);
  vec3 colour=mix(soil,turf*tint,grassMix);
  // Two real-world scan scales. Keep the finer mulch visible in hollows,
  // with irregular drifts of larger curled leaves on top.
  vec2 px=dFdx(p),py=dFdy(p);
  if(leaves>0.){
    mat2 rot=mat2(.8,.6,-.6,.8);
    vec2 uv=p/litterRepeat,uv2=rot*p/1.70;
    vec3 fall=textureGrad(earth,vec3(uv,16.),px/litterRepeat,py/litterRepeat).rgb;
    vec3 mulch=textureGrad(earth,vec3(uv2,17.),rot*px/1.70,rot*py/1.70).rgb;
    vec3 a=textureGrad(earthNR,vec3(uv,16.),px/litterRepeat,py/litterRepeat).rgb;
    vec3 b=textureGrad(earthNR,vec3(uv2,17.),rot*px/1.70,rot*py/1.70).rgb;
    float drift=smoothstep(-.34,.19,broad+.52*soilWave(p,.56,footprint)+.26*fine);
    float weight=leaves*smoothstep(-.65,-.18,.78*broad+.4*fine);
    colour=mix(colour,mix(mulch*vec3(.57,.61,.64),fall*vec3(1.44,1.21,1.06),drift),weight);
    slope=mix(slope,mix(normalSlope(b.rg)*rot,normalSlope(a.rg),drift)*1.14,weight);
    finishRough=mix(finishRough,.57+.43*mix(b.b,a.b,drift),weight);
    float cushion=smoothstep(-.41,.15,broad+.42*fine+.26*noiseAt(p*2.1));
    colour=mix(colour,moss*1.37,shadedBank*cushion);
    metric=p;
  }
  colour=deposit(colour,p,.54*rock);
  colour*=clamp(.96+.57*broad+.48*fine,.36,1.48);
  colour*=1.-.37*wet;
  finishRough*=1.-.32*wet;
  gravel(colour,p,.048,rock,footprint);
  gravel(colour,p,.016,.73*rock,footprint);
  gravel(colour,p,.005,.47*rock,footprint);
  return colour;
}

// The fitted long and short axes carry normalized coordinates, including
// runoff outside the lines. Filter stripes by their projected pixel width.
float fieldLine(float d,float aa){
  return (1.-smoothstep(max(.0,.065-aa),.065+aa,abs(d)))*min(1.,.12/aa);
}
float fieldBox(vec2 p,vec2 halfSize){
  vec2 q=abs(p)-halfSize;
  return max(q.x,q.y);
}
// Mown in crossing bands. Raked clay shares the finish, offset along x.
vec3 ballField(vec2 p,bool clay){
  float broad=noiseAt(p*.31)-.5;
  if(clay){
    vec3 dust=layerFinish(sand,p/1.9,.5,.98);
    float rake=sin(p.x*21.+3.*noiseAt(p*.6));
    finishRough=.98;
    float aa=length(fwidth(p));
    return vec3(.345,.152,.077)*(.62+.8*dust.g+.1*broad+.03*rake*(1.-smoothstep(.02,.12,aa)));
  }
  vec3 fiber=layerFinish(12.,p/1.72,.32,.93);
  float band=smoothstep(-.12,.12,sin(p.x*.62))+smoothstep(-.12,.12,sin(p.y*.62));
  finishRough=.99;
  return vec3(.052,.135,.032)*(.5+fiber.g*2.3+.2*band+.18*broad);
}
vec3 pitchColour(vec2 uv,bool football,bool softball){
  // lansdowne/field.ts adds 1000 to U for grass and 3000 for clay.
  if(uv.x>500.)return ballField(mod(uv,2000.)-1000.,uv.x>2000.);
  bool lacrosse=uv.x>1.;
  if(lacrosse)uv.x-=2.;
  vec2 size=lacrosse?vec2(100.,62.):football?vec2(109.73,48.77):vec2(105.,68.);
  vec2 p=uv*size;
  vec2 q=abs(p), halfSize=size*.5;
  float aa=max(.003,.55*length(fwidth(p)));
  float edge=fieldBox(p,halfSize);
  float paint=fieldLine(edge,aa);
  float stripe=smoothstep(-.24,.24,sin(p.x*.46));
  vec3 fiber=layerFinish(12.,p/1.72,.32,.93);
  finishRough=.99;
  vec3 turf=vec3(.048,.133,.036)*(.55+fiber.g*2.55+.17*stripe+.17*noiseAt(p*.18));
  if(football){
    float yd=.9144;
    float line=abs(mod(q.x+2.5*yd,5.*yd)-2.5*yd);
    float hashMark=abs(mod(q.x+.5*yd,yd)-.5*yd);
    float marks=fieldLine(hashMark,aa)*(1.-smoothstep(.22,.34+aa,abs(q.y-8.1)));
    float inside=1.-smoothstep(-aa,aa,max(q.x-50.*yd,q.y-halfSize.y));
    paint=max(paint,inside*max(fieldLine(line,aa),marks));
    turf=mix(turf,vec3(.22,.029,.026),.54*smoothstep(45.7,45.8,q.x)*step(edge,0.));
  }else{
    vec2 goal=vec2(halfSize.x-q.x,q.y);
    float boxLine=min(abs(fieldBox(goal-vec2(8.25,0.),vec2(8.25,20.16))),abs(fieldBox(goal-vec2(2.75,0.),vec2(2.75,9.16))));
    float circle=abs(length(p)-9.15);
    float arc=abs(length(goal-vec2(11.,0.))-9.15);
    float d=min(min(circle,q.x),min(boxLine,max(arc,16.5-goal.x)));
    paint=max(paint,fieldLine(d,aa)*(1.-smoothstep(0.,aa,edge)));
  }
  if(lacrosse){
    float boundary=abs(fieldBox(p,vec2(50.,27.43)));
    float restraining=max(abs(q.x-18.29),q.y-27.43);
    float crease=abs(length(q-vec2(36.58,0.))-2.74);
    float wings=max(abs(q.y-18.29),q.x-9.14);
    float line=min(min(boundary,restraining),min(crease,wings));
    turf=mix(turf,vec3(.93,.57,.055),.9*fieldLine(line,aa));
  }
  if(softball){
    // Both home plates sit on the same touchline. Mirror along the long axis only.
    vec2 diamond=vec2(halfSize.x-q.x,p.y+halfSize.y);
    float dirt=max(-min(diamond.x,diamond.y),length(diamond-vec2(12.9))-16.6);
    turf=mix(turf,turf.g*vec3(.76,.27,.17),1.-smoothstep(-aa,aa,dirt));
    float basePath=fieldBox(diamond-vec2(9.14),vec2(9.14));
    float circle=abs(length(diamond-vec2(9.14))-2.44);
    paint=max(paint,.71*fieldLine(min(abs(basePath),circle),aa));
    float yard=abs(mod(p.x+2.286,4.572)-2.286);
    float grid=max(yard,max(q.y-24.38,q.x-46.));
    turf=mix(turf,vec3(.53,.46,.14),.34*fieldLine(grid,aa));
  }
  return mix(turf,vec3(.8,.81,.72),paint*.91);
}


// Lay the same joint across both meshes. Blue increases toward the drive.
// A shallow bevel catches light on the mineral side of the narrow gap.
vec3 driveJoint(vec3 base,vec2 p,float offset,float weight,float contact,float footprint){
  vec2 dx=dFdx(p),dy=dFdy(p);
  float chips=soilWave(p,.027,footprint)+.56*soilWave(p,.009,footprint);
  float wear=soilWave(p,.18,footprint);
  float cut=offset+.008*wear+.006*chips+.019*smoothstep(.16,.51,wear+.6*chips);
  float aa=clamp(.38*footprint,.001,.023);
  float tarShare=smoothstep(-aa,aa,cut);
  float gap=1.-smoothstep(.003,.008+aa,abs(cut));
  float bevel=1.-smoothstep(.004,.021+aa,abs(cut+.004));
  float cover=weight*(1.-smoothstep(.038,.125,abs(offset)));
  vec2 uv=p/tarRepeat;
  vec3 aggregate=textureGrad(earth,vec3(uv,tar),dx/tarRepeat,dy/tarRepeat).rgb;
  vec3 asphalt=aggregate*vec3(.66,.74,.87);
  vec3 mortar=textureGrad(earth,vec3(p/slabRepeat,slab),dx/slabRepeat,dy/slabRepeat).rgb*vec3(1.12,1.17,1.25);
  vec3 lip=mix(mortar,asphalt,tarShare)*(1.+.18*wear+.33*chips);
  lip*=1.-.70*gap+.13*bevel;
  float scale=tarShare>.5?tarRepeat:slabRepeat;
  vec3 nr=textureGrad(earthNR,vec3(p/scale,tarShare>.5?tar:slab),dx/scale,dy/scale).rgb;
  slope=mix(slope,normalSlope(nr.rg)*(1.2+.6*bevel),cover);
  finishRough=mix(finishRough,.94,cover);
  pavementBump(p,-cover*(.007*gap+.004*bevel));
  metric=p;
  return mix(base,contact*lip,cover);
}

vec3 plantedEdge(vec3 paving,vec2 p,float amount,float footprint,float contact){
  vec2 dx=dFdx(p),dy=dFdy(p);
  bool leaves=habitatAt(p).b>.06;
  float scale=leaves?litterRepeat:loamRepeat;
  vec3 uv=vec3(p/scale,leaves?16.:loam);
  vec3 data=textureGrad(earthNR,uv,dx/scale,dy/scale).rgb;
  vec3 tint=leaves?vec3(1.44,1.21,1.06):vec3(.96,.88,.77);
  vec3 debris=textureGrad(earth,uv,dx/scale,dy/scale).rgb*tint;
  slope=mix(slope,normalSlope(data.rg)*1.25,amount);
  finishRough=mix(finishRough,data.b,amount);
  metric=p;
  vec3 colour=mix(paving,contact*debris,amount);
  gravel(colour,p,.017,amount*.21,footprint);
  return colour;
}
