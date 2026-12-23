const float paneParallax=.016;
// Keep the near-pane parallax, but limit the offset to half a unit ray.
// At grazing angles an unbounded offset can cancel or reverse the ray.
vec3 probeDirection(vec3 ray,vec3 offset){
  return ray + offset*inversesqrt(1.+4.*dot(offset,offset));
}
