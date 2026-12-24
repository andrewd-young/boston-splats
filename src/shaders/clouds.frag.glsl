varying vec2 vUv;
uniform vec3 cloudOrigin,sunlight,horizon,zenith;
uniform float twilight;
void main(){
 float a=(vUv.x-.5)*6.2831853,b=vUv.y*1.5707963;
 vec3 ray=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
 float fade=smoothstep(.035,.21,ray.y);
 if(fade==0.||coverage<=0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 float mu=max(0.,dot(ray,sun));
 float forward=.48+.22*mu*mu+.025/pow(1.06-mu,1.45);
 // Spend more samples on long grazing paths. A fixed interleaved
 // offset breaks up the strata without introducing temporal noise.
 int steps=30+int(22.*(1.-smoothstep(.08,.36,ray.y)));
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float ds=thickness/(float(steps)*ray.y);
 vec3 p=cloudOrigin+ray*((base-cloudOrigin.y)/ray.y+mix(.5,jitter,.34)*ds);
 float T=1.;
 vec3 L=vec3(0.);
 for(int i=0;i<steps;i++){
   float d=density(p);
   if(d>0.){
     float depth=0.;
     for(int j=0;j<4;j++){
       float t=float(j);
       depth+=density(p+sun*(28.+t*(62.+34.*t)))*(62.+68.*t);
     }
     float h=(p.y-base)/thickness;
     vec3 ambient=mix(horizon*.245+zenith*.29,horizon*.65+zenith*.57,h);
     vec3 beam=sunlight*(forward*1.86*exp(-.011*depth)+.45*exp(-.002*depth));
     beam+=twilight*vec3(.68,.19,.055)*(.3+mu*mu)*(.5+h);
     float absorb=1.-exp(-d*ds*.009);
     L+=T*absorb*(ambient+beam);
     T*=1.-absorb;
     if(T<.008)break;
   }
   p+=ray*ds;
 }
 // Square-root packing preserves dusk gradients on ordinary RGBA8 targets.
 gl_FragColor=vec4(sqrt(L*fade*.125),mix(1.,T,fade));
}
