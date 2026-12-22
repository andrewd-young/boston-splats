// Intersect a unit direction with Mote's superellipsoid and differentiate
// its implicit field. Field axes are rotated together with the gradient.
float power=site.w;
vec3 q=position*pow(dot(pow(abs(position),vec3(power)),vec3(1.)),-1./power);
vec3 objectNormal=sign(q)*pow(abs(q),vec3(power-1.))/radii;
mat2 turn=mat2(rock.x,-rock.y,rock.y,rock.x);
// A small shear tips the top independently of the long axis.
vec2 lean=rock.zw-.45;
q.y+=dot(q.xz,lean)*.42;
objectNormal.xz-=.42*lean*radii.y/radii.xz*objectNormal.y;
objectNormal.xz=turn*objectNormal.xz;
vec3 offset=q*radii;
offset.xz=turn*offset.xz;
vec3 stonePosition=site.xyz+offset;
stonePosition.y-=smoothstep(7.,15.,distance(viewer,site.xyz))*radii.y*1.35;
