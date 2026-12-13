import * as THREE from 'three';

// Each strand starts just inside the polar surface so that the globe, not a
// screen-space mask, determines where the plume becomes visible when orbiting.
const vertexShader = /* glsl */ `
  attribute vec4 stream;
  attribute vec2 plume;
  uniform float flow, power;
  varying vec2 coord;
  varying float seed, strength, travel;
  void main() {
    vec3 axis = mat3(modelMatrix)*vec3(0.,1.,0.);
    vec3 offset = mat3(modelMatrix)*vec3(stream.x,0.,stream.y);
    float height = sqrt(1. - dot(offset,offset))-.018;
    float t = uv.y;
    float distance = t*stream.z*(.12+.88*power);
    float spread = 1.-.39*smoothstep(0.,1.55,distance);
    vec3 center = offset * spread + axis * (height+distance);
    vec3 lateral = cross(axis, cameraPosition-offset);
    vec3 side = lateral/max(length(lateral),.0001);
    float radius = stream.w*(.85+.94*t);
    seed = plume.x;
    strength = plume.y;
    travel = flow*(.21+.026*sin(seed));
    float drift = distance-travel;
    float bend = sin(drift*6.1 + seed) + .32*sin(drift*14.2 - seed*.5);
    vec3 pos = center + side*(position.x*radius + min(.059,distance*.055)*bend);
    coord = vec2(position.x,t);
    gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D turbulence;
  uniform float power;
  varying vec2 coord;
  varying float seed, strength, travel;
  vec2 noise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return texture2D(turbulence,(cell+.5+f)/128.).rg - .5;
  }
  void main() {
    float t = coord.y;
    vec2 p = vec2(t*9.-travel*3., coord.x*2.15)+seed*23.;
    // Advect large folds and small wisps at slightly different speeds. Thin
    // ridges of the warped noise field form luminous, interweaving filaments.
    vec2 warp = noise(p*.65 + vec2(0.,travel*.36));
    warp += .46*noise(p*1.8+warp+travel*.3);
    warp += .23*noise(p*4.+warp*2.-travel*.44);
    vec2 q = p + warp * vec2(1.,2.1);
    vec2 folds = noise(q*1.45) + .42*noise(q*3.6) + .16*noise(q*8.);
    float filaments = exp(-abs(folds.x)*22.) + .68*exp(-abs(folds.y)*23.);
    float width = coord.x + warp.y*.36;
    float envelope = exp(-width*width*4.5)*(1.-smoothstep(.68,1.,abs(coord.x)));
    float density = envelope * (.052+filaments*1.2+abs(folds.y)*.21);
    density *= pow(1.-t,2.35) * smoothstep(0.,.05,t) * (.78+warp.x);
    vec3 color = mix(vec3(.08,.93,1.28),vec3(.29,.58,.89),smoothstep(.01,.4,t));
    gl_FragColor = vec4(color * density * strength * power,1.);
  }
`;

export function wake(uniforms) {
  const rng = THREE.MathUtils.seededRandom;
  rng(3949);
  const data = new Uint8Array(128*128*4);
  for (let i=0;i<data.length;i++) data[i] = rng()*256;
  const noise = new THREE.DataTexture(data,128,128);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  const stream = [], plume = [];
  // Several uneven lobes merge into a long axial wake. Positions are in the
  // planet's local XZ plane, perpendicular to its spin axis.
  for (let i=0; i<19; i++) {
    const r = i<5 ? i*.044 : .34 + rng()*.44;
    const a = i*2.39996;
    const length = (i<5 ? 3.3 : 1.25) + rng()*.82;
    stream.push(r*Math.cos(a),r*Math.sin(a),length,.095+rng()*.12);
    plume.push(rng()*6.28, i<5 ? .96 : .38);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  const sheet = new THREE.PlaneGeometry(2,1,1,64);
  geometry.setIndex(sheet.index);
  geometry.setAttribute('position',sheet.attributes.position);
  geometry.setAttribute('uv',sheet.attributes.uv);
  geometry.setAttribute('stream',new THREE.InstancedBufferAttribute(new Float32Array(stream),4));
  geometry.setAttribute('plume',new THREE.InstancedBufferAttribute(new Float32Array(plume),2));
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms:{...uniforms,turbulence:{value:noise}}, vertexShader,fragmentShader,
    blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true
  }));
  mesh.frustumCulled = false;
  return mesh;
}
