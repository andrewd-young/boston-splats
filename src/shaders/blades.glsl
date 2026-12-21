vec3 root=instanceMatrix[3].xyz;
float fade=1.-smoothstep(7.,15.,distance(cameraPosition,root));
float gust=sin(root.x*.24+root.z*.16-clock*1.5);
float wave=sin(root.x*2.7+root.z*1.6-clock*3.);
vec3 transformed=position*fade;
float strength=position.y*position.y*(.55+gust+.37*wave)*fade;
transformed.xz+=vec2(.12,.24)*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz)*strength / length(instanceMatrix[0].xz);
