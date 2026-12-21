float phase=p.x*.73+p.z*.51;
float flutter=sin(phase*7.+p.y*4.+clockTime*4.);
float bend=smoothstep(.65,3.,p.y);
vec3 offset=vec3(0.);
offset.xz=bend*gust*(.06+.069*sin(phase+clockTime*1.7));
offset.y=bend*.026*flutter;
offset.xz+=vec2(.046,.095)*bend*sin(p.x*.24+p.z*.16-clockTime*1.5-.37);
