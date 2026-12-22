uniform sampler2D sprayMap;
varying vec2 tex;
varying float height;
void main(){
  // Low-pass coverage before rasterization. Neighboring fans add optical
  // depth, including at their edges where a hard cutoff would pop.
  float cover=texture2D(sprayMap,tex,.7).a;
  vec4 above=smoothstep(vec4(0.),vec4(3.),height-vec4(0.,4.,8.,12.));
  gl_FragColor=above*(.29*cover);
}
