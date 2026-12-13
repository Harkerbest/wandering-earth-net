import * as THREE from 'three';

const surfaceVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPoint, vNormal;
  void main() {
    vUv = uv;
    vPoint = (modelMatrix * vec4(position, 1.)).xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.);
  }
`;

const surfaceFragment = /* glsl */ `
  uniform sampler2D earth, clouds, lights;
  uniform vec3 sun;
  uniform float time, power;
  varying vec3 vPoint, vNormal;
  varying vec2 vUv;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vPoint);
    float mu = clamp(dot(N,V), 0., 1.);
    float S = dot(N,sun);
    float day = smoothstep(-.18,.38,S);
    float direct = sqrt(max(S,0.));
    float rim = 1. - mu;
    vec3 albedo = texture2D(earth,vUv).rgb;
    float sea = smoothstep(.01,.14,albedo.b-albedo.g);
    float height = dot(albedo, vec3(.28,.6,.12));
    vec3 land = vec3(.38,.48,.57) * pow(height * 1.47,1.6);
    vec3 water = vec3(.026,.137,.27) * albedo.b * 2.;
    vec3 ground = mix(land,water,sea);
    // Moving cloud cover, displaced shadows and a small amount of self-shadowing.
    vec2 cloudUv = vUv + vec2(time * .00013,0.);
    float density = texture2D(clouds,cloudUv).r;
    float edge = texture2D(clouds,cloudUv+vec2(-.0007,.0013)).r;
    float shadow = texture2D(clouds,cloudUv+vec2(-.0018,.003)).r;
    float cover = smoothstep(.04,.96,density);
    float relief = clamp(1. + (density-edge)*1.75,.45,1.4);
    float spec = pow(max(0.,dot(normalize(sun+V),N)),75.) * sea;
    vec3 reflected = ground * (1. - shadow * .68) + vec3(1.,.92,.84) * spec * .28;
    reflected = mix(reflected,vec3(.89,.94,1.) * relief,cover);
    vec3 lit = reflected * (vec3(.11,.19,.31) * day + direct * vec3(1.25,1.11,.99));
    lit += (.12 + reflected * .55) * vec3(.067,.14,.26);
    lit += vec3(.15,.36,.7) * (day * .43 + .09) * rim;
    vec3 color = lit*lit;
    float city = texture2D(lights,vUv).r;
    color += vec3(1.,.58,.23) * pow(city,1.22) * (.94 - .85*day) * (1. - .74*cover);
    // Scattering from the engine canopy onto the nearby ice and clouds.
    float cap = smoothstep(.66,.93,vUv.y);
    float spill = cap * (.07+.34*density+.10*city) * power * (1.+rim);
    color += vec3(.009,.117,.19) * spill;
    // Thin limb scattering, with a narrow white-hot edge on the sunward side.
    color += vec3(.06,.34,.72) * (.026 + .77*day) * pow(rim,5.7);
    color += vec3(.46,.85,1.) * (.1 + day*1.6) * pow(rim,13.);
    gl_FragColor = vec4(color,1.);
  }
`;

const atmosphereFragment = /* glsl */ `
  varying vec3 vPoint;
  uniform vec3 sun;
  void main() {
    vec3 ray = normalize(vPoint - cameraPosition);
    vec3 foot = cameraPosition - dot(cameraPosition,ray)*ray;
    float h = max(0.,length(foot)-1.);
    float S = dot(normalize(foot),sun);
    float day = smoothstep(-.32,.76,S);
    float energy = .038 + day * .53;
    vec3 light = vec3(.41,.76,1.) * exp(-h*148.) * 1.38;
    light += vec3(.036,.29,1.) * exp(-h*38.) * .84;
    light += vec3(.04,.18,.6) * exp(-h*11.) * .23;
    gl_FragColor = vec4(light * energy * (1.-smoothstep(.18,.3,h)),1.);
  }
`;

export function planet(uniforms) {
  const globe = new THREE.Group();
  // Longitude faces central Asia, then the entire polar axis tilts in the shot.
  globe.rotation.set(-.052, -Math.PI/2 - THREE.MathUtils.degToRad(104), -Math.PI/2, 'ZXY');
  const surface = new THREE.Mesh(new THREE.SphereGeometry(1,256,144),
    new THREE.ShaderMaterial({ uniforms, vertexShader: surfaceVertex, fragmentShader: surfaceFragment }));
  const air = new THREE.Mesh(new THREE.SphereGeometry(1.31,128,80),
    new THREE.ShaderMaterial({ uniforms, vertexShader: surfaceVertex, fragmentShader: atmosphereFragment,
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  globe.add(surface,air);
  return globe;
}

export function moon(uniforms) {
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: surfaceVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec2 vUv;
      uniform sampler2D moon;
      uniform vec3 sun;
      void main() {
        float value = texture2D(moon,vUv).r;
        float light = max(0.,dot(normalize(vNormal),sun));
        vec3 lit = value * (vec3(.09,.105,.125) + vec3(1.,.985,.96)*sqrt(light));
        gl_FragColor = vec4(lit * lit,1.);
      }
    ` });
  const satellite = new THREE.Mesh(new THREE.SphereGeometry(.65,64,40),material);
  satellite.position.set(9.8,3.7,-24);
  return satellite;
}
