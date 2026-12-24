uniform highp sampler3D shape;
uniform sampler2D weatherMap;
uniform float coverage;
uniform vec3 sun;
const float base=1200., thickness=1300.;
float density(vec3 p){
 float h=(p.y-base)/thickness;
 if(h<=0.||h>=1.||coverage<=0.)return 0.;
 vec2 uv=p.xz/12288.;
 float cover=textureLod(weatherMap,uv,0.).r+coverage-.405;
 float cap=clamp((cover-.27)*2.55,.03,1.);
 if(h>cap)return 0.;
 vec3 q=vec3(p.x+.26*p.y,p.y*1.24,p.z)/2048.;
 float body=textureLod(shape,q,0.).r;
 float envelope=smoothstep(0.,.12,h)*(1.-smoothstep(.24*cap,cap,h));
 float mass=body+.98*(cover-.5)-.458-.32*(1.-envelope);
 if(mass<-.065)return 0.;
 float detail=textureLod(shape,q*4.+.17,0.).r;
 float wisps=textureLod(shape,q*16.,0.).r;
 return smoothstep(0.,.25,mass+.32*(detail-.52)+.12*(wisps-.5))*envelope;
}
