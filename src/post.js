import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MAX = 6;

// Własny końcowy przebieg: tuszowe kontury, fale uderzeniowe w obrazie, aberracja, błysk i kolor.
export class Post {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.cam = camera;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.55, 1.1);
    this.useBloom = true;
    // Sam mieszam bloom w końcowym przebiegu, żeby nie zapisywać drugi raz do bufora z głębią.
    const fs = this.bloom._fsQuad, draw = fs.render.bind(fs), skip = this.bloom.blendMaterial;
    fs.render = (r) => { if (fs.material !== skip) draw(r); };
    this.ripples = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, -1, 0));
    this.ri = 0;
    this.aberr = 0; this.flash = 0; this.flashCol = new THREE.Color(1, 1, 1);
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: {
        tC: { value: null }, tB: { value: null }, bl: { value: 1 }, tD: { value: null }, res: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far },
        rip: { value: this.ripples }, asp: { value: 1 }, ab: { value: 0 }, fl: { value: 0 }, flc: { value: this.flashCol },
        ink: { value: new THREE.Color(0x3a2a26) }, inkA: { value: 0.8 }, heat: { value: 0 }, fade: { value: 0 }, time: { value: 0 }, sat: { value: 1.08 },
      },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`
        varying vec2 u; uniform sampler2D tC,tD,tB; uniform float bl; uniform vec2 res; uniform float near,far,asp,ab,fl,inkA,heat,fade,time,sat; uniform vec3 flc,ink; uniform vec4 rip[${MAX}];
        float lin(vec2 p){ float z=texture2D(tD,p).x*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
        void main(){
          vec2 p=u;
          for(int i=0;i<${MAX};i++){ vec4 r=rip[i]; if(r.z<0.) continue;
            vec2 d=u-r.xy; d.x*=asp; float l=length(d); float w=.035+r.z*.07; float x=(l-r.z*.62)/w;
            float a=exp(-x*x)*r.w*(1.-r.z)*(1.-r.z); vec2 n=d/max(l,1e-4); n.x/=asp; p-=n*a*.045; }
          vec2 c=p-.5; vec2 o=c*dot(c,c)*ab;
          vec3 col=vec3(texture2D(tC,p+o).r,texture2D(tC,p).g,texture2D(tC,p-o).b);
          vec2 e=1.25/res; float d0=lin(p);
          float dl=lin(p-vec2(e.x,0.)),dr=lin(p+vec2(e.x,0.)),du=lin(p+vec2(0.,e.y)),dd=lin(p-vec2(0.,e.y));
          // Druga pochodna głębi: płaszczyzny widziane pod kątem nie łapią fałszywych konturów.
          float g=max(abs(dl+dr-2.*d0),abs(du+dd-2.*d0));
          float edge=smoothstep(.18,.5,g/(1.+d0*.018))*(1.-smoothstep(45.,75.,d0));
          col=mix(col,ink*.6,edge*inkA);
          col+=texture2D(tB,p).rgb*bl; col+=flc*fl;
          float v=dot(c,c); col*=1.-v*.42;
          col+=vec3(1.,.42,.1)*heat*smoothstep(.16,.5,v)*(.42+.12*sin(time*9.));
          float L=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(L),col,sat);
          col=max(col,0.); vec3 hi=max(col-.75,0.); col=min(col,.75)+hi/(1.+hi*1.7)*.62;
          col=mix(col,vec3(.035,.022,.02),fade);
          col=mix(col*12.92,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));
          gl_FragColor=vec4(col,1.);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  setSize(w, h, pr) {
    const W = Math.max(4, Math.round(w * pr)), H = Math.max(4, Math.round(h * pr));
    this.rt.setSize(W, H); this.bloom.setSize(W, H);
    this.mat.uniforms.res.value.set(W, H); this.mat.uniforms.asp.value = W / H;
  }

  ripple(ndc, power) { const r = this.ripples[this.ri++ % MAX]; r.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5, 0, power); }
  doFlash(a, col = 0xffffff) { this.flash = Math.max(this.flash, a); this.flashCol.set(col); }

  update(dt) {
    for (const r of this.ripples) if (r.z >= 0) { r.z += dt * (1.9 - r.z * 0.7); if (r.z >= 1) r.z = -1; }
    this.aberr *= Math.exp(-7 * dt); this.flash *= Math.exp(-11 * dt); if (this.flash < 0.002) this.flash = 0;
  }

  render(t, heat, fade) {
    const { r } = this, U = this.mat.uniforms;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    if (this.useBloom) this.bloom.render(r, null, this.rt, 0, false);
    U.tC.value = this.rt.texture; U.tB.value = this.bloom.renderTargetsHorizontal[0].texture; U.bl.value = this.useBloom ? 1 : 0; U.tD.value = this.rt.depthTexture;
    U.ab.value = this.aberr; U.fl.value = this.flash; U.heat.value = heat; U.fade.value = fade; U.time.value = t;
    r.setRenderTarget(null); this.quad.render(r);
  }
}
