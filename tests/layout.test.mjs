import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout, positionOf, landmarks } from '../src/layout.js';

const land = lon => lon>0;
const sites = layout(land);
const steering = sites.filter(s=>s.type==='steering');
const main = sites.filter(s=>s.type==='main');
const polar = sites.filter(s=>s.type==='polar');

test('12,000 unique nozzles: 2,000 steering + 10,000 propulsion',()=>{
  assert.equal(sites.length,12000);
  assert.equal(steering.length,2000);
  assert.equal(main.length+polar.length,10000);
  assert.equal(new Set(sites.map(s=>s.lon+','+s.lat)).size,12000);
  assert.ok(sites.every(s=>s.lon>=-180 && s.lon<180 && s.gain>0));
});

test('500 compact four-engine groups, covering the entire equator',()=>{
  const groups = Map.groupBy(steering,s=>s.group);
  assert.equal(groups.size,500);
  for (const group of groups.values()) {
    assert.equal(group.length,4);
    const base = positionOf(group[0]);
    for (const station of group) {
      const delta = positionOf(station).map((v,i)=>v-base[i]);
      assert.ok(Math.hypot(...delta)<.02);
      assert.ok(Math.abs(station.lat) < 7);
    }
  }
  assert.equal(new Set(steering.map(s=>Math.floor(s.lon/10))).size,36);
});

test('reproducible northern regions, weighted land preference and polar spokes',()=>{
  assert.deepEqual(layout(land),sites);
  assert.ok(main.every(s=>s.lat>=30 && s.lat<=65));
  assert.ok(main.filter(s=>land(s.lon)).length > main.length*.6);
  assert.ok(polar.every(s=>s.lat>66.56 && s.lat<90));
  assert.equal(new Set(polar.map(s=>Math.floor(s.lon/10))).size,36);
});

test('geographic anchors replace generated stations and match SphereGeometry orientation',()=>{
  for (const anchor of landmarks) {
    const found = sites.filter(s=>s.name===anchor.name);
    assert.equal(found.length,1);
    assert.equal(found[0].type,anchor.type);
    assert.deepEqual(positionOf(found[0]),positionOf(anchor));
  }
  for (const s of sites) {
    const [x,y,z] = positionOf(s);
    assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-12);
    assert.ok(Math.abs(Math.atan2(-z,x)*180/Math.PI-s.lon)<1e-9);
    assert.ok(Math.abs(Math.asin(y)*180/Math.PI-s.lat)<1e-9);
  }
});
