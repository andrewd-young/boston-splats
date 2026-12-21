varying vec3 direction;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sun;
void main(){
  vec3 ray=normalize(direction);
  float alignment=max(0.,dot(ray,sun));
  float altitude=pow(max(ray.y,0.),.55);
  vec3 sky=mix(horizon,zenith,1.-exp(-3.1*altitude));
  sky+=vec3(1.,.82,.57)*(.16*pow(alignment,9.)+1.2*pow(alignment,180.)+15.*smoothstep(.99998,.999995,alignment));
  gl_FragColor=vec4(sky,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
