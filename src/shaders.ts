export const common = `#version 300 es
precision highp float;
uniform vec2 res;
uniform vec3 cam;
uniform float year,clock;
// Packed event weights. The two sentinel slots cover dates outside the slider.
uniform vec4 events[45];
float occurred(float date){
 int i=clamp(int(ceil(date))-1849,0,177);
 return events[i/4][i%4];
}
uniform mat3 basis; const float focal=.86;
uniform highp sampler2D field;
vec4 surfaceAt(vec2 p){
 vec4 grid=texture(field,p/256.+.5);
 vec2 kind=round(grid.rg*255.);
 vec4 a=vec4(equal(vec4(kind.x),vec4(1,2,3,4)));
 vec4 b=vec4(equal(vec4(kind.y),vec4(1,2,3,4)));
 return mix(a,b,occurred(1969.));
}
float grade(float z){return clamp(-.003*z,-.36,.36);}
`;
export const skyVertex = `
out vec2 uv;
void main(){uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(uv,0,1);}`;
export const skyFragment = `
in vec2 uv;out vec4 frag;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}

void main(){
 vec3 ray=normalize(basis*vec3(uv*res/res.y/(2.*focal),1));
 vec3 sun=normalize(vec3(-.46,.29,1));float d=max(dot(ray,sun),0.);
 vec3 horizon=vec3(1,.82,.63);
 vec3 col=mix(horizon,vec3(.14,.36,.54),pow(max(0.,ray.y),.55));
 col+=vec3(1,.68,.3)*(.52*pow(d,24.)+1.8*pow(d,1700.));
 if(ray.y<0.)col=horizon;
 frag=vec4(col+(hash(gl_FragCoord.xy)-.5)*.026,1);
}`;
export const terrainVertex = `
out vec3 world;
void main(){
 // Connected triangle strips across the plaza. Reverse every other row.
 int row=gl_VertexID/802;
 int col=(gl_VertexID%802)/2;
 float x=float(row%2==0?col:400-col)*.4-80.;
 float z=float(row+gl_VertexID%2)*.4-60.;
 vec4 ground=surfaceAt(vec2(x,z));
 float fill=smoothstep(1859.,1876.,year-x*.05+sin(z*.23)*2.);
 float relief=.17*sin(.35*x+.18*z)+.14*cos(z*.29);
 float water=.025*sin(z*3.+clock)+.019*cos(x*2.-clock);
 float h=mix(max(water,relief-.12),grade(z)+dot(ground,vec4(-.09,.12,.21,.06)),fill);
 world=vec3(x,h,z);
 vec3 q=transpose(basis)*(world-cam);
 gl_Position=vec4(q.xy*2.*focal*res.y/res,q.z*1.0002-.2,q.z);
}`;
export const terrainFragment = `
in vec3 world;out vec4 frag;
float grain(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
 vec2 p=world.xz;
 float t=distance(cam,world);
 float fill=smoothstep(1859.,1876.,year-p.x*.05+sin(p.y*.23)*2.);
 vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
 float glint=pow(max(0.,dot(reflect(normalize(world-cam),normal),normalize(vec3(-.46,.29,1)))),18.);
 vec3 water=mix(vec3(.18,.34,.38),vec3(.92,.75,.52),.18+glint*.78+world.y*.55);
 water=mix(water,vec3(.49,.35,.18),smoothstep(.04,.12,world.y));
 vec2 tile=p*vec2(1.35,2.7);tile.x+=mod(floor(tile.y),2.)*.5;
 vec2 edge=abs(fract(tile)-.5);
 float joint=smoothstep(.44,.5,max(edge.x,edge.y))*(1.-smoothstep(5.,18.,t));
 vec3 stone=vec3(.62,.51,.422)*(.79+.2*grain(floor(tile))-.17*joint);
 vec4 ground=surfaceAt(p);
 stone=mix(stone,vec3(.38,.37,.19),ground.y);
 stone=mix(stone,mix(vec3(.36,.235,.16),vec3(.56,.4,.28),fract(p.y*5.)),ground.z);
 vec2 blocks=vec2(dot(p,vec2(.88,.48)),dot(p,vec2(-.48,.88)))*vec2(3.8,6.);
 blocks.x+=.5*mod(floor(blocks.y),2.);
 float cobble=.72+.28*grain(floor(blocks))-.16*step(.46,max(abs(fract(blocks.x)-.5),abs(fract(blocks.y)-.5)));
 vec3 road=mix(vec3(.46,.39,.34)*mix(cobble,.84,smoothstep(5.,20.,t)),vec3(.235,.215,.205),occurred(1969.));
 stone=mix(stone,road,ground.x);
 stone=mix(stone,vec3(.25,.48,.52)+.16*sin(p.x*11.+clock)*sin(p.y*9.),ground.w);
 vec4 grid=texture(field,p/256.+.5);
 float shade=mix(grid.b,grid.a,occurred(1969.));
 float dust=grain(floor(p*24.))-.5;
 vec3 col=mix(water,stone*max(.31,shade),fill)+dust*.089;
 col=mix(col,vec3(1.,.82,.63),smoothstep(34.,76.,t));
 frag=vec4(col,1);
}`;
export const cloudVertex = `
layout(location=0)in vec4 pos;
layout(location=1)in vec4 color;
layout(location=2)in vec2 life;
out vec3 rgb;out float opacity;
void main(){
 float k=color.w;
 float visibility=occurred(life.x*.25)-occurred(life.y*.25);

 // Stagger individual points only while the asset is actually changing.
 float delay=.19+clamp(pos.x*.0018+pos.y*.002,-.12,.12)+(k-.5)*.12;
 float phase=1.-smoothstep(delay,delay+.62,visibility);
 if(phase>=1.){gl_Position=vec4(2,2,2,1);gl_PointSize=1.;return;}
 vec3 p=pos.xyz;
 if(phase>0.){float a=k*79.+clock*.65;
 p.y+=phase*phase*(5.+k*23.);
 p.xz+=vec2(cos(a),sin(a))*phase*phase*(2.+9.*k);}
 vec3 q=transpose(basis)*(p-cam);
 gl_Position=vec4(q.xy*2.*focal*res.y/res,q.z*1.0002-.2,q.z);
 gl_PointSize=clamp(pos.w*res.y*focal*2.15/max(.1,q.z)*(1.-phase*.69),1.35,124.);
 vec3 base=mix(color.rgb,vec3(.99,.79,.62),1.-exp(-max(q.z-22.,0.)*.0032));
 rgb=mix(base,mix(vec3(.68,.85,.91),vec3(1.,.92,.66),step(.78,k)),smoothstep(.01,.37,phase));
 rgb+=vec3(.22,.235,.25)*exp(-abs(phase-.23)*23.);
 opacity=1.-smoothstep(.52,1.,phase);
}`;
export const cloudFragment = `
in vec3 rgb;in float opacity;out vec4 frag;
void main(){vec2 v=gl_PointCoord*2.-1.;float a=exp(-3.6*dot(v,v))*opacity;if(a<.22*opacity || opacity<.015)discard;frag=vec4(rgb,min(opacity,a*3.45));}`;
