import * as THREE from 'three';
import { OrbitControls } from '../vendor/examples/jsm/controls/OrbitControls.js';
import { ENGINE_COUNT } from './layout.js';

const byId = id => document.getElementById(id);
function icon(id,name,label) {
  const element = byId(id);
  element.setAttribute('aria-label',label);
  element.querySelector('use').setAttribute('href','./assets/icons.svg#'+name);
}

// Engine rumble, synthesized locally and only started by a user gesture.
function engineAudio() {
  const ctx = new AudioContext();
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(ctx.destination);
  const noise = ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
  const channel = noise.getChannelData(0);
  for (let i=0;i<channel.length;i++) channel[i] = 2*Math.random()-1;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.connect(filter).connect(volume);
  source.start();
  for (const hz of [47,47.35,71]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = hz;
    const mix = ctx.createGain();
    mix.gain.value = .05;
    osc.connect(mix).connect(volume);
    osc.start();
  }
  return (power) => {
    if (power) ctx.resume();
    volume.gain.setTargetAtTime(power*.62,ctx.currentTime,.13);
    filter.frequency.setTargetAtTime(90+power*280,ctx.currentTime,.24);
  };
}

export function controls(camera,canvas) {
  const orbit = new OrbitControls(camera,canvas);
  orbit.enableDamping = true;
  orbit.enablePan = false;
  orbit.dampingFactor = .085;
  orbit.minDistance = 1.44;
  orbit.maxDistance = 12;
  orbit.rotateSpeed = .55;
  orbit.zoomSpeed = .88;
  const state = {power:1,paused:false};
  const total = ENGINE_COUNT.toLocaleString('en-US');
  byId('count').textContent = total;
  document.querySelector('.total').textContent = '/ '+total;
  let move = null, audio, sound = false, hideTimer;
  const buttons = document.querySelectorAll('[data-view]');
  const views = {
    wide: new THREE.Vector3(0,0,5.2),
    orbit: new THREE.Vector3(.87,.27,2.51),
    equator: new THREE.Vector3(-1.35,-1.25,3.87),
    jets: new THREE.Vector3(2.74,2.14,2.56)
  };
  function active(view) {
    for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.view===view);
  }
  function setView(view) {
    active(view);
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = true;
    const start = new THREE.Spherical().setFromVector3(camera.position);
    const end = new THREE.Spherical().setFromVector3(views[view]);
    end.theta = start.theta + Math.atan2(Math.sin(end.theta-start.theta),Math.cos(end.theta-start.theta));
    move = {start,end,time:performance.now()};
  }
  orbit.addEventListener('start',()=>{ move = null; active(null); });
  for (const button of buttons) button.onclick = ()=>setView(button.dataset.view);
  byId('reset').onclick = ()=>setView('wide');
  canvas.ondblclick = byId('reset').onclick;
  state.update = (now) => {
    if (move) {
      const {start,end,time} = move;
      const t = THREE.MathUtils.smootherstep(now-time,0,1050);
      const mix = key => THREE.MathUtils.lerp(start[key],end[key],t);
      camera.position.setFromSphericalCoords(mix('radius'),mix('phi'),mix('theta'));
      if (t===1) move = null;
    }
    return orbit.update();
  };
  const updateSound = ()=>audio?.(sound && !state.paused && !document.hidden ? state.power : 0);
  byId('power').oninput = ({target})=>{
    state.power = target.valueAsNumber/100;
    byId('readout').value = target.value+'%';
    document.documentElement.style.setProperty('--power',target.value+'%');
    byId('count').textContent = state.power ? total : '0';
    document.body.classList.toggle('idle',!state.power);
    updateSound();
  };
  byId('play').onclick = ()=>{
    state.paused = !state.paused;
    if (state.paused) icon('play','Play','继续');
    else icon('play','Pause','暂停');
    updateSound();
  };
  byId('sound').onclick = ()=>{
    audio ??= engineAudio();
    sound = !sound;
    byId('sound').setAttribute('aria-pressed',sound);
    if (sound) icon('sound','Volume2','静音');
    else icon('sound','VolumeX','开启声音');
    updateSound();
  };
  document.addEventListener('visibilitychange',updateSound);
  document.addEventListener('fullscreenchange',()=>{
    if (document.fullscreenElement) icon('screen','Minimize','退出全屏');
    else icon('screen','Maximize','全屏');
  });
  byId('screen').hidden = !document.fullscreenEnabled;
  byId('screen').onclick = ()=>document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  function reveal() {
    if (!document.body.classList.contains('clean')) return;
    document.body.classList.add('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(()=>document.body.classList.remove('show'),1800);
  }
  byId('hud').onclick = ()=>{
    const hidden = document.body.classList.toggle('clean');
    byId('hud').setAttribute('aria-pressed',hidden);
    if (hidden) icon('hud','EyeOff','显示界面');
    else icon('hud','Eye','隐藏界面');
    reveal();
  };
  document.addEventListener('pointermove',reveal);
  canvas.addEventListener('pointerdown',reveal);
  document.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code==='Space' && e.target.tagName!=='BUTTON') { e.preventDefault(); byId('play').click(); }
    if (e.code==='KeyH' || (e.code==='Escape' && document.body.classList.contains('clean'))) byId('hud').click();
  });
  return state;
}
