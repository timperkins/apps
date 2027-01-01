// The finishing touches on every frame: light that glows, and a camera-like picture.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, dread: { value: 0 }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float dread; uniform float hurt; varying vec2 v;
    void main(){
      vec3 c = texture2D(tDiffuse, v).rgb;
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, .84-dread*.1);                       // a little less candy-colored
      c = mix(c, c*c*(3.-2.*c), .28);                // deeper shadows
      c *= mix(vec3(.96,.99,1.05), vec3(1.04,1.,.95), smoothstep(.1,.8,l)); // cool shadows, warm light
      vec2 d = v-.5;
      float e = dot(d,d);
      c *= 1.-e*(.62+dread*.75);                      // the dark closes in from the edges
      c = mix(c, vec3(.42,.0,.02), hurt*smoothstep(.1,.5,e));
      gl_FragColor = vec4(c, 1.);
    }`,
};

export class Post {
  private composer: EffectComposer;
  private pass: RenderPass;
  private bloom: UnrealBloomPass;
  /** Off on phones that can't keep up. */
  on = true;
  private grade = new ShaderPass(Grade);

  constructor(private renderer: THREE.WebGLRenderer) {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.pass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.3, 1.3);
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);
  }
  /** dread: how dark the edges are. hurt: how red, when you're almost out of hearts. */
  mood(dread: number, hurt: number) {
    this.grade.uniforms.dread.value = dread;
    this.grade.uniforms.hurt.value = hurt;
  }
  size(w: number, h: number, ratio: number) {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    // glow is blurry anyway, so it is made at half size
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
  }
  render(scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.on) return this.renderer.render(scene, camera);
    this.pass.scene = scene;
    this.pass.camera = camera;
    this.composer.render();
  }
}
