import * as THREE from 'three';

export function sky(uniforms) {
  const space = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(80,80,48),new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D galaxy;
      void main() {
        vec3 stars = texture2D(galaxy, vUv, 2.8).rgb;
        vec3 color = vec3(.009,.014,.024) + stars * vec3(.56,.69,.85);
        gl_FragColor = vec4(color*color,1.);
      }
    `
  }));
  dome.rotation.set(.015, Math.PI/2+.075, -.32, 'ZXY');
  dome.renderOrder = -2;
  space.add(dome);

  // The sun is placed on the sky, behind the globe. Depth testing eclipses
  // the disc, while the tangent distance controls its surrounding haze.
  const sunrise = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 coord;
      varying float visibility;
      void main() {
        vec3 ray = normalize(vec3(-.187,.049,-.98));
        coord = position.xy;
        visibility = smoothstep(.945,1.015,length(cross(ray,cameraPosition)));
        visibility = max(visibility,step(0.,dot(cameraPosition,ray)));
        vec3 center = mat3(viewMatrix) * ray;
        gl_Position = projectionMatrix * vec4(48.*(center + vec3(coord*.24,0.)),1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 coord;
      varying float visibility;
      void main() {
        float d = length(coord);
        float glow = .002/(d*d+.00019);
        float flare = .55*exp(-abs(coord.y)*540.-abs(coord.x)*4.);
        vec3 light = vec3(1.,.45,.145)*(glow + .085*exp(-d*4.5));
        light += vec3(1.,.74,.49) * (flare + 9.*exp(-d*d*6400.));
        gl_FragColor = vec4(light * (1.-smoothstep(.62,1.,d)) * visibility,1.);
      }
    `
  }));
  sunrise.frustumCulled = false;
  space.add(sunrise);

  // Very small stars get lost when the sky map is filtered. Replace them with
  // point sources of different magnitudes, independent of the sphere's UVs.
  const rng = THREE.MathUtils.seededRandom;
  rng(101);
  const coords = [], stars = [];
  for (let i=0; i<95000; ++i) {
    const a = rng() * Math.PI * 2, y = rng()*2-1, r = Math.sqrt(1-y*y);
    coords.push(70*r*Math.cos(a),70*y,70*r*Math.sin(a));
    stars.push(Math.pow(rng(),7),rng(),rng());
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  points.setAttribute('star',new THREE.Float32BufferAttribute(stars,3));
  space.add(new THREE.Points(points,new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 star;
      uniform float dpi;
      varying vec3 vStar;
      void main() {
        vStar = star;
        gl_PointSize = (2.4 + star.x * star.x * 4.) * dpi;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vStar;
      void main() {
        vec2 p = gl_PointCoord-.5;
        float d = dot(p,p);
        float core = exp(-d*73.) + .035*exp(-d*16.);
        vec3 tint = mix(vec3(.56,.75,1.),vec3(1.,.83,.62),vStar.y);
        gl_FragColor = vec4(tint*core*(.055+vStar.x*.72)*(.15+vStar.z),1.);
      }
    `
  })));
  return space;
}
