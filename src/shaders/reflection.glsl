outgoingLight+=diffuseColor.rgb*pool*night*vec3(.32,.18,.072);
float finishId=floor(vCourse.z+.5);
// A short fibre pile scatters the low sun instead of reflecting a clear image.
if(finishId==50.||finishId==51.)
  outgoingLight-=.93*(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
if(finishId==28.){
  float lettering=texture2D(letters,vCourse.xy).a;
  if(abs(vCourse.x-.5)<.49) outgoingLight=mix(outgoingLight,vec3(.86,.68,.45),lettering);
}
if(finishId==3.||finishId==43.){
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
  vec3 r=reflect(ray,n);
  float fresnel=pow(clamp(1.-abs(dot(ray,n)),0.,1.),3.);

  float range=distance(cameraPosition,vWorld);
  // Sashes sit slightly out of plane and old panes ripple, so a building
  // breaks up from one window to the next.
  vec2 pane=vec2(floor((vCourse.x+.5)*.5),floor(vWorld.y*.3));
  // A lamp that switches on must not tilt the glass.
  if(finishId==43.)pane.x=mod(pane.x,256.);
  vec2 tilt=finishId==43.?vec2(grain(pane),grain(pane+31.))-.5:vec2(0.);
  float wobble=noiseAt(vCourse.xy*1.3)-.5;
  r+=(.022*tilt.x+.009*wobble)*cross(n,vec3(0.,1.,0.));
  r.y+=.016*tilt.y+.008*wobble;
  float lod=probeLod(r,.35+1.8*smoothstep(14.,90.,range));
  // Parallax is lost in the blur on small panes down the street.
  vec3 reflected=range<90.?streetReflection(vWorld,r,lod):softReflection(r,lod);
  if(finishId==43.){
    float away=smoothstep(32.,72.,range);
    outgoingLight*=.52;
    // Skip the room trace once the flat pane has replaced it completely.
    if(away<1.)outgoingLight=mix(roomLight(vCourse.xy,ray,n),outgoingLight,away);
  }else{
    float height=vWorld.y-vGrade;
    float blinds=smoothstep(.65,.98,fract(vCourse.y*10.))*step(4.,height);
    float slatLight=1.-smoothstep(.009,.042,fwidth(vCourse.y));
    float shade=step(.48,grain(floor(vWorld.xz*.06)+floor(height*.25)));
    float occupied=step(.59,grain(floor(vWorld.xz*.10)+floor(height*.25)));
    float warm=mix(.32,.93,grain(floor(vWorld.xz*.33)+floor(height*.25)));
    outgoingLight+=night*occupied*vec3(.68,.37,.15)*warm*(.77+.23*blinds);
    outgoingLight+=vec3(.064,.047,.032)*blinds*shade*slatLight;
  }
  outgoingLight=mix(outgoingLight,reflected*vec3(.69,.82,.89),.24+.56*fresnel);
}
if(finishId==27.){
  float fold=.78+.22*abs(inverseTransformDirection(normal,viewMatrix).z)+.09*noiseAt(vWorld.xy*38.);
  outgoingLight=outgoingLight*.62+vColor.rgb*vec3(.89,.69,.48)*fold;
}
bool polished=finishId==19.||finishId==45.;
if(finishId==40.||finishId==11.||finishId==16.||finishId==17.||polished||finishId==22.||finishId==24.){
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=inverseTransformDirection(normal,viewMatrix);
  float grazing=pow(clamp(1.-abs(dot(ray,n)),0.,1.),4.);
  vec3 r=reflect(ray,n);
  bool glazing=finishId==17.||finishId==24.;
  bool coat=finishId==40.;
  float gloss=coat?.7:glazing?.9:finishId==16.?2.3:polished?3.2:4.9;
  float lod=probeLod(r,gloss+patina*.3);
  vec3 light=coat||glazing?streetReflection(vWorld,r,lod):softReflection(r,lod);
  // Metal colors what it mirrors, so brass stays gold under a blue sky.
  if(finishId==19.)light*=vColor.rgb/max(max(vColor.r,vColor.g),max(vColor.b,.001));
  float strength=coat?.055:glazing?.23:polished?.38:finishId==16.?.078:.055;
  // Laminated windshields retain a dark backing beneath sky reflections.
  if(finishId==17.)strength=.129;
  outgoingLight=mix(outgoingLight,light,strength+grazing*(coat?.77:.46));
}
if(finishId==30.){
  vec3 r=reflect(normalize(vWorld-cameraPosition),inverseTransformDirection(nonPerturbedNormal,viewMatrix));
  vec2 panel=vCourse.xy/vec2(1.52,3.96);
  vec2 pixel=max(fwidth(panel),vec2(.0001));
  float seam=max(jointAt(panel.x,pixel.x,.017),jointAt(panel.y,pixel.y,.009));
  // Average unresolved panel variations, including their reflection tilt.
  float footprint=max(pixel.x,pixel.y);
  float detail=1.-smoothstep(.18,.85,footprint);
  float tint=(grain(floor(panel))-.5)*detail;
  r.y+=.009*tint;
  vec3 sky=mix(skyLow,skyHigh,smoothstep(.01,.82,r.y));
  vec3 view=streetReflection(vWorld,r,.5+2.6*smoothstep(.04,.65,footprint));
  vec3 reflected=mix(view,sky,.14+.61*smoothstep(.06,.53,r.y));
  outgoingLight=(.08*outgoingLight+reflected*vec3(.34,.52,.66))*(.89+.14*tint-.67*seam);
  float office=grain(floor(panel/vec2(4.,1.)));
  float band=smoothstep(.17,.24,fract(panel.y))*(1.-smoothstep(.78,.88,fract(panel.y)));
  float blinds=mix(.3,.95,grain(floor(panel)+12.));
  // Opaque spandrel glass hides the floor edge. Filter distant floors together.
  float resolve=1.-smoothstep(.12,.5,pixel.y);
  float vision=mix(.62,band,resolve);
  outgoingLight*=.69+.31*vision;
  outgoingLight+=vec3(.026,.029,.032)*vision*mix(.48,step(.64,blinds),detail)*resolve*(1.-seam);
  outgoingLight+=night*night*vec3(.36,.31,.23)*mix(.15625,step(.75,office)*blinds,detail)*vision*(1.-seam);
}
if(finishId==31.){
  vec2 p=vWorld.xz;
  vec2 q=vec2(vCourse.x,fract(vCourse.y+.5)-.5);
  float d=length(q);
  vec2 drift=vec2(seconds*.38,-seconds*.53);
  vec2 wave=vec2(noiseAt(p*2.+drift),noiseAt(p.yx*3.-drift))-.5;
  float bubbles=noiseAt(p*24.+seconds*3.);
  float rings=cos(d*58.-seconds*7.+wave.x*2.)*exp(-d*1.75);
  vec2 slope=.058*wave+q*vec2(1.,-1.)*rings*.084/max(.035,d);
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 r=reflect(ray,n);
  float fresnel=pow(1.-max(.0,dot(-ray,n)),3.);
  vec3 env=softReflection(r,2.6+abs(rings));
  float caustic=pow(1.-abs(noiseAt(p*5.+drift+wave)-.5),13.);
  vec3 bed=outgoingLight*.36+vec3(.061,.075,.077)*(.58+.42*caustic)*(1.-night);
  env=mix(env,vec3(dot(env,vec3(.24,.65,.11))),.45);
  float glow=exp(-d*3.5);
  vec3 water=mix(bed,env*vec3(.73,.84,.89),.085+.61*fresnel);
  water+=night*glow*vec3(.23,.135,.06);
  float foam=(1.-smoothstep(.035,.245,d+.075*(bubbles-.5)))*(.26+.68*bubbles);
  outgoingLight=mix(water,mix(vec3(.74,.82,.81),vec3(.23,.165,.095),night),foam);
}
if(finishId==34.||finishId==35.){
  vec3 n=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
  vec3 ray=normalize(vWorld-cameraPosition);
  vec3 reflected=streetReflection(vWorld,reflect(ray,n),2.35);
  float grazing=pow(clamp(1.-abs(dot(ray,n)),0.,1.),3.);
  vec2 pane=vec2(vWorld.x+vWorld.z,vWorld.y);
  float cell=grain(floor(pane*vec2(2.,1.24)));
  vec3 tint;
  if(finishId==34.){
    vec2 grid=vec2(pane.x+pane.y,pane.x-pane.y)*3.5;
    float piece=grain(floor(grid));
    float lead=smoothstep(.02,.10,min(fract(grid.x),fract(grid.y)));
    vec3 jewel=mix(vec3(.025,.064,.106),vec3(.18,.066,.028),step(.71,piece));
    float detail=1.-smoothstep(.27,.95,length(fwidth(grid)));
    float tone=mix(.29,(.17+.64*piece)*(.4+.6*lead)*(.25+.75*cell),detail);
    tint=mix(vec3(.04,.058,.076),jewel,detail)*tone*(.34+.53*smoothstep(6.,12.,vWorld.y));
  }else{
    float shade=.45+.55*grain(floor(pane*vec2(.27,.18)));
    tint=vec3(.11,.072,.041)*shade*(.6+.4*cell);
  }
  outgoingLight+=reflected*(.19+.36*grazing)+mix(vec3(.014,.019,.025),tint,night);
}
if(finishId==37.) outgoingLight+=diffuseColor.rgb*(.45+3.5*night);
if(finishId==36.||finishId==32.){
  float power=finishId==36.?.38:.115;
  outgoingLight+=diffuseColor.rgb*vec3(1.,.62,.3)*night*night*power;
}
if(finishId==33.){
  // Broad pools of warm facade light, widening toward the cornice.
  float height=max(vWorld.y,0.);
  float lateral=(fract(vCourse.x/7.)-.5)*7.;
  float width=1.1+height*.16;
  float beam=exp(-lateral*lateral/(width*width));
  float falloff=(.40+1.05*beam)/(1.+height*.024);
  outgoingLight+=diffuseColor.rgb*vec3(.95,.55,.24)*night*night*falloff;
}
