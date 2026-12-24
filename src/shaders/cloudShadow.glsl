uniform sampler2D solarMap;
uniform vec2 cloudTravel,solarSlope;
uniform float shadowStrength;
float cloudSun(vec3 p){
 vec2 uv=(p.xz-cloudTravel-p.y*solarSlope)/12288.;
 return mix(1.,texture2D(solarMap,uv).r,shadowStrength);
}
