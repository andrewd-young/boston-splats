varying vec2 vUv;
void main(){
 vec3 ray=sun/max(.06,sun.y);
 float stepY=thickness/24.;
 vec3 p=vec3(vUv.x,0.,vUv.y)*12288.+ray*(base+.5*stepY);
 float depth=0.;
 for(int i=0;i<24;i++){
   depth+=density(p);
   p+=ray*stepY;
 }
 float beam=exp(-.009*depth*stepY/max(.06,sun.y));
 gl_FragColor=vec4(beam);
}
