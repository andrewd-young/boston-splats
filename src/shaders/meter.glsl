uniform samplerCube surroundings;
uniform mat4 inverseProjection,cameraWorld;
uniform sampler2D exposureRange;
uniform float adaptation;
void main(){
  // Same 8 x 6 pixel centres as the view meter. Average logarithmic
  // luminance so a single bright window cannot dominate the reading.
  float sum=0.;
  for(int y=0;y<6;y++)for(int x=0;x<8;x++){
    vec2 uv=(vec2(x,y)+.5)/vec2(8.,6.);
    vec3 ray=(inverseProjection*vec4(uv*2.-1.,1.,1.)).xyz;
    vec3 radiance=textureLod(surroundings,mat3(cameraWorld)*ray,4.).rgb;
    float luminance=dot(radiance,vec3(.2126,.7152,.0722));
    sum+=clamp(log2(max(luminance,.004)),-8.,2.);
  }
  float goal=clamp(exp2((-3.1-sum/48.)*.21),.82,1.22);
  // Encode start and goal in steps of .002 in a single RGBA8 texel.
  vec2 previous=texelFetch(exposureRange,ivec2(0),0).rg;
  float start=adaptation<0.?100./255.:mix(previous.r,previous.g,adaptation);
  gl_FragColor=vec4(start,(goal-.8)/.51,0.,1.);
}
