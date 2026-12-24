uniform sampler2D source;
uniform ivec2 axis;
void main(){
  ivec2 center=ivec2(gl_FragCoord.xy);
  vec4 fog=texelFetch(source,center,0);
  vec3 sum=fog.rgb*2.;
  float total=2.;
  for(int i=-1;i<=1;i+=2){
    ivec2 tap=clamp(center+i*axis,ivec2(0),textureSize(source,0)-1);
    vec4 other=texelFetch(source,tap,0);
    float w=fogWeight(fog.a,other.a);
    sum+=w*other.rgb;
    total+=w;
  }
  gl_FragColor=vec4(sum/total,fog.a);
}
