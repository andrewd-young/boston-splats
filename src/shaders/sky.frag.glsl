varying vec3 direction;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sun;
float cloud(vec2 p){
 vec2 f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 k=floor(p);
 vec4 s=fract(sin(dot(k,vec2(37.,91.))+vec4(0.,37.,91.,128.))*2185.);
 return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y);
}
void main(){
  vec3 ray=normalize(direction);
  float alignment=max(0.,dot(ray,sun));
  float altitude=pow(max(ray.y,0.),.55);
  vec3 sky=mix(horizon,zenith,1.-exp(-3.1*altitude));
  vec2 p=ray.xz*vec2(1.9,3.5)/(max(ray.y,0.)+.12);
  float vapor=.52*cloud(p)+.25*cloud(p*2.24)+.14*cloud(p*4.6)+.09*cloud(p*9.);
  sky=mix(sky,vec3(1.05,1.02,.99),smoothstep(.53,.8,vapor)*.52*smoothstep(.02,.21,ray.y));
  sky+=vec3(1.,.82,.57)*(.16*pow(alignment,9.)+1.2*pow(alignment,180.)+15.*smoothstep(.99998,.999995,alignment));
  gl_FragColor=vec4(sky,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
