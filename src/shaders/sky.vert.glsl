varying vec3 direction;
void main(){
  direction=position;
  gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
}
