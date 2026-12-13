// Film-inspired reconstruction, not an official coordinate list. Angles in
// degrees, east and north positive. Counts and regional splits are documented
// in README.md. Keep coordinates separate from intensity and LOD decisions.
export const STEERING_COUNT = 2000;
export const PROPULSION_COUNT = 10000;
export const ENGINE_COUNT = STEERING_COUNT + PROPULSION_COUNT;
const POLAR_COUNT = 1800;
const rad = Math.PI / 180;

// City or island reference positions, not surveyed engine locations.
export const landmarks = [
  {name:'苏拉威西三号', type:'steering', lon:120.3, lat:-1.6},
  {name:'新加坡一号', type:'steering', lon:103.82, lat:1.35},
  {name:'雅加达四号', type:'steering', lon:106.85, lat:-6.2},
  {name:'北京三号', type:'main', lon:116.4, lat:39.9},
  {name:'杭州一号', type:'main', lon:120.16, lat:30.27},
  {name:'喀什一号', type:'main', lon:75.99, lat:39.47},
  {name:'大阪三号', type:'main', lon:135.5, lat:34.7},
  {name:'巴黎一号', type:'main', lon:2.35, lat:48.86},
  {name:'开罗一号', type:'main', lon:31.24, lat:30.04},
  {name:'济南五号', type:'main', lon:117.12, lat:36.65},
  {name:'索契一号', type:'main', lon:39.72, lat:43.59},
  {name:'都灵二号', type:'main', lon:7.69, lat:45.07},
  {name:'柏林五号', type:'main', lon:13.41, lat:52.52},
  {name:'上海三号', type:'main', lon:121.47, lat:31.23},
  {name:'洛杉矶一号', type:'main', lon:-118.24, lat:34.05}
];

// Match Three's SphereGeometry: +X at Greenwich, north = +Y, east = -Z.
export function positionOf({lon,lat}) {
  const r = Math.cos(lat*rad);
  return [r*Math.cos(lon*rad),Math.sin(lat*rad),-r*Math.sin(lon*rad)];
}

export function layout(onLand) {
  let seed = 2159;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  }
  const jitter = extent => (random()*2-1)*extent;
  const sites = [];
  const wrap = lon => (lon+540)%360-180;

  // Irregular quadrilaterals; adjacent groups read as a single bank at orbital
  // distances. Stagger the three rows so no meridian becomes a solid line.
  const groups = STEERING_COUNT/4;
  const stations = landmarks.filter(s=>s.type==='steering');
  for (let i=0; i<groups; ++i) {
    const row = i%3-1;
    const column = Math.floor(i/9);
    const bank = Math.floor(i/3)%3;
    const lon = wrap((column + row*.32)*360/56 + (bank-1)*.7 + jitter(.15));
    const lat = row*2.83 + jitter(.39);
    for (let j=0; j<4; j++) {
      sites.push({type:'steering',group:i,
        lon:wrap(lon + (j%2 ? 1 : -1)*.16 + jitter(.062)),
        lat:lat + (j<2 ? 1 : -1)*.25 + jitter(.11),
        gain:(bank===1 ? 1 : .27) * (row ? 1 : .6) * (.35+random()*.8)});
    }
  }
  // Move entire quads, rather than adding extra engines outside the count.
  for (const anchor of stations) {
    let best, distance = Infinity;
    for (let i=0;i<STEERING_COUNT;i+=4) {
      const p = sites[i];
      const d = Math.hypot(p.lon-anchor.lon,p.lat-anchor.lat);
      if (!p.name && d<distance) { best=i; distance=d; }
    }
    const {lon,lat} = sites[best];
    for (const p of sites.slice(best,best+4)) {
      p.lon += anchor.lon-lon;
      p.lat += anchor.lat-lat;
    }
    Object.assign(sites[best],anchor);
  }

  // Mid-latitude lines follow parallels and meridians. Keep a sparser offshore
  // population. Weighted selection without replacement enforces the quota.
  const known = landmarks.filter(s=>s.type==='main');
  for (const p of known) sites.push({...p,gain:1});
  const candidates = [];
  for (let row=0;row<46;row++) {
    for (let col=0;col<360;col++) {
      const lat = 30+(row+.5+jitter(.38))*35/46;
      const lon = col-179.5+jitter(.39);
      if (known.some(p=>Math.hypot(p.lon-lon,p.lat-lat)<.32)) continue;
      const land = onLand(lon,lat);
      const weight = (land ? 1 : .22) * Math.cos(rad*lat);
      candidates.push({type:'main',lat,lon,land,rank:-Math.log(1-random())/weight,
        gain:.06+.94*random()**3});
    }
  }
  candidates.sort((a,b)=>a.rank-b.rank);
  sites.push(...candidates.slice(0,PROPULSION_COUNT-POLAR_COUNT-known.length));

  // A fan of spokes from the North Pole. Increase radial spacing towards the
  // center to avoid concentrating all the light into a single pixel.
  const spokes = 72, rings = POLAR_COUNT/spokes;
  for (let spoke=0;spoke<spokes;spoke++) {
    const angle = spoke*360/spokes + jitter(.55);
    for (let ring=0;ring<rings;ring++) {
      const distance = (ring+.5+jitter(.38))/rings;
      sites.push({type:'polar', lon:wrap(angle+jitter(.85)),
        lat:90-23.44*Math.pow(distance,.73), gain:.075+.925*random()**3});
    }
  }
  return sites;
}
