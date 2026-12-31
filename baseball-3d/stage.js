// Renderer: HDR scene pass, contact shading, bloom, a broadcast grade and three quality levels.
import * as T from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false });
export class Stage {
  constructor(canvas) {
    const r = (this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(36, 1, 0.12, 900);
    const s = (this.sun = new T.DirectionalLight(0xffffff, 3)); s.castShadow = true; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03; s.shadow.radius = 2.5;
    this.fill = new T.DirectionalLight(0xffffff, 0); this.hemi = new T.HemisphereLight(0xffffff, 0x667755, 1); this.scene.add(s, s.target, this.fill, this.hemi);
    this.q = 'high'; this.scale = 1; this.fade = 0; this.dir = new T.Vector3(1, 2, 1); this.f = [0, 0, 0]; this.size = 30;
    this.tri = new T.Mesh(new T.PlaneGeometry(2, 2)); this.tri.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.tri); this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mB = pass('uniform sampler2D t;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(14.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.7,3.4,l),1.);}', { t: { value: null } });
    this.mL = pass('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
    // Volumetric light: marches each view ray through the floodlight cones and the haze, stopping at whatever the depth buffer holds.
    this.mV = pass(`uniform sampler2D z;uniform mat4 ip,cw;uniform vec3 cp,sd,sc,hz;uniform vec4 bp[8];uniform vec3 bd[8];uniform vec3 bc;uniform float near,far,time,den;uniform int nb;
      float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1.,0.,0.)),f.x),mix(hs(i+vec3(0.,1.,0.)),hs(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(hs(i+vec3(0.,0.,1.)),hs(i+vec3(1.,0.,1.)),f.x),mix(hs(i+vec3(0.,1.,1.)),hs(i+1.),f.x),f.y),f.z);}
      void main(){float d=texture2D(z,v).r;vec4 q=ip*vec4(v*2.-1.,1.,1.);vec3 vd=normalize(q.xyz/q.w),rd=normalize(mat3(cw)*vd);float zz=2.*near*far/(far+near-(d*2.-1.)*(far-near)),L=min(zz/max(.05,-vd.z),260.);
        float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 c=vec3(0.);
        #if STEPS>0
        float M=L;if(rd.y>.01)M=min(M,max(0.,44.-cp.y)/rd.y);M=min(M,190.);float st=M/float(STEPS);for(int i=0;i<STEPS;i++){vec3 p=cp+rd*st*(float(i)+j);if(p.y>75.)continue;float m=.45+1.1*ns(p*.075+vec3(time*.05,-time*.02,time*.03));m*=.55+.45*exp(-max(p.y,0.)*.03);
          for(int k=0;k<8;k++){if(k>=nb)break;vec3 l=p-bp[k].xyz;float r=length(l),ca=dot(l/r,bd[k]);float cone=(smoothstep(.968,.996,ca)*2.7+.03*smoothstep(.72,.95,ca));float ph=.35+.65*pow(max(dot(l/r,-rd),0.),3.);c+=bc*cone*ph*m*st*(26./(26.+r*r*.115));}}
        #endif
        // haze: thicker near the ground, brighter toward the sun
        float hy=max(.5,cp.y),fo=(1.-exp(-L*den*exp(-max(0.,cp.y+rd.y*L*.4)*.03))),g=max(dot(rd,sd),0.);gl_FragColor=vec4(c*den*8.*mix(.45,1.,smoothstep(2.5,11.,cp.y))+(hz+sc*(pow(g,6.)*.55+pow(g,48.)*.9))*fo,fo*.55);}`,
      { z: { value: null }, ip: { value: new T.Matrix4() }, cw: { value: new T.Matrix4() }, cp: { value: new T.Vector3() }, sd: { value: new T.Vector3(0, 1, 0) }, sc: { value: new T.Color() }, hz: { value: new T.Color() }, bp: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, bd: { value: Array.from({ length: 8 }, () => new T.Vector3(0, -1, 0)) }, bc: { value: new T.Color() }, near: { value: 0.1 }, far: { value: 900 }, time: { value: 0 }, den: { value: 0 }, nb: { value: 0 } });
    this.mV.defines = { STEPS: 14 };
    this.mO = pass(`uniform sampler2D t,b1,b2,z,vl;uniform vec2 vp;uniform float fade,ex,time,near,far,aok,asp;uniform vec3 tint;
      float lin(vec2 u){float d=texture2D(z,u).r*2.-1.;return 2.*near*far/(far+near-d*(far-near));}
      vec4 gFog=vec4(0.);void main(){vec3 c=texture2D(t,v).rgb;
      if(vp.x>0.){vec4 V=vec4(0.);for(int i=0;i<4;i++)V+=texture2D(vl,v+vec2(i<2?-.75:.75,i==0||i==2?-.75:.75)*vp)*.25;gFog=V;}
      if(aok>0.){float z0=lin(v),o=0.;if(z0<60.){float R=clamp(.55/z0,.004,.05),a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
        for(int i=0;i<10;i++){float f=(float(i)+.5)/10.;a+=2.4;vec2 k=vec2(cos(a),sin(a)*asp)*R*f;float d=z0-lin(v+k),e=z0-lin(v-k);float s=d+e;o+=smoothstep(.02,.12,s)*(1.-smoothstep(.35,1.1,max(abs(d),abs(e))));}
        c*=1.-o*.075*(1.-smoothstep(30.,60.,z0));}}
      c=c*(1.-gFog.a)+gFog.rgb;c+=texture2D(b1,v).rgb*.3+texture2D(b2,v).rgb*.42;vec2 q=v-.5;c*=1.-dot(q,q)*.5;gl_FragColor=vec4(c*ex*tint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g=gl_FragColor.rgb;float l=dot(g,vec3(.3,.59,.11));g=mix(vec3(l),g,1.1);g=mix(g,g*g*(3.-2.*g),.22);g+=(fract(sin(dot(v*vec2(1271.,911.)+time,vec2(12.98,78.2)))*43758.5)-.5)*.012;gl_FragColor=vec4(g*(1.-fade),1.);}`,
      { t: { value: null }, b1: { value: null }, b2: { value: null }, z: { value: null }, vl: { value: null }, vp: { value: new T.Vector2() }, fade: { value: 0 }, ex: { value: 1 }, time: { value: 0 }, near: { value: 0.1 }, far: { value: 900 }, aok: { value: 1 }, asp: { value: 1 }, tint: { value: new T.Color(1, 1, 1) } });
    this.mO.toneMapped = true; this.n = 0; this.quality('high');
  }
  light({ dir, sun, sunK, sky, ground, hemiK, fill, fillK, ex, env, envK, fog, haze = [0.4, 0.3, 0.0008] }) {
    this.dir.set(...dir).normalize(); this.sun.color.set(sun); this.sun.intensity = sunK; this.hemi.color.set(sky); this.hemi.groundColor.set(ground); this.hemi.intensity = hemiK; this.fill.color.set(fill); this.fill.intensity = fillK; this.fill.position.set(-dir[0], dir[1] * 0.7, -dir[2]); this.ex = ex; this.r.toneMappingExposure = ex; this.scene.environment = env; this.scene.environmentIntensity = envK; this.scene.fog = new T.Fog(fog, 160, 760); this.key = null;
    const u = this.mV.uniforms, d = Math.max(0, 1 - sunK / 5); u.sd.value.copy(this.dir); u.sc.value.set(sun).multiplyScalar(haze[1]); u.hz.value.set(fog).multiplyScalar(haze[0]); u.den.value = haze[2]; void d;
  }
  // Floodlights for the volumetric pass: [{p, d}], and their color.
  beams(list, color, k) { const u = this.mV.uniforms; u.nb.value = k > 0 ? Math.min(8, list.length) : 0; u.bc.value.set(color).multiplyScalar(k); list.slice(0, 8).forEach((b, i) => { u.bp.value[i].set(b.p.x, b.p.y, b.p.z, 1); u.bd.value[i].copy(b.d); }); const s = k > 0 ? (this.q === 'high' ? 26 : 14) : 0; if (this.mV.defines.STEPS !== s) { this.mV.defines.STEPS = s; this.mV.needsUpdate = true; } }
  // Keep the shadow map tight around what the camera shows.
  focus(x, z, size) {
    const st = size / 40, X = Math.round(x / st) * st, Z = Math.round(z / st) * st, k = X.toFixed(2) + Z.toFixed(2) + size.toFixed(1); if (k === this.key) return; this.key = k; const s = this.sun, c = s.shadow.camera; s.target.position.set(X, 0, Z); s.position.copy(this.dir).multiplyScalar(120).add(s.target.position); s.target.updateMatrixWorld(); Object.assign(c, { left: -size, right: size, top: size, bottom: -size, near: 20, far: 230 }); c.updateProjectionMatrix();
  }
  quality(q) { this.q = q; const s = this.sun, z = { high: 2048, med: 1536, low: 1024 }[q]; s.shadow.mapSize.set(z, z); s.shadow.map?.dispose(); s.shadow.map = null; this.r.shadowMap.type = q === 'low' ? T.PCFShadowMap : T.PCFSoftShadowMap; this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, { high: 2, med: 1.5, low: 1.1 }[this.q]) * this.scale; this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    for (const k of ['hdr', 'a', 'b', 'c', 'e', 'v']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } if (this.q === 'low') return;
    const W = Math.max(2, (w * d) | 0), H = Math.max(2, (h * d) | 0), rt = (x, y, o = {}) => new T.WebGLRenderTarget(Math.max(1, x | 0), Math.max(1, y | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.hdr = rt(W, H, { depthBuffer: true, samples: this.q === 'high' ? 4 : 2, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) }); this.a = rt(W / 4, H / 4); this.v = rt(W / 4, H / 4); this.b = rt(W / 4, H / 4); this.c = rt(W / 10, H / 10); this.e = rt(W / 10, H / 10);
  }
  quad(m, t) { this.tri.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  render() {
    const r = this.r, c = this.camera; this.n++; if (!this.hdr) { r.setRenderTarget(null); r.render(this.scene, c); return; }
    r.setRenderTarget(this.hdr); r.render(this.scene, c); this.mB.uniforms.t.value = this.hdr.texture; this.quad(this.mB, this.a);
    const bl = (s, t, x, y) => { this.mL.uniforms.t.value = s.texture; this.mL.uniforms.d.value.set(x / s.width, y / s.height); this.quad(this.mL, t); }; bl(this.a, this.b, 1, 0); bl(this.b, this.a, 0, 1); bl(this.a, this.c, 1.5, 0); bl(this.c, this.e, 0, 1.5); bl(this.e, this.c, 2, 0); bl(this.c, this.e, 0, 2);
    { const w = this.mV.uniforms; w.z.value = this.hdr.depthTexture; w.ip.value.copy(c.projectionMatrixInverse); w.cw.value.copy(c.matrixWorld); w.cp.value.setFromMatrixPosition(c.matrixWorld); w.near.value = c.near; w.far.value = c.far; w.time.value = this.n / 60 % 600; this.quad(this.mV, this.v); }
    const u = this.mO.uniforms; u.vl.value = this.v.texture; u.vp.value.set(1 / this.v.width, 1 / this.v.height); u.t.value = this.hdr.texture; u.z.value = this.hdr.depthTexture; u.b1.value = this.a.texture; u.b2.value = this.e.texture; u.fade.value = this.fade; u.time.value = this.n % 97; u.near.value = c.near; u.far.value = c.far; u.asp.value = c.aspect; u.aok.value = this.q === 'high' ? 1 : 0.0; this.quad(this.mO, null);
  }
}
