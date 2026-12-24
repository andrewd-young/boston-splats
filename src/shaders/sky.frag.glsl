varying vec3 direction;
uniform sampler2D airTable,cloudView,priorView;
uniform vec3 horizon,sun,sunlight,shift,oldShift;
uniform float day,twilight,cloudBlend;

vec4 clouds(sampler2D atlas,vec3 ray,vec3 delta){
 vec3 r=normalize(ray+delta*max(0.,ray.y)/1620.);
 vec2 uv=vec2(.5+atan(r.z,r.x)*.15915494,asin(clamp(r.y,0.,1.))*.63661977);
 // Resolve the interleaved march with a small tent filter. Longitude
 // wraps across the seam and both poles clamp to the nearest row.
 vec2 d=.53/vec2(textureSize(atlas,0));
 vec4 c=.25*(texture2D(atlas,uv+d)+texture2D(atlas,uv-d)
            +texture2D(atlas,uv+vec2(d.x,-d.y))+texture2D(atlas,uv+vec2(-d.x,d.y)));
 return vec4(8.*c.rgb*c.rgb,c.a);
}
void main(){
 vec3 ray=normalize(direction);
 float mu=clamp(dot(ray,sun),-1.,1.);
 float h=max(0.,ray.y);
 float width=float(textureSize(airTable,0).x);
 float u=(sqrt(h)*(width-1.)+.5)/width;
 vec3 molecular=texture2D(airTable,vec2(u,.25)).rgb;
 vec3 aerosol=texture2D(airTable,vec2(u,.75)).rgb;
 vec3 scatter=1.85*(1.+mu*mu)*molecular+.66*aerosol/pow(1.58-1.5*mu,1.5);
 vec3 air=mix(vec3(.004,.009,.026),scatter,day);
 air=mix(horizon,air,smoothstep(0.,.24,h));
 air+=twilight*vec3(1.32,.41,.085)*pow(max(mu,0.),6.)*exp(-6.*h);
 air+=sunlight*(.0012/(1.0004-mu)+42.*smoothstep(.999981,.999995,mu));
 vec4 layer=clouds(cloudView,ray,shift);
 if(cloudBlend<1.)layer=mix(clouds(priorView,ray,oldShift),layer,cloudBlend);
 gl_FragColor=vec4(layer.rgb+layer.a*air,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
