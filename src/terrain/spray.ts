import * as T from "three";
import type { Landmark } from "../generation/neighborhood.ts";
import { random, xyz, grade } from "../generation/geography.ts";

// A single draw for the falling water and returning spray. Particle age
// advances on the GPU, so a tile never needs per-frame position uploads.
export function spray(
  flow: NonNullable<Landmark["cascade"]>,
  seconds: T.IUniform,
  night: T.IUniform,
) {
  const {
    origin: [x, z],
    spacing,
    count,
    reach,
    height,
    drop,
  } = flow;
  const rand = random("spillway:" + flow.origin);
  const positions = [],
    seeds = [];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 1600; k++) {
      positions.push(
        ...xyz(
          x,
          height + grade(x, z + ((count - 1) * spacing) / 2) - grade(x, z + i * spacing),
          z + i * spacing,
        ),
      );
      seeds.push(rand(), rand(), rand(), k < 1110 ? rand() : 1 + rand());
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new T.Float32BufferAttribute(seeds, 4));
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += reach + drop + 1;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      seconds,
      night,
      drop: { value: drop },
      reach: { value: reach },
      pixels: { value: 1 },
    },
    vertexShader: `
   attribute vec4 seed;
   uniform float seconds,drop,reach,pixels;
   varying float opacity,shine;
   void main(){
    vec3 p=position;
    float speed=sqrt(4.905/drop);
    float t=fract(seconds*speed+seed.x);
    float size;
    if(seed.w<1.){
      float mist=pow(seed.w,6.);
      float width=.018+t*t*(.05+.18*mist);
      p.x+=reach*t+width*(seed.y-.5);
      p.y-=drop*t*t;
      p.z+=(seed.z-.5)*(.22+width*1.7)+.009*sin(t*17.+seconds*8.);
      size=mix(.046,.013,mist);
      opacity=.24-.13*mist;
    }else{
      float life=.09+.36*pow(seed.w-1.,2.);
      t=fract(seconds/life+seed.x);
      float r=(.05+.53*t)*seed.y;
      p.x+=reach+.07+r*cos(6.283*seed.z);
      p.z+=r*sin(6.283*seed.z);
      p.y+=4.905*life*life*t*(1.-t)-drop;
      size=.012+.024*seed.y;
      opacity=.58*(1.-t*t);
    }
    vec4 eye=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*eye;
    float projected=size*pixels*projectionMatrix[1][1]/max(.1,-eye.z);
    gl_PointSize=clamp(projected,1.,54.);
    opacity*=min(1.,projected*projected);
    shine=.31+.47*seed.y+1.2*pow(seed.z,12.);
   }`,
    fragmentShader: `
   uniform float night;
   varying float opacity,shine;
   void main(){
     vec2 uv=gl_PointCoord*2.-1.;
     float a=opacity*(1.-smoothstep(.12,1.,dot(uv,uv)));
     gl_FragColor=vec4(mix(vec3(.83,.95,1.),vec3(.25,.19,.115),night)*shine,a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
  });
  const points = new T.Points(geometry, material);
  const viewport = new T.Vector4();
  points.onBeforeRender = (renderer) => {
    material.uniforms.pixels.value = renderer.getCurrentViewport(viewport).w * 0.5;
  };
  return points;
}
