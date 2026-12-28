uniform highp sampler3D indoorLight;
uniform mat4 indoorPlace;
uniform vec3 indoorSize;
uniform int indoorWindows;
// Entry n of a layer that holds a list.
vec4 indoorEntry(int layer,int n){
  int across=int(indoorSize.x);
  return texelFetch(indoorLight,ivec3(n%across,n/across,int(indoorSize.z)*2+layer),0);
}
// Cells follow the walls. Look up the position within them, in cells. An entry
// covers 2 cm, and .08 is that step in the nominal cells of roomLight.ts.
float indoorCell(float metres,bool back){
  float entry=max(0.,floor(metres*50.));
  vec4 row=indoorEntry(0,int(entry));
  vec2 cell=back?row.ba:row.rg;
  return cell.x+entry*.08+cell.y*(metres-(entry+.5)*.02);
}
vec3 indoorCells(vec3 at){
  at.xy=clamp(vec2(indoorCell(at.x,false),indoorCell(at.y,true)),vec2(.5),indoorSize.xy-.5);
  at.z=clamp(at.z,.5,indoorSize.z-.5);
  return at;
}
// Never filter across a closed face, or corners pick up the next room.
vec3 indoorFilter(vec3 at,vec3 cell,int closed){
  vec3 low=vec3(closed&1,(closed>>2)&1,(closed>>4)&1);
  vec3 high=vec3((closed>>1)&1,(closed>>3)&1,(closed>>5)&1);
  at=mix(at,max(at,cell+.5),low);
  at=mix(at,min(at,cell+.5),high);
  return at/vec3(indoorSize.xy,indoorSize.z*2.+2.);
}
// Light around a surface: its mean, and how much each channel leans on the axes.
void indoorSample(vec3 world,vec3 n,out vec3 mean,out vec3 toward){
  // Step off the surface, clear of the trim and the thickness of the wall.
  vec3 at=indoorCells((indoorPlace*vec4(world+n*.13,1.)).xyz), cell=floor(at);
  int closed=int(texelFetch(indoorLight,ivec3(cell),0).a+.5);
  vec3 uvw=indoorFilter(at,cell,closed);
  mean=textureLod(indoorLight,uvw,0.).rgb;
  uvw.z+=indoorSize.z/(indoorSize.z*2.+2.);
  toward=textureLod(indoorLight,uvw,0.).rgb;
}
// Share of a blurred edge that lies behind x.
float indoorEdge(float x,float blur){
  return smoothstep(-blur,blur,x);
}
// Where the entries of a zone start.
int indoorZone(int id){
  return int(indoorSize.x+indoorSize.y)+(indoorWindows+id-1)*4;
}
void indoorLamp(int id,vec3 from,vec3 ray,float reach,float spread,inout vec3 seen){
  if(id<1)return;
  int n=indoorZone(id);
  vec4 lamp=indoorEntry(1,n);
  if(lamp.w==0.)return;
  vec3 to=lamp.xyz-from;
  to.z/=length(indoorPlace[1].xyz);
  float along=dot(to,ray);
  if(along<=0.||along>reach+.4)return;
  // A rough finish spreads the same light over a wider spot.
  float blur=along*spread+.01, size=lamp.w*lamp.w;
  float wide=sqrt(size+blur*blur), off=length(to-ray*along);
  seen+=indoorEntry(1,n+1).rgb*(1.-indoorEdge(off-wide,max(blur,.02)))*size/(wide*wide);
}
// Follow a reflection through the rooms to a wall, a lamp or a window. Returns
// light in the units of the mean.
vec3 indoorReflection(vec3 world,vec3 n,vec3 ray,float rough,vec3 mean){
  mat3 turn=mat3(indoorPlace);
  vec3 from=(indoorPlace*vec4(world,1.)).xyz, at=from+turn*n*.13, way=turn*ray;
  float scale=length(indoorPlace[1].xyz);
  vec3 metric=vec3(way.xy,way.z/scale);
  way=mix(way,vec3(1e-5),lessThan(abs(way),vec3(1e-5)));
  vec3 start=indoorCells(at), up=step(0.,way);
  ivec3 cell=ivec3(start), side=ivec3(up), last=ivec3(indoorSize)-1;
  int closed=0, axis=2, lamp=int(texelFetch(indoorLight,cell+ivec3(0,0,last.z+1),0).a+.5), mark=lamp;
  float reach=0.;
  // Rooms are boxes, so each step crosses a whole room. Bays and corners beside
  // them take single cells.
  for(int i=0;i<12;i++){
    ivec3 end=cell;
    if(mark>0){
      int n=indoorZone(mark);
      end=ivec3(mix(indoorEntry(1,n+2).xyz,indoorEntry(1,n+3).xyz,up)+.5);
    }
    vec3 next=(vec3(indoorEntry(1,end.x+side.x).r,indoorEntry(1,end.y+side.y).g,float(end.z)+up.z)-at)/way;
    axis=next.x<next.y?(next.x<next.z?0:2):(next.y<next.z?1:2);
    reach=max(next[axis],0.);
    if(mark>0)cell=ivec3(indoorCells(at+way*reach));
    cell[axis]=end[axis];
    closed=int(texelFetch(indoorLight,cell,0).a+.5);
    if(((closed>>(axis*2+side[axis]))&1)!=0)break;
    ivec3 to=cell;
    to[axis]+=side[axis]*2-1;
    if(to.z<0||to.z>last.z)break;
    mark=int(texelFetch(indoorLight,to+ivec3(0,0,last.z+1),0).a+.5);
    // light.ts gives marks from 128 on to everything outside.
    if(mark>=128)break;
    cell=to;
  }
  // The solved light where it lands, times what warm paint or boards give back.
  // A rough finish gathers light from the whole room.
  vec3 seen=mean*vec3(.65,.58,.49);
  if(rough<.5){
    vec3 low=vec3(cell), found=clamp(indoorCells(at+way*reach),low,low+1.);
    vec3 landed=textureLod(indoorLight,indoorFilter(found,low,closed),0.).rgb
      *(axis<2?vec3(.72,.66,.56):side.z==1?vec3(.8,.78,.74):vec3(.33,.25,.18));
    seen=mix(landed,seen,smoothstep(.12,.5,rough));
  }
  float spread=rough*rough*1.3;
  if(mark>=128){
    int n=int(indoorSize.x+indoorSize.y)+(mark-129)*4;
    if(mark>128){
      vec4 sill=indoorEntry(1,n);
      vec2 along=sill.zw-sill.xy, rise=indoorEntry(1,n+1).rg;
      float width=length(along);
      along/=width;
      vec2 outward=vec2(along.y,-along.x);
      float away=dot(way.xy,outward), range=dot(sill.xy-from.xy,outward)/(abs(away)<1e-4?1e-4:away);
      if(range>0.){
        vec3 hit=from+way*range;
        float blur=range*spread+.006, tall=blur*scale, u=dot(hit.xy-sill.xy,along), v=hit.z;
        float open=(indoorEdge(u-.05,blur)-indoorEdge(u-width+.05,blur))
          *(indoorEdge(v-rise.x-.05*scale,tall)-indoorEdge(v-rise.y+.05*scale,tall));
        // The sashes meet halfway up.
        float rail=(v-.5*(rise.x+rise.y))/scale;
        open*=1.-(indoorEdge(rail+.025,blur)-indoorEdge(rail-.025,blur));
        // Sky above, then the houses across the way.
        float sky=mix(.22,1.,smoothstep(.1,.8,ray.y/max(.01,length(ray.xz))));
        seen=mix(seen,indoorEntry(1,n+2).rgb*sky,clamp(open,0.,1.));
      }
    }
    mark=0;
  }
  indoorLamp(lamp,from,metric,reach,spread,seen);
  // The lamp of another room shows only in a sharp reflection. A soft one would
  // end at the cells along the doorway.
  if(mark!=lamp&&rough<.2)indoorLamp(mark,from,metric,reach,spread,seen);
  return seen;
}
