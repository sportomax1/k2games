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
    this.mB = pass('uniform sampler2D t;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(14.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.15,2.4,l),1.);}', { t: { value: null } });
    this.mL = pass('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
    this.mO = pass(`uniform sampler2D t,b1,b2,z;uniform float fade,ex,time,near,far,aok,asp;uniform vec3 tint;
      float lin(vec2 u){float d=texture2D(z,u).r*2.-1.;return 2.*near*far/(far+near-d*(far-near));}
      void main(){vec3 c=texture2D(t,v).rgb;
      if(aok>0.){float z0=lin(v),o=0.;if(z0<60.){float R=clamp(.55/z0,.004,.05),a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
        for(int i=0;i<10;i++){float f=(float(i)+.5)/10.;a+=2.4;vec2 k=vec2(cos(a),sin(a)*asp)*R*f;float d=z0-lin(v+k),e=z0-lin(v-k);float s=d+e;o+=smoothstep(.02,.12,s)*(1.-smoothstep(.35,1.1,max(abs(d),abs(e))));}
        c*=1.-o*.075*(1.-smoothstep(30.,60.,z0));}}
      c+=texture2D(b1,v).rgb*.3+texture2D(b2,v).rgb*.42;vec2 q=v-.5;c*=1.-dot(q,q)*.5;gl_FragColor=vec4(c*ex*tint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g=gl_FragColor.rgb;float l=dot(g,vec3(.3,.59,.11));g=mix(vec3(l),g,1.1);g=mix(g,g*g*(3.-2.*g),.22);g+=(fract(sin(dot(v*vec2(1271.,911.)+time,vec2(12.98,78.2)))*43758.5)-.5)*.012;gl_FragColor=vec4(g*(1.-fade),1.);}`,
      { t: { value: null }, b1: { value: null }, b2: { value: null }, z: { value: null }, fade: { value: 0 }, ex: { value: 1 }, time: { value: 0 }, near: { value: 0.1 }, far: { value: 900 }, aok: { value: 1 }, asp: { value: 1 }, tint: { value: new T.Color(1, 1, 1) } });
    this.mO.toneMapped = true; this.n = 0; this.quality('high');
  }
  light({ dir, sun, sunK, sky, ground, hemiK, fill, fillK, ex, env, envK, fog }) {
    this.dir.set(...dir).normalize(); this.sun.color.set(sun); this.sun.intensity = sunK; this.hemi.color.set(sky); this.hemi.groundColor.set(ground); this.hemi.intensity = hemiK; this.fill.color.set(fill); this.fill.intensity = fillK; this.fill.position.set(-dir[0], dir[1] * 0.7, -dir[2]); this.ex = ex; this.r.toneMappingExposure = ex; this.scene.environment = env; this.scene.environmentIntensity = envK; this.scene.fog = new T.Fog(fog, 160, 760); this.key = null;
  }
  // Keep the shadow map tight around what the camera shows.
  focus(x, z, size) {
    const st = size / 40, X = Math.round(x / st) * st, Z = Math.round(z / st) * st, k = X.toFixed(2) + Z.toFixed(2) + size.toFixed(1); if (k === this.key) return; this.key = k; const s = this.sun, c = s.shadow.camera; s.target.position.set(X, 0, Z); s.position.copy(this.dir).multiplyScalar(120).add(s.target.position); s.target.updateMatrixWorld(); Object.assign(c, { left: -size, right: size, top: size, bottom: -size, near: 20, far: 230 }); c.updateProjectionMatrix();
  }
  quality(q) { this.q = q; const s = this.sun, z = { high: 2048, med: 1536, low: 1024 }[q]; s.shadow.mapSize.set(z, z); s.shadow.map?.dispose(); s.shadow.map = null; this.r.shadowMap.type = q === 'low' ? T.PCFShadowMap : T.PCFSoftShadowMap; this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, { high: 2, med: 1.5, low: 1.1 }[this.q]) * this.scale; this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    for (const k of ['hdr', 'a', 'b', 'c', 'e']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } if (this.q === 'low') return;
    const W = Math.max(2, (w * d) | 0), H = Math.max(2, (h * d) | 0), rt = (x, y, o = {}) => new T.WebGLRenderTarget(Math.max(1, x | 0), Math.max(1, y | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.hdr = rt(W, H, { depthBuffer: true, samples: this.q === 'high' ? 4 : 2, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) }); this.a = rt(W / 4, H / 4); this.b = rt(W / 4, H / 4); this.c = rt(W / 10, H / 10); this.e = rt(W / 10, H / 10);
  }
  quad(m, t) { this.tri.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  render() {
    const r = this.r, c = this.camera; this.n++; if (!this.hdr) { r.setRenderTarget(null); r.render(this.scene, c); return; }
    r.setRenderTarget(this.hdr); r.render(this.scene, c); this.mB.uniforms.t.value = this.hdr.texture; this.quad(this.mB, this.a);
    const bl = (s, t, x, y) => { this.mL.uniforms.t.value = s.texture; this.mL.uniforms.d.value.set(x / s.width, y / s.height); this.quad(this.mL, t); }; bl(this.a, this.b, 1, 0); bl(this.b, this.a, 0, 1); bl(this.a, this.c, 1.5, 0); bl(this.c, this.e, 0, 1.5); bl(this.e, this.c, 2, 0); bl(this.c, this.e, 0, 2);
    const u = this.mO.uniforms; u.t.value = this.hdr.texture; u.z.value = this.hdr.depthTexture; u.b1.value = this.a.texture; u.b2.value = this.e.texture; u.fade.value = this.fade; u.time.value = this.n % 97; u.near.value = c.near; u.far.value = c.far; u.asp.value = c.aspect; u.aok.value = this.q === 'high' ? 1 : 0.0; this.quad(this.mO, null);
  }
}
