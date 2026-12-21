vec3 p=center+renderOrigin;
float phase=p.x*.73+p.z*.51;
float flutter=sin(phase*7.+p.y*4.+clockTime*4.);
float bend=smoothstep(.65,3.,p.y);
center.xz+=bend*gust*(.062+.038*sin(phase+clockTime*1.7));
center.y+=bend*.015*flutter;
color.rgb*=1.+.055*flutter;
