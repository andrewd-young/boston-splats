vec3 p=center+renderOrigin;
#include <breeze>
center+=offset;
color.rgb*=1.+.055*flutter;
// Leave the foreground silhouette to the folded leaves.
float d=distance(center,viewer);
float blend=smoothstep(4.,12.,d)*(1.-smoothstep(50.,75.,d));
scale*=max(.001,blend);
color.a*=blend;
shapeAmount=.69;
