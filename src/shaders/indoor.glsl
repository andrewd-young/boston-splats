uniform highp sampler3D indoorLight;
uniform mat4 indoorPlace;
uniform vec3 indoorSize;
// Cells follow the walls. Look up the position within them, in cells. An entry
// covers 2 cm, and .08 is that step in the nominal cells of roomLight.ts.
float indoorCell(float metres,bool back){
  float entry=max(0.,floor(metres*50.));
  int n=int(entry), across=int(indoorSize.x);
  vec4 row=texelFetch(indoorLight,ivec3(n%across,n/across,int(indoorSize.z)*2),0);
  vec2 cell=back?row.ba:row.rg;
  return cell.x+entry*.08+cell.y*(metres-(entry+.5)*.02);
}
// Light around a surface: its mean, and how much each channel leans on the axes.
void indoorSample(vec3 world,vec3 n,out vec3 mean,out vec3 toward){
  // Step off the surface, clear of the trim and the thickness of the wall.
  vec3 at=(indoorPlace*vec4(world+n*.13,1.)).xyz;
  at.xy=clamp(vec2(indoorCell(at.x,false),indoorCell(at.y,true)),vec2(.5),indoorSize.xy-.5);
  at.z=clamp(at.z,.5,indoorSize.z-.5);
  // Never filter across a closed face, or corners pick up the next room.
  vec3 cell=floor(at);
  int closed=int(texelFetch(indoorLight,ivec3(cell),0).a+.5);
  vec3 low=vec3(closed&1,(closed>>2)&1,(closed>>4)&1);
  vec3 high=vec3((closed>>1)&1,(closed>>3)&1,(closed>>5)&1);
  at=mix(at,max(at,cell+.5),low);
  at=mix(at,min(at,cell+.5),high);
  vec3 uvw=at/vec3(indoorSize.xy,indoorSize.z*2.+1.);
  mean=textureLod(indoorLight,uvw,0.).rgb;
  uvw.z+=indoorSize.z/(indoorSize.z*2.+1.);
  toward=textureLod(indoorLight,uvw,0.).rgb;
}
