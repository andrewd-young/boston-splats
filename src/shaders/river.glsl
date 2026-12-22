uniform sampler2D mirrorSampler,shore;
uniform vec3 sunDirection,sunlight;
uniform float day;
uniform float time;
uniform vec4 shoreGrid,exposureBand;
varying vec4 mirrorCoord,worldPosition;
#include <common>
#include <fog_pars_fragment>
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float swell(vec2 p){
 vec2 i=floor(p),a=fract(p);
 a=a*a*(3.-2.*a);
 return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y)-.5;
}
void main(){
 vec2 p=worldPosition.xz;
 vec3 view=normalize(cameraPosition-worldPosition.xyz);
 float edge=texture2D(shore,(vec2(p.x,-p.y)-shoreGrid.xy)/shoreGrid.zw).r;
 float openWater=1.-smoothstep(exposureBand.z,exposureBand.w,dot(vec2(p.x,-p.y),exposureBand.xy));
 float gust=sin(p.x*.24+p.y*.16-time*1.5);
 float energy=(.055+.085*openWater)*(1.-.65*edge)*(1.+.16*gust);
 vec2 q=mat2(.93,-.37,.37,.93)*p;
 float filterSize=length(fwidth(q));
 float low=swell(q*vec2(.87,2.4)-time*vec2(.13,.65));
 float mid=swell(q*vec2(2.7,9.)+time*vec2(.46,-1.45))*(1.-smoothstep(.1,1.,filterSize));
 float fine=swell(p*vec2(8.,31.)-time*vec2(.44,2.6))*(1.-smoothstep(.02,.2,filterSize));
 energy*=1.-.96*smoothstep(.15,2.,filterSize);
 vec2 slope=vec2(low+fine*.65-mid*.32,low*.68+mid+fine*.63)*energy;
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec2 uv=mirrorCoord.xy/mirrorCoord.w;
 uv+=vec2(dot(slope,view.zx*vec2(-1.,1.)),dot(slope,view.xz))*vec2(.13,.47);
 vec3 reflected=texture2D(mirrorSampler,clamp(uv,.002,.998)).rgb;
 float fresnel=.12+.84*pow(1.-clamp(dot(view,n),0.,1.),4.);
 float flash=pow(max(0.,dot(reflect(-view,n),sunDirection)),580.);
 vec3 deep=mix(vec3(.02,.039,.031),vec3(.064,.069,.035),edge);
 vec3 c=mix(deep*(.05+.95*day)*(1.+low*.25),reflected*vec3(.71,.83,.82),fresnel)+sunlight*5.*flash;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}
