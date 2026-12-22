varying vec3 direction;
uniform sampler2D clouds;
uniform vec3 horizon,zenith,sun,sunlight;
uniform float day,twilight;

void main(){
  vec3 ray=normalize(direction);
  float mu=clamp(dot(ray,sun),-1.,1.);
  float h=max(0.,ray.y);
  // The photographed clouds stay in world space. Extract opacity from the
  // neutral component, suppressing the capture's original solar highlight.
  float u=.5951+(atan(ray.z,ray.x)-1.87)*.15915494;
  float v=asin(min(1.,h))*.63661977;
  // Wrap longitude derivatives too, so the branch cut cannot select a coarse mip.
  vec2 du=fract(vec2(dFdx(u),dFdy(u))+.5)-.5;
  vec3 texel=textureGrad(clouds,vec2(u,v),vec2(du.x,dFdx(v)),vec2(du.y,dFdy(v))).rgb;
  vec3 source=4.*pow(texel,vec3(3.125));
  float cloud=smoothstep(.095,.87,source.r-.36*source.b);
  cloud*=smoothstep(.012,.19,h)*smoothstep(.015,.105,length(vec2(u-.5951,v-.53223)));
  // Broad molecular sky, amber horizon and a narrow forward scattering lobe.
  float forward=pow(max(mu,0.),6.);
  vec3 air=mix(horizon,zenith,1.-exp(-5.2*h));
  air+=twilight*vec3(1.32,.41,.085)*forward*exp(-6.*h);
  vec3 silver=mix(vec3(.009,.013,.027),vec3(1.38,1.42,1.45),day);
  silver=mix(silver,vec3(1.6,.5,.18)*(.42+forward),twilight);
  vec3 sky=mix(air,silver*(.55+.53*min(1.,source.g)),cloud*.94);
  float glow=.018/(1.016-mu)+.0012/(1.0004-mu);
  sky+=sunlight*(glow+42.*smoothstep(.999981,.999995,mu))*(1.-.95*cloud);
  gl_FragColor=vec4(sky,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
