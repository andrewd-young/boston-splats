// Each crown is a unit-height object standing on its own root.
vec3 tree=modelMatrix[3].xyz;
float relativeHeight=clamp((p.y-tree.y)/modelMatrix[1].y,0.,1.);
float detail=1.-smoothstep(12.,42.,distance(leafEye,pose[3].xyz));
// Average over two metres so small eddies cannot shake the entire crown.
vec2 sway=windAt(tree.xz,.42,2.);
float phase=dot(p-tree,vec3(1.37,.63,1.12))+dot(tree.xz,vec2(.51,.29));
float pulse=sin(phase-windTime*2.65-relativeHeight*.9);
float flutter=sin(phase*6.3+p.y*4.1-windTime*10.3);
float flex=relativeHeight*(.58+.42*relativeHeight);
vec3 offset=vec3(0.);
offset.xz=flex*(sway*.116+vec2(-sway.y,sway.x)*(.034*pulse));
offset.y=flex*(.023*pulse+detail*.016*flutter)*length(sway);
