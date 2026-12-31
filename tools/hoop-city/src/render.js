// Renderer with three quality tiers, planar floor reflections and a small HDR
// post chain (bloom, vignette, color grade).
import * as T from 'three';
import { aoPass, aoBlur, dofPass } from './post.js';

// How strong the arena's own light is, to match the even studio light the rooms use.
const ENV = 1;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) =>
  new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false });
export class Stage {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.r;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.info.autoReset = false;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x05070a);
    this.camera = new T.PerspectiveCamera(40, 1, 0.08, 160);
    this.camera.layers.enable(0);
    this.fade = 0;
    const s = (this.sun = new T.DirectionalLight(0xfff4e2, 2.35));
    s.position.set(5, 20, 9);
    s.castShadow = true;
    Object.assign(s.shadow.camera, { left: -17, right: 17, top: 12, bottom: -12, near: 4, far: 42 });
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.025;
    s.shadow.radius = 3;
    this.fill = new T.DirectionalLight(0xcfe0ff, 0.9);
    this.fill.position.set(-9, 12, -8);
    this.rim = new T.DirectionalLight(0xffffff, 0.55);
    this.rim.position.set(0, 7, -16);
    this.hemi = new T.HemisphereLight(0xeaf1ff, 0x7a5636, 0.75);
    this.scene.add(s, s.target, this.fill, this.rim, this.hemi);
    // Lights reach the mirror pass too, which only draws layers 1 and up.
    for (const l of [s, this.fill, this.rim, this.hemi]) l.layers.enable(1);
    this.scene.environment = this.studio = this._env();
    this.scene.environmentIntensity = 0.55;
    this.q = 'high';
    this.tri = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.tri.frustumCulled = false;
    this.qs = new T.Scene();
    this.qs.add(this.tri);
    this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mBright = pass(
      'uniform sampler2D t;void main(){vec3 c=texture2D(t,v).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.,1.9,l),1.);}',
      { t: { value: null } },
    );
    this.mBlur = pass(
      'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}',
      { t: { value: null }, d: { value: new T.Vector2() } },
    );
    this.mOut = pass(
      `uniform sampler2D t,b1,b2,ao,df;uniform float dk,fade,ex,time,aok,imp,rad;uniform vec3 fc;uniform vec2 fp;void main(){vec3 c=texture2D(t,v).rgb;if(dk>0.){vec2 h=1./vec2(textureSize(df,0));vec4 q=texture2D(df,v)*.2;for(int i=0;i<8;i++){float a=float(i)*.7854;q+=texture2D(df,v+vec2(cos(a),sin(a))*h*(i%2==0?1.2:2.4))*.1;}c=mix(c,q.rgb,smoothstep(.06,.4,q.a)*dk);}if(rad>0.){vec2 rd=(fp-v)*rad*.22;for(int i=1;i<8;i++)c+=texture2D(t,v+rd*float(i)/7.).rgb;c*=.125;}float a=mix(1.,texture2D(ao,v).r,aok*(1.-smoothstep(.9,1.7,max(c.r,max(c.g,c.b)))));c*=mix(vec3(a),vec3(1.),(1.-a)*c*.6);c+=texture2D(b1,v).rgb*.45+texture2D(b2,v).rgb*.5;vec2 q=v-.5;c*=1.-dot(q,q)*.62;
      gl_FragColor=vec4(c*ex,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g=gl_FragColor.rgb;float l=dot(g,vec3(.3,.59,.11));g=mix(vec3(l),g,1.12);g=mix(g,g*g*(3.-2.*g),.18);g+=(fract(sin(dot(v*vec2(1271.,911.)+time,vec2(12.98,78.2)))*43758.5)-.5)*.012;
      if(imp>0.){vec2 e=vec2(.0016,.0028);float la=dot(texture2D(t,v+vec2(e.x,0.)).rgb-texture2D(t,v-vec2(e.x,0.)).rgb,vec3(.33)),lb=dot(texture2D(t,v+vec2(0.,e.y)).rgb-texture2D(t,v-vec2(0.,e.y)).rgb,vec3(.33));float L=dot(gl_FragColor.rgb,vec3(.33));vec3 q=L>.56?vec3(.97):L>.27?min(fc*1.5,vec3(1.)):fc*.07;q*=1.-smoothstep(.1,.3,abs(la)+abs(lb));g=mix(g,q,imp);}
      gl_FragColor=vec4(g*(1.-fade),1.);}`,
      {
        t: { value: null },
        b1: { value: null },
        b2: { value: null },
        ao: { value: null },
        df: { value: null },
        dk: { value: 0 },
        aok: { value: 0 },
        fade: { value: 0 },
        ex: { value: 1 },
        time: { value: 0 },
        imp: { value: 0 },
        rad: { value: 0 },
        fc: { value: new T.Color() },
        fp: { value: new T.Vector2(0.5, 0.5) },
      },
    );
    this.mOut.toneMapped = true;
    this.rc = new T.PerspectiveCamera();
    this.rc.layers.set(1);
    this.clip = [new T.Plane(new T.Vector3(0, 1, 0), 0)];
    this.feeds = [];
    this.frame = 0;
  }
  _env() {
    const s = new T.Scene(),
      b = (x, y, z, w, h, d, c, k = 1) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
        m.position.set(x, y, z);
        s.add(m);
      };
    b(0, 0, 0, 40, 24, 40, 0x1a1f28);
    b(0, -6, 0, 40, 0.2, 40, 0x8a5c34);
    for (let i = -2; i <= 2; i++) for (const z of [-7, 7]) b(i * 6, 11, z, 3.4, 0.2, 1.6, 0xfff6e6, 11);
    b(-19, 2, 0, 0.2, 2, 26, 0x9fc4ff, 1.6);
    b(19, 2, 0, 0.2, 2, 26, 0xffd9a0, 1.6);
    const p = new T.PMREMGenerator(this.r),
      e = p.fromScene(s, 0.03).texture;
    p.dispose();
    return e;
  }
  // Reflections taken from the arena itself: a full HDR picture of it in every direction from over
  // the middle of the floor, with its own lights, screens, stands and club color.
  probe(arena, scene) {
    this.hdri?.dispose();
    this.hdri = null;
    if (this.q === 'low') return this.light();
    const rt = new T.WebGLCubeRenderTarget(this.q === 'high' ? 256 : 128, { type: T.HalfFloatType }),
      c = new T.CubeCamera(0.2, 120, rt),
      L = arena.lampM.color,
      was = L.clone(),
      hid = [arena.air.g, ...scene.children.filter(o => o !== arena.group && o.visible)].filter(o => o.visible);
    c.position.set(0, 2.4, 0);
    L.multiplyScalar(7);
    hid.forEach(o => (o.visible = false));
    c.update(this.r, this.scene);
    hid.forEach(o => (o.visible = true));
    L.copy(was);
    const p = new T.PMREMGenerator(this.r);
    this.hdri = p.fromCubemap(rt.texture);
    p.dispose();
    rt.dispose();
    this.light();
  }
  light() {
    const own = !this.room && this.hdri;
    this.scene.environment = own ? this.hdri.texture : this.studio;
    this.scene.environmentIntensity = own ? ENV : 0.55;
  }
  // The court has broadcast lighting; indoor sets use a softer front key.
  // How far up the house lights are, 0 to 1.
  house(v) {
    this.r.toneMappingExposure = 0.42 + 0.58 * v;
  }
  venue(on, size = 34) {
    // Shadows as sharp as the place allows: small rooms get the whole map.
    this.room = on ? clamp(size / 2 + 1.5, 7, 17) : 0;
    this.fk = null;
    this.rim.intensity = on ? 0 : 0.55;
    this.fill.position.set(on ? 6 : -9, on ? 9 : 12, on ? 12 : -8);
    this.fill.intensity = on ? 0.55 : 0.9;
    this.hemi.intensity = on ? 1.35 : 0.75;
    this.sun.intensity = on ? 1.9 : 2.35;
    this.sun.position.set(on ? -4 : 5, 20, on ? 12 : 9);
    this.light();
    this.scene.background.setHex(on ? 0x0b1220 : 0x05070a);
  }
  // Centre the shadows on a point (or on the court, for null).
  focus(p) {
    const s = this.sun,
      c = s.shadow.camera,
      r = this.room || (p ? 9 : 0),
      // Whole steps, so edges do not crawl as you walk.
      q = p ? p.map(v => Math.round(v * 2) / 2) : [0, 0, 0],
      k = q.join() + r;
    if (k === this.fk) return;
    this.fk = k;
    s.target.position.set(...q);
    s.position.set((this.room ? -4 : 5) + q[0], 20 + q[1], (this.room ? 12 : 9) + q[2]);
    s.target.updateMatrixWorld();
    Object.assign(c, { left: -(r || 17), right: r || 17, top: r || 12, bottom: -(r || 12) });
    c.updateProjectionMatrix();
  }
  setQuality(q) {
    this.q = q;
    const r = this.r,
      hi = q === 'high';
    this.sun.castShadow = true;
    const sz = hi ? 2048 : q === 'med' ? 1536 : 1024;
    if (this.sun.shadow.mapSize.x !== sz) {
      this.sun.shadow.mapSize.set(sz, sz);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    r.shadowMap.type = q === 'low' ? T.PCFShadowMap : T.PCFSoftShadowMap;
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      dpr = Math.min(devicePixelRatio || 1, { high: 2, med: 1.6, low: 1.15 }[this.q]) * (this.scale || 1);
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const k of ['hdr', 'b0', 'b1', 'b2', 'b3', 'ref', 'a0', 'a1', 'd0']) {
      this[k]?.depthTexture?.dispose();
      this[k]?.dispose();
      this[k] = null;
    }
    const W = Math.max(2, Math.floor(w * dpr)),
      H = Math.max(2, Math.floor(h * dpr)),
      rt = (a, b, o = {}) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
    if (this.q !== 'low') {
      this.hdr = rt(W, H, { depthBuffer: true, samples: this.q === 'high' ? 4 : 2, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
      const ao = { type: T.UnsignedByteType, format: T.RedFormat };
      this.a0 = rt(W / 2, H / 2, ao);
      this.a1 = rt(W / 2, H / 2, ao);
      this.mAo?.dispose();
      this.mAo = aoPass(pass, this.q);
      this.mAoB ??= aoBlur(pass);
      this.d0 = rt(W / 2, H / 2);
      this.mDof ??= dofPass(pass);
      this.b0 = rt(W / 4, H / 4);
      this.b1 = rt(W / 4, H / 4);
      this.b2 = rt(W / 10, H / 10);
      this.b3 = rt(W / 10, H / 10);
    }
    if (this.q === 'high') this.ref = rt(W / 2, H / 2, { depthBuffer: true, samples: 2 });
  }
  _quad(m, rt) {
    this.tri.material = m;
    this.r.setRenderTarget(rt);
    this.r.render(this.qs, this.qc);
  }
  // Ambient occlusion from the depth of the frame just drawn. See post.js.
  occlude() {
    const c = this.camera,
      A = this.mAo.uniforms,
      B = this.mAoB.uniforms,
      { width: w, height: h } = this.a0;
    A.d.value = B.d.value = this.hdr.depthTexture;
    A.iP.value.copy(c.projectionMatrixInverse);
    B.iP.value.copy(c.projectionMatrixInverse);
    A.px.value.set(1 / w, 1 / h);
    A.s.value = c.projectionMatrix.elements[5] * 0.5;
    this._quad(this.mAo, this.a0);
    B.t.value = this.a0.texture;
    B.px.value.set(1 / w, 0);
    this._quad(this.mAoB, this.a1);
    B.t.value = this.a1.texture;
    B.px.value.set(0, 1 / h);
    this._quad(this.mAoB, this.a0);
  }
  reflect(arena) {
    const c = this.camera,
      v = this.rc;
    const y = arena.y || 0;
    if (c.position.y < y + 0.1) return; // mirror the camera in the floor plane: S * world * S
    c.updateMatrixWorld();
    v.matrixAutoUpdate = v.matrixWorldAutoUpdate = false;
    const F = (this.flip ??= new T.Matrix4().makeScale(1, -1, 1));
    v.matrixWorld.copy(F).multiply(c.matrixWorld).multiply(F);
    v.matrixWorld.elements[13] += 2 * y;
    this.clip[0].constant = -y;
    // Layer 1: people, hoops and the ball. 2: the concourses. 0: everything, for small rooms.
    v.layers.set(1);
    if (arena.deck) v.layers.enable(2);
    if (arena.all) v.layers.enable(0);
    v.matrixWorldInverse.copy(v.matrixWorld).invert();
    v.projectionMatrix.copy(c.projectionMatrix);
    v.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    const m = arena.RU.uRM.value;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const bg = this.scene.background;
    this.scene.background = null;
    const sh = this.r.shadowMap.autoUpdate;
    this.r.shadowMap.autoUpdate = false;
    this.r.clippingPlanes = this.clip;
    this.r.setRenderTarget(this.ref);
    this.r.setClearColor(0, 1);
    this.r.clear();
    this.r.render(this.scene, v);
    this.r.clippingPlanes = [];
    this.r.shadowMap.autoUpdate = sh;
    this.scene.background = bg;
    arena.RU.uRef.value = this.ref.texture;
    arena.RU.uRk.value = 1;
  }
  // Monitor tiles drawn over the final image. tiles: [{tex, x, y, w, h}] in CSS pixels.
  drawTiles(tiles) {
    const r = this.r;
    if (!this.ts) {
      this.ts = new T.Scene();
      this.tc = new T.OrthographicCamera(0, 1, 1, 0, -1, 1);
      this.tm = [];
    }
    const W = innerWidth,
      H = innerHeight;
    this.tc.right = W;
    this.tc.top = H;
    this.tc.updateProjectionMatrix();
    tiles.forEach((t, i) => {
      const m = (this.tm[i] ??= (() => {
        const q = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ depthTest: false, toneMapped: true }));
        this.ts.add(q);
        return q;
      })());
      m.material.map = t.tex;
      m.scale.set(t.w, t.h, 1);
      m.position.set(t.x + t.w / 2, H - t.y - t.h / 2, 0);
      m.visible = true;
    });
    this.tm.forEach((m, i) => {
      if (i >= tiles.length) m.visible = false;
    });
    r.setRenderTarget(null);
    const ac = r.autoClear;
    r.autoClear = false;
    r.render(this.ts, this.tc);
    r.autoClear = ac;
  }
  // feeds: [{camera, target, every}] extra live camera monitors
  render(arena, dt) {
    const r = this.r;
    this.frame++;
    r.info.reset();
    for (const f of this.feeds)
      if (f.on !== false && this.frame % (f.every || 1) === (f.phase || 0)) {
        f.before?.();
        r.shadowMap.autoUpdate = false;
        r.setRenderTarget(f.target);
        r.render(this.scene, f.camera);
        r.shadowMap.autoUpdate = true;
        f.after?.();
      }
    if (arena?.RU) {
      arena.RU.uRk.value = 0;
      if (this.ref && this.useReflect !== false) this.reflect(arena);
    }
    if (!this.hdr) {
      r.setRenderTarget(null);
      r.render(this.scene, this.camera);
      if (this.tiles?.length) this.drawTiles(this.tiles);
      return;
    }
    r.setRenderTarget(this.hdr);
    r.render(this.scene, this.camera);
    this.occlude();
    // A long lens on replays: sharp on the play, soft in front of and behind it.
    this.dofK = clamp((this.dofK || 0) + (this.dof ? 1 : -1) * dt * 5, 0, 1);
    if (this.dofK > 0) {
      const D = this.mDof.uniforms;
      D.t.value = this.hdr.texture;
      D.d.value = this.hdr.depthTexture;
      D.iP.value.copy(this.camera.projectionMatrixInverse);
      if (this.dof) D.F.value = this.dof;
      D.a.value.set(this.d0.height / this.d0.width, 1);
      this._quad(this.mDof, this.d0);
    }
    this.mBright.uniforms.t.value = this.hdr.texture;
    this._quad(this.mBright, this.b0);
    const bl = (a, b, x, y) => {
      this.mBlur.uniforms.t.value = a.texture;
      this.mBlur.uniforms.d.value.set(x / a.width, y / a.height);
      this._quad(this.mBlur, b);
    };
    bl(this.b0, this.b1, 1, 0);
    bl(this.b1, this.b0, 0, 1);
    bl(this.b0, this.b2, 1.5, 0);
    bl(this.b2, this.b3, 0, 1.5);
    bl(this.b3, this.b2, 2, 0);
    bl(this.b2, this.b3, 0, 2);
    const u = this.mOut.uniforms;
    u.t.value = this.hdr.texture;
    u.ao.value = this.a0.texture;
    u.aok.value = this.aoOff ? 0 : 1;
    u.b1.value = this.b0.texture;
    u.b2.value = this.b3.texture;
    u.df.value = this.d0.texture;
    u.dk.value = this.dofK;
    u.fade.value = this.fade;
    u.time.value = this.frame % 97;
    this._quad(this.mOut, null);
    if (this.tiles?.length) this.drawTiles(this.tiles);
  }
}
