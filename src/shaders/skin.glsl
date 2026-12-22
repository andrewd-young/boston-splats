// Adapted from Mote's field, stones and skin stages (public/licenses/Mote.txt).
// Narrow waves fade to their mean instead of shimmering at grazing angles.
float soilWave(vec2 p,float width,float footprint){
  float keep=1.-smoothstep(.18,.72,footprint/width);
  return keep*(noiseAt(p/width)-.5);
}
// Smallest stone classes. Solve the top of the implicit stone for its
// gradient. Beyond the resolution limit retain the class's mean coverage.
void gravel(inout vec3 albedo,vec2 p,float cell,float share,float footprint){
  vec2 q=p/cell,id=floor(q);
  float tint=grain(id+cell*157.);
  vec2 centre=.28+.44*vec2(grain(id+17.),grain(id-51.));
  vec2 d=(fract(q)-centre)/(.18+.134*grain(id+95.));
  d.y*=1.24;
  float r2=dot(d,d);
  float keep=1.-smoothstep(.11,.55,footprint/cell);
  float exists=step(grain(id+25.9),share);
  float alpha=exists*(1.-smoothstep(.68,1.06,r2));
  vec3 stone=mix(vec3(.058,.047,.036),vec3(.28,.25,.21),tint);
  float edge=exists*smoothstep(.5,1.,r2)*(1.-smoothstep(1.,2.,r2));
  albedo*=1.-.47*edge*keep;
  albedo=mix(albedo,mix(vec3(.122,.109,.093),stone,keep),mix(.16*share,alpha,keep));
  slope=mix(slope,.82*d,keep*alpha);
  finishRough=mix(finishRough,.76,keep*alpha);
}
vec3 groundColour(vec2 p,bool bare,vec2 habitat,vec3 terrainNormal){
  float footprint=length(fwidth(p));
  float bank=habitat.g;
  float relief=1.-smoothstep(.89,.994,terrainNormal.y);
  float fine=soilWave(p,.23,footprint)+.65*soilWave(p,.057,footprint)+.45*soilWave(p,.014,footprint);
  float broad=soilWave(p,4.6,footprint)+.52*soilWave(p,1.1,footprint);
  float density=bare?0.:habitat.r;
  float grassMix=smoothstep(.36,.69,density+.28*fine-.16*relief);
  float wet=clamp(bank+.28*broad+.16*fine,0.,1.);
  float rock=clamp(.15+.86*bank+.36*relief+.55*broad+.29*fine,0.,1.)*(1.-grassMix);
  vec3 turf=layerFinish(grass,p/2.,.68,.96);
  vec3 tint=mix(vec3(.92,1.,.82),vec3(1.76,1.17,.76),smoothstep(.16,.62,1.-density));
  vec3 packedSoil=texture(earthNR,vec3(p/2.36,loam)).rgb;
  vec3 soil=texture(earth,vec3(p/2.36,loam)).rgb;
  vec3 moss=mix(vec3(.057,.081,.023),vec3(.114,.131,.04),noiseAt(p*1.62));
  soil=mix(soil,vec3(.121,.073,.04),.28);
  soil=mix(soil,moss,.53*wet*(1.-rock));
  slope=mix(normalSlope(packedSoil.rg)*1.24,slope,grassMix);
  finishRough=mix(packedSoil.b,finishRough,grassMix);
  vec3 colour=mix(soil,turf*tint,grassMix);
  colour=deposit(colour,p,.54*rock);
  colour*=clamp(.96+.57*broad+.48*fine,.36,1.48);
  colour*=1.-.37*wet;
  finishRough*=1.-.32*wet;
  gravel(colour,p,.048,rock,footprint);
  gravel(colour,p,.016,.73*rock,footprint);
  gravel(colour,p,.005,.47*rock,footprint);
  return colour;
}
