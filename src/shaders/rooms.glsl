// Finishes for rooms. material.ts declares their numbers from finishes.ts.
// Metres per repeat, relief and gloss of the floor scans, in layer order.
const vec3 roomFloors[8]=vec3[8](
  vec3(1.8,.8,.95),vec3(1.6,.7,1.),vec3(1.15,.8,.8),vec3(1.24,.7,.62),
  vec3(2.,.6,.72),vec3(1.5,.8,.8),vec3(1.9,.7,.8),vec3(1.2,.6,.8)
);
vec3 roomLayer(float layer,vec2 uv,float relief,float gloss){
  float rough;
  vec3 color=layerSample(layer,uv,relief,rough);
  finishRough=clamp(rough*gloss,.12,1.);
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
  // its own mean, which divides it here.
  if(kind==roomCarpet)return base*dot(roomLayer(roomCarpet-roomOak,uv/1.1,1.1,1.3),luma)/.416;
  if(kind==roomStain){
    // Long grain in one board: broad bands, then pores that fade with distance.
    vec2 p=course*vec2(1.1,42.);
    p.y+=2.4*noiseAt(course*vec2(.8,5.));
    float keep=1.-smoothstep(.15,.9,fwidth(p.y));
    float bands=noiseAt(p*vec2(1.,.35))-.5, pores=noiseAt(p*vec2(9.,4.))-.5;
    metric=course;
    mapped=true;
    slope=vec2(0.);
    finishRough=.36+.1*bands*keep;
    return base*(1.+.5*bands*mix(.4,1.,keep)+.28*pores*keep);
  }
  if(kind>=roomBrass){
    // Smooth castings and glass.
    metric=uv;
    mapped=true;
    slope=vec2(0.);
    finishRough=kind==roomBrass?.32:.18;
    return base;
  }
  bool trim=kind==roomTrim;
  float mottle=dot(roomLayer(roomPlaster-roomOak,uv/(trim?.9:2.4),trim?.3:.85,trim?.62:1.25),luma)/.268;
  // Rollers and years of touching up leave broad, faint patches.
  float patches=noiseAt(uv*.9)+.5*noiseAt(uv*2.7)-.75;
  return base*mix(1.,mottle,trim?.5:1.)*(1.+(trim?.015:.03)*patches);
}
