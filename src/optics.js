import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

// Downsample with a tent filter. A pyramid gives the small, bright corona and
// the much broader blue haze different falloff without a full-resolution blur.
const downsample = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 stepUV;
  uniform bool threshold;
  void main() {
    vec2 d = stepUV;
    vec3 sum = texture2D(source,vUv).rgb * 4.;
    sum += 2.*(texture2D(source,vUv+vec2(d.x,0.)).rgb + texture2D(source,vUv-vec2(d.x,0.)).rgb);
    sum += 2.*(texture2D(source,vUv+vec2(0.,d.y)).rgb + texture2D(source,vUv-vec2(0.,d.y)).rgb);
    sum += texture2D(source,vUv+d).rgb + texture2D(source,vUv-d).rgb;
    sum += texture2D(source,vUv+vec2(d.x,-d.y)).rgb + texture2D(source,vUv-vec2(d.x,-d.y)).rgb;
    sum /= 16.;
    if (threshold) sum *= smoothstep(.08,.8,max(sum.r,max(sum.g,sum.b)));
    gl_FragColor = vec4(sum,1.);
  }
`;

const composite = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D frame, layer1, layer2, layer3, layer4, layer5;
  void main() {
    vec3 color = texture2D(frame,vUv).rgb;
    vec3 glow = .16*texture2D(layer1,vUv).rgb + .16*texture2D(layer2,vUv).rgb;
    glow += .2*texture2D(layer3,vUv).rgb + .25*texture2D(layer4,vUv).rgb;
    glow += .32*texture2D(layer5,vUv).rgb;
    color += glow;
    color *= 1.-.68*dot(vUv-.5,vUv-.5);
    color = sqrt(1. - exp(-color*1.12));
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor = vec4(color + (grain-.5)*.011,1.);
  }
`;

export function optics(renderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(1,1,{type});
  const layers = Array.from({length:5},()=>new THREE.WebGLRenderTarget(1,1,{type,depthBuffer:false}));
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const globals = {frame: {value:frame.texture}};
  layers.forEach((rt,i)=>globals['layer'+(i+1)] = {value:rt.texture});
  const settings = {vertexShader,depthTest:false,depthWrite:false};
  const final = new THREE.ShaderMaterial({...settings,fragmentShader:composite,uniforms:globals});
  const blur = new THREE.ShaderMaterial({...settings,fragmentShader:downsample,uniforms:{
    source:{value:null},stepUV:{value:new THREE.Vector2()},threshold:{value:true}
  }});
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),blur);
  return {
    resize(w,h) {
      frame.setSize(w,h);
      for (const layer of layers) {
        w = Math.max(1,Math.ceil(w/2)); h = Math.max(1,Math.ceil(h/2));
        layer.setSize(w,h);
      }
    },
    render(scene,view) {
      renderer.setRenderTarget(frame);
      renderer.render(scene,view);
      quad.material = blur;
      let prev = frame;
      for (const layer of layers) {
        blur.uniforms.source.value = prev.texture;
        blur.uniforms.threshold.value = prev === frame;
        blur.uniforms.stepUV.value.set(1.35/prev.width,1.35/prev.height);
        renderer.setRenderTarget(layer);
        renderer.render(quad,camera);
        prev = layer;
      }
      quad.material = final;
      renderer.setRenderTarget(null);
      renderer.render(quad,camera);
    }
  };
}
