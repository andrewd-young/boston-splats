mat4 pose=modelMatrix*instanceMatrix;
float away=distance(leafEye,pose[3].xyz);
float fold=smoothstep(leafFold.x,leafFold.y,away);
transformed=mix(position,flatLeaf,fold);
// Shoots merge into fewer, larger ones once their leaves cover a few pixels.
// Each shrinks over a short distance and the rest keep the same leaf area.
float kept=mix(1.,leafMerge.z,smoothstep(leafMerge.x,leafMerge.y,away));
float rank=float(gl_InstanceID)/shootCount;
transformed*=clamp((kept-rank)*leafMerge.w+kept,0.,1.)*inversesqrt(kept);
vec3 p=(pose*vec4(transformed,1.)).xyz;
#include <breeze>
// Uniform scale. Apply world-space motion before Three projects the
// instance, so its lighting and shadow coordinates move together.
mat3 basis=mat3(pose);
transformed+=smoothstep(0.,1.1,transformed.x)*transpose(basis)*offset/dot(basis[0],basis[0]);
