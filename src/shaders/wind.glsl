uniform sampler2D windNoise;
uniform vec2 windVelocity,windDrift;
uniform float windTime;

// About 16 m between broad gusts. Smaller eddies travel more slowly
// near the ground. Delay is in seconds, measured back along the flow.
vec2 windGust(vec2 point,vec2 travel,float lod){
  vec2 broad=textureLod(windNoise,(point-travel)/128.,lod).rg*2.-1.;
  return windVelocity*.19+broad*.86;
}
vec2 windAt(vec2 point,float delay,float lod){
  vec2 travel=windDrift-delay*windVelocity;
  vec2 eddy=textureLod(windNoise,(point-.73*travel)/32.,lod+1.).rg*2.-1.;
  return windGust(point,travel,lod)+eddy*.32;
}
