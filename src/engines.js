import * as THREE from 'three';
import { wake } from './wake.js';
import { positionOf } from './layout.js';

// This one-bit mask covers latitudes 30–65 N at two pixels per degree.
// Use it on all devices, regardless of the resolution of the visible texture.
export function landMask(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  const map = ctx.getImageData(0,0,image.width,image.height).data;
  return (lon,lat) => {
    const i = 4 * (Math.floor((lon+180)*2) + image.width*Math.floor((65-lat)*2));
    return map[i] > 127;
  };
}

function attributes(stations) {
  const positions = [], directions = [], profiles = [];
  const random = THREE.MathUtils.seededRandom;
  random(2159);
  for (const station of stations) {
    const [x,y,z] = positionOf(station);
    const g = station.gain;
    positions.push(x,y,z);
    if (station.type==='steering') {
      // A tangential jet canted slightly away from the sphere.
      directions.push(z+x*.48,.018*y,-x+z*.48);
      profiles.push(.018+.03*g,.005+.003*g,.48*g,random());
    } else {
      const polar = station.type==='polar';
      directions.push(.026*x,1,.026*z);
      const ramp = THREE.MathUtils.smoothstep(station.lat,30,61);
      const power = polar ? .46 : (.12+.28*ramp) * (station.land===false ? .53 : 1.);
      profiles.push((.024+.191*g**1.4)*(polar ? 1.38 : .58),.002+.003*g,
        power*g,random());
    }
  }
  return { positions, directions, profiles };
}

const exhaustVertex = /* glsl */ `
  attribute vec3 source, direction;
  attribute vec4 profile;
  uniform float time, power, pixels;
  varying vec2 coord;
  varying float energy;
  void main() {
    vec3 nozzle = (modelMatrix * vec4(source*1.001,1.)).xyz;
    vec3 axis = normalize(mat3(modelMatrix)*direction);
    vec3 side = normalize(cross(axis,cameraPosition-nozzle));
    float pulse = sin(6.28*profile.w+time*(3.+profile.w*4.));
    float len = profile.x*(.08+.92*power)*(.94+.06*pulse);
    float t = uv.y;
    vec3 pos = nozzle + axis*len*t;
    float pixel = distance(cameraPosition,pos)/pixels;
    float width = profile.y * (1.+.52*t);
    float span = max(width,pixel*1.12);
    pos += side * position.x * span;
    energy = profile.z * (.87+.13*pulse) * (width/span);
    coord = vec2(position.x,t);
    gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
  }
`;
const exhaustFragment = /* glsl */ `
  uniform float power;
  varying float energy;
  varying vec2 coord;
  void main() {
    float x = coord.x, t = coord.y;
    float core = exp(-x*x*7.-t*5.);
    float flame = exp(-x*x*3.) * pow(1.-t,2.);
    vec3 light = vec3(.65,1.64,2.26)*core + vec3(.047,.8,1.29)*flame;
    gl_FragColor = vec4(light*energy*power,1.);
  }
`;

const glowVertex = /* glsl */ `
  attribute vec4 profile;
  uniform float time, pixels;
  varying float gain;
  void main() {
    vec4 pos = modelViewMatrix * vec4(position * 1.003,1.);
    float size = profile.y * pixels/(-pos.z)*5.8;
    vec3 normal = normalize(mat3(modelViewMatrix) * position);
    float visible = smoothstep(-.025,.055,dot(normal,normalize(-pos.xyz)));
    gain = visible * profile.z * (.82+.18*sin(time*4.+profile.w*32.)) * min(1.,size*.37);
    gl_PointSize = clamp(size,2.,160.);
    gl_Position = projectionMatrix * pos;
  }
`;
const glowFragment = /* glsl */ `
  uniform float power;
  varying float gain;
  void main() {
    vec2 p = gl_PointCoord - .5;
    float d = dot(p,p);
    vec3 halo = vec3(.035,.45,.87)*exp(-d*24.);
    vec3 core = vec3(.84,1.66,2.1)*exp(-d*196.);
    gl_FragColor = vec4((halo+core)*gain*power,1.);
  }
`;

export function engines(uniforms,stations) {
  const {positions, directions, profiles} = attributes(stations);
  const opts = { uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending };
  const geometry = new THREE.InstancedBufferGeometry();
  const strip = new THREE.PlaneGeometry(2,1);
  geometry.setIndex(strip.index);
  geometry.setAttribute('position',strip.attributes.position);
  geometry.setAttribute('uv',strip.attributes.uv);
  geometry.setAttribute('source',new THREE.InstancedBufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute('direction',new THREE.InstancedBufferAttribute(new Float32Array(directions),3));
  geometry.setAttribute('profile',new THREE.InstancedBufferAttribute(new Float32Array(profiles),4));
  const columns = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    ...opts, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:exhaustVertex, fragmentShader:exhaustFragment
  }));
  columns.frustumCulled = false;
  const base = new THREE.BufferGeometry();
  base.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  base.setAttribute('profile',new THREE.Float32BufferAttribute(profiles,4));
  const sparks = new THREE.Points(base,new THREE.ShaderMaterial({
    ...opts, depthTest:false, vertexShader:glowVertex, fragmentShader:glowFragment
  }));
  const group = new THREE.Group();
  group.add(columns,sparks,wake(uniforms));
  return group;
}
