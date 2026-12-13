import * as THREE from 'three';
import { planet, moon } from './planet.js';
import { sky } from './sky.js';
import { engines, landMask } from './engines.js';
import { layout } from './layout.js';
import { controls } from './controls.js';
import { optics } from './optics.js';
import { labels } from './labels.js';

const status = document.getElementById('status');
const canvas = document.getElementById('space');

async function start() {
  const renderer = new THREE.WebGLRenderer({canvas, powerPreference:'high-performance'});
  const camera = new THREE.PerspectiveCamera(36,1,.03,120);
  camera.position.set(0,0,5.2);
  const scene = new THREE.Scene();
  const state = controls(camera,canvas);
  const effects = optics(renderer);
  const uniforms = {
    time:{value:0}, flow:{value:0}, power:{value:1}, dpi:{value:1}, pixels:{value:1},
    sun:{value:new THREE.Vector3(-.55,.17,-.84).normalize()}
  };
  const loader = new THREE.TextureLoader();
  const compact = matchMedia('(pointer: coarse)').matches || renderer.capabilities.maxTextureSize < 4096;
  const images = new THREE.ImageLoader();
  const [land] = await Promise.all([images.loadAsync('./assets/land.png'),
    ...['earth','clouds','lights','galaxy','moon'].map(async name=>{
      const folder = compact && name!=='moon' ? 'small/' : '';
      const map = await loader.loadAsync('./assets/'+folder+name+'.webp');
      map.wrapS = THREE.RepeatWrapping;
      map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      uniforms[name] = {value:map};
    })
  ]);
  const globe = planet(uniforms);
  const stations = layout(landMask(land));
  const updateLabels = labels(camera,globe,stations);
  const fleet = engines(uniforms,stations);
  globe.add(fleet);
  scene.add(sky(uniforms),moon(uniforms),globe);

  let dirty = true;
  function resize() {
    const w = innerWidth, h = innerHeight;
    const dpi = Math.min(devicePixelRatio,2,Math.sqrt((compact ? 1350000 : 3200000)/(w*h)));
    renderer.setPixelRatio(dpi);
    renderer.setSize(w,h,false);
    effects.resize(canvas.width,canvas.height);
    const aspect = w/h;
    // Tall screens need the exhaust to travel upwards, not out of the frame.
    globe.rotation.z = -Math.PI/2 + 1.13*(1-THREE.MathUtils.smoothstep(aspect,.45,1.1));
    const field = Math.max(1, .80/aspect);
    camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(.325*field));
    camera.setViewOffset(w,h,aspect>1 ? .091*w : .024*w,aspect<.8 ? -.042*h : .01*h,w,h);
    uniforms.pixels.value = canvas.height*camera.projectionMatrix.elements[5]*.5;
    uniforms.dpi.value = dpi;
    dirty = true;
  }
  resize();
  window.addEventListener('resize',resize);
  let last = performance.now();
  function draw(now) {
    const dt = Math.min((now-last)*.001,.1);
    last = now;
    const changed = state.update(now);
    const power = uniforms.power;
    if (state.paused && !changed && !dirty && power.value===state.power) return;
    const cameraMoved = dirty || changed;
    dirty = false;
    if (!state.paused) {
      uniforms.time.value += dt;
      uniforms.flow.value += dt * (.52 + .63 * power.value);
    }
    power.value = THREE.MathUtils.damp(power.value,state.power,6,dt);
    if (Math.abs(power.value-state.power)<.001) power.value = state.power;
    fleet.visible = power.value>0;
    effects.render(scene,camera);
    if (cameraMoved) updateLabels();
  }
  draw(last);
  status.hidden = true;
  renderer.setAnimationLoop(draw);
}

start().catch(error=>{
  console.error(error);
  status.classList.add('error');
  status.textContent = '无法载入场景，请确认浏览器已启用 WebGL，且本地贴图可以访问。';
});
