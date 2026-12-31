// Finishing pass: bloom from the floodlights, depth of field for close-ups, motion-friendly grade and vignette.
import * as THREE from 'three';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r, q) { this.r = r; this.q = q; this.on = q > 0; this.s = new THREE.Scene(); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.m.frustumCulled = false; this.s.add(this.m); const RT = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o }); if (!this.on) return;
    this.main = RT({ samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }); this.b = [RT(), RT(), RT(), RT()]; const M = (f, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = M('varying vec2 u;uniform sampler2D t;uniform vec2 p;uniform float th;void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=min(texture2D(t,u+vec2(i,j)*p).rgb,vec3(12.));c/=9.;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(th,th+1.,l+.0001),1.);}', { t: { value: null }, p: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.blur = M('varying vec2 u;uniform sampler2D t;uniform vec2 p;void main(){vec4 c=texture2D(t,u)*.227;c+=(texture2D(t,u+p*1.385)+texture2D(t,u-p*1.385))*.316;c+=(texture2D(t,u+p*3.23)+texture2D(t,u-p*3.23))*.0703;gl_FragColor=c;}', { t: { value: null }, p: { value: new THREE.Vector2() } });
    this.mix = M(`varying vec2 u;uniform sampler2D t,b0,b1,d;uniform float nr,fr,fo,df,vg,ex,sat,ca;uniform vec2 p;
float Z(vec2 q){float z=texture2D(d,q).r;return nr*fr/(fr-z*(fr-nr));}vec3 aces(vec3 x){x*=1.3;vec3 a=x*(x+.0245786)-.000090537,b=x*(.983729*x+.432951)+.238081;return clamp(a/b,0.,1.);}
void main(){vec3 c;if(df>.01){float z=Z(u),co=clamp(abs(z-fo)/fo*1.4-.12,0.,1.)*df;c=vec3(0.);float w=0.;for(int i=0;i<22;i++){float a=float(i)*2.4,r=sqrt(float(i)/22.);vec2 q=u+vec2(cos(a),sin(a))*r*co*p*15.;float z2=Z(q),k=(z2<z-.8&&abs(z2-fo)<fo*.12)?.05:1.;c+=min(texture2D(t,q).rgb,vec3(8.))*k;w+=k;}c/=w;}else c=texture2D(t,u).rgb;
if(ca>0.){vec2 o=(u-.5)*ca;c.r=texture2D(t,u+o).r;c.b=texture2D(t,u-o).b;}c+=texture2D(b0,u).rgb*.1+texture2D(b1,u).rgb*.13;c=aces(c*ex);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c=mix(c,c*c*(3.-2.*c),.22);vec2 v=u-.5;c*=1.-dot(v,v)*vg*.8;gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`, { t: { value: null }, b0: { value: null }, b1: { value: null }, d: { value: null }, nr: { value: .1 }, fr: { value: 900 }, fo: { value: 10 }, df: { value: 0 }, vg: { value: .55 }, ex: { value: 1 }, sat: { value: .98 }, ca: { value: 0 }, p: { value: new THREE.Vector2() } });
  }
  size(w, h) { if (!this.on) return; this.main.setSize(w, h); const f = [4, 4, 12, 12]; this.b.forEach((b, i) => b.setSize(Math.max(2, w / f[i] | 0), Math.max(2, h / f[i] | 0))); this.w = w; this.h = h; }
  pass(m, to) { this.m.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.c); }
  render(scene, cam, o) {
    const r = this.r; if (!this.on) { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = o.ex * .7; r.setRenderTarget(null); r.render(scene, cam); return; } r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.main); r.render(scene, cam); const [a, b, c, d] = this.b, D = this.down.uniforms, B = this.blur.uniforms, U = this.mix.uniforms;
    D.t.value = this.main.texture; D.p.value.set(1.4 / this.w, 1.4 / this.h); D.th.value = 1.15; this.pass(this.down, a); for (let i = 0; i < 2; i++) { B.t.value = a.texture; B.p.value.set(1 / a.width, 0); this.pass(this.blur, b); B.t.value = b.texture; B.p.value.set(0, 1 / a.height); this.pass(this.blur, a); } D.t.value = a.texture; D.p.value.set(1 / a.width, 1 / a.height); D.th.value = -2; this.pass(this.down, c); for (let i = 0; i < 2; i++) { B.t.value = c.texture; B.p.value.set(1 / c.width, 0); this.pass(this.blur, d); B.t.value = d.texture; B.p.value.set(0, 1 / c.height); this.pass(this.blur, c); }
    U.t.value = this.main.texture; U.b0.value = a.texture; U.b1.value = c.texture; U.d.value = this.main.depthTexture; U.nr.value = cam.near; U.fr.value = cam.far; U.fo.value = o.focus; U.df.value = o.dof; U.ex.value = o.ex; U.ca.value = o.ca || 0; U.p.value.set(1 / this.w * this.h / 1080, 1 / 1080); this.pass(this.mix, null);
  }
}
