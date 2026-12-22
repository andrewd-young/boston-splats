varying vec2 vUv;
uniform sampler2D source;
uniform vec2 axis;
// Separable Gaussian with pairs of adjacent taps combined by linear filtering.
void main(){
  vec3 light=texture2D(source,vUv).rgb*.13318;
  for(int i=1;i<=9;i+=2){
    float x=float(i);
    float a=exp(-x*x/18.);
    float b=exp(-(x+1.)*(x+1.)/18.);
    vec2 delta=axis*(x+b/(a+b));
    light+=.13318*(a+b)*(texture2D(source,vUv-delta).rgb+texture2D(source,vUv+delta).rgb);
  }
  gl_FragColor=vec4(light,1.);
}
