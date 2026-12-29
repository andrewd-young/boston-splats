// Finishes for rooms. material.ts declares their numbers from finishes.ts.
// Metres per repeat, relief and roughness of the floor scans, in layer order.
// Varnished boards and glazed tile shine. Worn pine and terracotta barely do.
const vec3 roomFloors[8]=vec3[8](
  vec3(1.8,.35,.25),vec3(1.6,.35,.3),vec3(1.15,.7,.52),vec3(1.24,.2,.35),
  vec3(2.,.4,.38),vec3(1.5,.7,.5),vec3(1.9,.45,.22),vec3(1.2,.5,.18)
);
// The scan varies the roughness around the one its finish should have.
vec3 roomLayer(float layer,vec2 uv,float relief,float target){
  float rough;
  vec3 color=layerSample(layer,uv,relief,rough);
  float usual=textureLod(earthNR,vec3(.5,.5,layer),16.).b;
  finishRough=clamp(target*(1.+.4*(rough-usual)/max(usual,.1)),.8*target,1.);
  return color;
}
vec3 roomSurface(vec3 base,float kind,vec2 course,vec3 world){
  // Follow the walls of the house, in metres across, back and up.
  vec3 q=vec3((indoorPlace*vec4(world,1.)).xy,world.y);
  vec3 n=abs(cross(dFdx(q),dFdy(q)));
  bool level=n.z>max(n.x,n.y);
  // Boards run from the front of the house to the back.
  vec2 uv=level?q.yx:vec2(n.x>n.y?q.y:q.x,q.z);
  const vec3 luma=vec3(.2126,.7152,.0722);
  if(kind<roomCarpet){
    vec3 scan=roomFloors[int(kind-roomOak)];
    return base*roomLayer(kind-roomOak,uv/scan.x,scan.y,scan.z);
  }
  // The paint and dye come from the vertex. Each scan only varies them around
  // its own mean, which divides it here. Carpet keeps the two colors of its yarn.
  if(kind==roomCarpet)return base*roomLayer(roomCarpet-roomOak,uv/.9,1.,1.)/vec3(.0388,.0462,.0646);
  if(kind==roomStain||kind==roomWornStain){
    // Long grain in one board: broad bands, then pores that fade with distance.
    vec2 p=course*vec2(1.1,42.);
    p.y+=2.4*noiseAt(course*vec2(.8,5.));
    float keep=1.-smoothstep(.15,.9,fwidth(p.y));
    float bands=noiseAt(p*vec2(1.,.35))-.5, pores=noiseAt(p*vec2(9.,4.))-.5;
    metric=course;
    mapped=true;
    slope=vec2(0.);
    // Old varnish has a satin shine. A sharper one mirrors the coarse light cells.
    finishRough=.42+.08*bands*keep;
    vec3 board=base*(1.+.5*bands*mix(.4,1.,keep)+.28*pores*keep);
    if(kind==roomStain)return board;
    // Feet take the varnish off in patches and leave gray, dry wood.
    float bare=smoothstep(.42,.72,.7*noiseAt(q.xy*3.1+q.z)+.3*noiseAt(q.xy*17.));
    float grit=noiseAt(q.xy*61.)-.5;
    finishRough=.66+.16*bare;
    return mix(board,vec3(dot(board,luma))*vec3(1.42,1.27,1.1),.55*bare)*(1.+.16*grit*keep);
  }
  bool worn=kind>=roomWornPlaster;
  if(!worn&&kind>=roomSteel){
    vec2 p=course, span=fwidth(p);
    // Hands leave broad, faint smears that dull the shine.
    float smear=smoothstep(.45,.8,.65*noiseAt(p*5.)+.35*noiseAt(p*17.));
    metric=p;
    mapped=true;
    if(kind==roomSteel){
      // Brushed along the piece. The hairlines fade into the wider strokes.
      float hair=(noiseAt(p*vec2(9.,1100.))-.5)*(1.-smoothstep(.0004,.0014,span.y));
      float stroke=(noiseAt(p*vec2(2.5,210.))-.5)*(1.-smoothstep(.002,.008,span.y));
      slope=vec2(0.,.015*stroke+.02*hair);
      finishRough=.3+.08*smear+.08*stroke;
      return base*(1.+.22*hair+.13*stroke-.07*smear);
    }
    if(kind==roomIron){
      float pits=(noiseAt(p*vec2(340.))-.5)*(1.-smoothstep(.001,.005,max(span.x,span.y)));
      slope=vec2(pits)*.3;
      finishRough=.7;
      return base*(1.+.5*pits);
    }
    // Baked enamel ripples like orange peel. Glass is nearly flat.
    float keep=1.-smoothstep(.001,.005,max(span.x,span.y));
    vec2 peel=vec2(noiseAt(p*230.),noiseAt(p*230.+41.))-.5,
      wave=vec2(noiseAt(p*7.),noiseAt(p*7.+23.))-.5;
    bool glass=kind==roomGlass;
    slope=peel*keep*(glass?0.:.02)+wave*.005;
    finishRough=(glass?.05:.13)+.05*smear;
    return base*(1.+.03*(noiseAt(p*3.)-.5)-.02*smear)+(glass?.006*smear:0.);
  }
  if(kind==roomStone){
    // Dark and pale chips in a finer ground, each fading to its mean before it
    // can shimmer.
    vec2 p=q.xy+(level?vec2(0.):vec2(q.z,q.z*.7));
    float span=length(fwidth(p));
    float keep=1.-smoothstep(.0012,.006,span);
    float chips=smoothstep(.64,.72,noiseAt(p*210.)), flecks=smoothstep(.66,.74,noiseAt(p*330.+17.));
    float ground=noiseAt(p*620.)-.5, cloud=noiseAt(p*9.)-.5;
    metric=p;
    mapped=true;
    slope=vec2(0.);
    finishRough=.3+.1*chips*keep;
    vec3 stone=base*(1.+.35*ground*keep+.1*cloud);
    stone=mix(stone,base*.35,.8*mix(.12,chips,keep));
    return mix(stone,min(base*1.7+.05,vec3(.8)),.7*mix(.1,flecks,keep));
  }
  if(!worn&&kind>=roomTile){
    // Pressed tiles with rounded edges. Each sits at a slightly different angle.
    vec2 size=kind==roomTile?vec2(.108):vec2(.152,.076);
    vec2 p=course/size;
    if(kind==roomSubway)p.x+=.5*mod(floor(p.y),2.);
    vec2 width=.0011/size, footprint=max(fwidth(course)/size,vec2(1e-4));
    vec2 joint=vec2(jointAt(p.x,footprint.x,width.x),jointAt(p.y,footprint.y,width.y));
    float grout=1.-(1.-joint.x)*(1.-joint.y);
    float keep=1.-smoothstep(.1,.6,max(footprint.x,footprint.y));
    vec2 cell=floor(p), offset=fract(p)-.5;
    float tone=grain(cell);
    metric=course;
    mapped=true;
    vec2 lip=smoothstep(.5-.004/size,vec2(.5),abs(offset))*sign(offset);
    slope=keep*(lip*.5+(vec2(tone,grain(cell+7.))-.5)*.03);
    finishRough=mix(.08,.85,grout);
    return base*mix(1.+.05*(tone-.5)*keep,.62,grout);
  }
  if(!worn&&kind>=roomBrass){
    // Smooth castings and glass.
    metric=uv;
    mapped=true;
    slope=vec2(0.);
    finishRough=kind==roomBrass?.2:.09;
    return base;
  }
  bool trim=kind==roomTrim||kind==roomWornTrim;
  float mottle=dot(roomLayer(roomPlaster-roomOak,uv/(trim?.9:2.4),trim?.3:.85,trim?.3:.8),luma)/.268;
  // Rollers and years of touching up leave broad, faint patches.
  float patches=noiseAt(uv*.9)+.5*noiseAt(uv*2.7)-.75;
  vec3 coat=base*mix(1.,mottle,trim?.5:1.)*(1.+(trim?.015:.03)*patches);
  if(!worn)return coat;
  float near=1.-smoothstep(.002,.012,max(fwidth(uv.x),fwidth(uv.y)));
  if(trim){
    // Knocks chip the top coat down to an older, darker one.
    float chip=smoothstep(.79,.83,.55*noiseAt(course*47.)+.45*noiseAt(course*131.))*smoothstep(.5,.75,noiseAt(course*2.3+5.));
    float handled=smoothstep(.4,.8,noiseAt(course*vec2(4.,2.3)+9.));
    finishRough=.56+.2*chip*near;
    coat*=1.-.1*handled;
    return mix(coat,coat*vec3(.5,.43,.36)+.012,chip*near*.6);
  }
  // Paint for shared halls has a low sheen. Hands, bags and furniture leave it
  // grimy, with dark scuffs along the way and touched up in slightly wrong colors.
  float grime=smoothstep(.42,.85,.65*noiseAt(uv*1.3+3.)+.35*noiseAt(uv*5.1));
  float scuff=smoothstep(.78,.95,noiseAt(uv*vec2(4.,115.)+1.6*noiseAt(uv*3.)))*smoothstep(.55,.85,noiseAt(uv*1.4+21.));
  float patched=smoothstep(.62,.64,noiseAt(uv*vec2(1.1,1.6)+40.));
  finishRough=.6;
  return coat*(1.-.15*grime-.2*scuff*near)*mix(vec3(1.),vec3(1.05,1.045,1.02),patched);
}
