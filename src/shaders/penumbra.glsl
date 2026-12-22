#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
uniform vec2 sunDepthSteps;
// PCF samplers expose comparisons, not raw depths. Probe two planes toward
// the sun in opposing pairs. Only distant blockers survive both tests.
float streetShadow(sampler2DShadow atlas,vec2 size,float intensity,float bias,float radius,vec4 coord){
  vec3 p=coord.xyz/coord.w;
  float edge=max(abs(p.x-.5),abs(p.y-.5));
  if(edge>=.5||p.z>=1.)return 1.;
  p.z+=bias;
  vec2 stepUV=1./size;
  vec2 a=vec2(1.12,.52)*stepUV,b=vec2(-.88,1.91)*stepUV;
  float clear=texture(atlas,p+vec3(a,-sunDepthSteps.x))
             +texture(atlas,p+vec3(-a,-sunDepthSteps.x))
             +texture(atlas,p+vec3(b,-sunDepthSteps.y))
             +texture(atlas,p+vec3(-b,-sunDepthSteps.y));
  // A stable, symmetric disk. Keep a sharp core where the caster touches
  // the receiver and let distant rooflines spread over several texels.
  vec2 r=stepUV*radius*mix(1.76,.37,clear*.25);
  vec2 u=vec2(.92,.39)*r,v=vec2(-.39,.92)*r;
  float light=.28*texture(atlas,p)+.18*(
      texture(atlas,p+vec3(u,0.))+texture(atlas,p-vec3(u,0.))
     +texture(atlas,p+vec3(v,0.))+texture(atlas,p-vec3(v,0.)));
  float shade=(1.-light)*intensity*(1.-smoothstep(.39,.49,edge));
  return 1.-shade;
}
#else
#define streetShadow getShadow
#endif
