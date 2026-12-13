import * as THREE from 'three';
import { positionOf, STEERING_COUNT, PROPULSION_COUNT } from './layout.js';

function exportCSV(stations) {
  const region = {main:'北纬30–65度',polar:'北极圈',steering:'赤道带'};
  const rows = stations.map((s,i)=>[
    i+1, s.type==='steering' ? '转向' : '推进', region[s.type],
    s.name || '', s.lon.toFixed(5), s.lat.toFixed(5),
    s.group===undefined ? '' : s.group+1, s.name ? '地名近似' : '程序生成'
  ].join(','));
  rows.unshift('模拟编号,类型,分区,站名,经度(东正),纬度(北正),转向组号,坐标来源');
  const blob = new Blob(['\uFEFF',rows.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '行星发动机-模拟坐标.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export function labels(camera,globe,stations) {
  const overlay = document.getElementById('stations');
  const toggle = document.getElementById('pins');
  document.getElementById('main-count').textContent = PROPULSION_COUNT.toLocaleString('en-US');
  document.getElementById('steering-count').textContent = STEERING_COUNT.toLocaleString('en-US');
  document.getElementById('export').onclick = ()=>exportCSV(stations);
  const points = stations.filter(s=>s.name).map(site=>{
    const el = document.createElement('span');
    el.className = 'station';
    el.textContent = site.name;
    overlay.append(el);
    return {el,local:new THREE.Vector3(...positionOf(site)),west:site.type==='steering'};
  });
  function update() {
    if (overlay.hidden) return;
    const used = [];
    for (const {el,local,west} of points) {
      el.hidden = true;
      const point = local.clone().applyMatrix4(globe.matrixWorld);
      if (point.dot(camera.position)<1.03) continue; // behind horizon
      point.project(camera);
      const x = (1+point.x)*innerWidth/2, y = (1-point.y)*innerHeight/2;
      const pad = innerWidth<=770 && innerHeight>500 ? 164 : 90;
      if (x<5 || x>innerWidth-5 || y<75 || y>innerHeight-pad) continue;
      for (const left of [west,!west]) {
        const center = x+(left ? -68 : 68);
        if (center<51 || center>innerWidth-51 || (y<200 && center<260)) continue;
        if (used.some(p=>Math.abs(p.x-center)<104 && Math.abs(p.y-y)<30)) continue;
        used.push({x:center,y});
        el.style.left = (x+(left ? -26 : 26))+'px';
        el.style.top = y+'px';
        el.classList.toggle('west',left);
        el.hidden = false;
        break;
      }
    }
  }
  toggle.onclick = ()=>{
    overlay.hidden = !overlay.hidden;
    toggle.setAttribute('aria-pressed',!overlay.hidden);
    toggle.setAttribute('aria-label',overlay.hidden ? '显示站点' : '隐藏站点');
    update();
  };
  return update;
}
