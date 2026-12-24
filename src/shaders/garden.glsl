// One response per shared plant design, with independent spray tips.
// The local +Y axis follows each stem from its planted root.
attribute vec4 plantBend;
uniform vec3 plantEye;
vec3 gardenLean(){
  vec2 root=instanceMatrix[3].xz;
  vec2 delta=root-plantEye.xz;
  float r2=dot(delta,delta);
  if(r2>=3600.)return vec3(0.);
  float fade=1.-smoothstep(35.*35.,60.*60.,r2);
  float lag=plantBend.y*.38;
  // The shared gust needs one texture sample. Small-scale motion
  // comes from the individual spray phases only in the near field.
  vec2 flow=windGust(root,windDrift-lag*windVelocity,plantBend.y*1.5);
  vec2 across=vec2(-flow.y,flow.x);
  vec2 lean=flow*(.24*plantBend.x);
  if(r2<35.*35.){
    float nearWeight=1.-smoothstep(15.*15.,35.*35.,r2);
    float phase=dot(root,vec2(.81,.57))+instanceMatrix[0].x+plantBend.w*6.2831853;
    // The flower head and its cane lean together. Only the blades
    // and leaf margins twist independently around the midrib.
    float sway=sin(phase-windTime*(4.8-2.7*plantBend.y));
    float flutter=sin(phase-windTime*8.7);
    lean+=nearWeight*(across*(.055*plantBend.x*sway)+
                       (flow*.34+across)*(.057*plantBend.z*flutter));
  }
  // Undo yaw and nonuniform instance scale to bend along the same
  // world direction even in a stretched border or a reflected view.
  mat2 axes=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
  lean*=fade;
  vec2 local=(lean*axes)*instanceMatrix[1].y/vec2(dot(axes[0],axes[0]),dot(axes[1],axes[1]));
  // Shorten the vertical projection as the stalk bows.
  return vec3(local.x,-.45*dot(lean,lean),local.y);
}
