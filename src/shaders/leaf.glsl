float fold=smoothstep(13.,23.,distance(leafEye,instanceMatrix[3].xyz));
transformed=mix(position,flatLeaf,fold);
vec3 p=(instanceMatrix*vec4(transformed,1.)).xyz;
#include <breeze>
// Uniform instance scale. Apply world-space motion before Three projects
// the instance, so its lighting and shadow coordinates move together.
mat3 basis=mat3(instanceMatrix);
transformed+=smoothstep(0.,1.1,transformed.x)*transpose(basis)*offset/dot(basis[0],basis[0]);
