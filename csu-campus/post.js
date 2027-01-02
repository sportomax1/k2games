// High-quality frame: 4x MSAA HDR target, depth-based ambient occlusion, bloom and a light grade.
import * as T from 'three';
import { FullScreenQuad, UnrealBloomPass } from 'three-addons';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r, cam) {
    this.r = r; this.cam = cam; const s = r.getDrawingBufferSize(new T.Vector2()); this.rt = new T.WebGLRenderTarget(s.x, s.y, { samples: 4, type: T.HalfFloatType, depthTexture: new T.DepthTexture(s.x, s.y, T.UnsignedIntType) }); this.ao = new T.WebGLRenderTarget(s.x >> 1, s.y >> 1, { type: T.UnsignedByteType, depthBuffer: false });
    this.bloom = new UnrealBloomPass(new T.Vector2(s.x >> 1, s.y >> 1), .16, .55, 1.15);
    this.aoM = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: this.rt.depthTexture }, ip: { value: new T.Matrix4() }, pr: { value: new T.Matrix4() }, px: { value: new T.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tD; uniform mat4 ip, pr; uniform vec2 px;
      vec3 vp(vec2 u){ vec4 p=ip*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float d=texture2D(tD,vUv).x; vec3 P=vp(vUv); if(d>=.99999||-P.z>260.){ gl_FragColor=vec4(1.); return; }
        vec3 a=vp(vUv+vec2(px.x,0.))-P, b=P-vp(vUv-vec2(px.x,0.)), c=vp(vUv+vec2(0.,px.y))-P, e=P-vp(vUv-vec2(0.,px.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
        float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, occ=0.; float R=1.5+min(2.5,-P.z*.02); float sr=clamp(R*pr[1][1]*.5/-P.z,.004,.16);
        for(int i=0;i<14;i++){ float t=(float(i)+.5)/14.; float an=rot+t*17.6; vec2 o=vec2(cos(an),sin(an))*sr*t; o.x*=pr[0][0]/pr[1][1]; vec3 v=vp(vUv+o)-P; float l=length(v); occ+=max(0.,dot(v,N)/max(l,.001)-.12-.0006*-P.z)*smoothstep(R*1.8,R*.2,l); }
        float ao=clamp(1.-occ/14.*2.3,0.,1.); ao=mix(ao,1.,smoothstep(120.,260.,-P.z)); gl_FragColor=vec4(ao,clamp(-P.z/260.,0.,1.),0.,1.); }` });
    this.cM = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: this.rt.texture }, tA: { value: this.ao.texture }, px: { value: new T.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tC, tA; uniform vec2 px; void main(){ vec2 c=texture2D(tA,vUv).xy; float s=0.,w=0.; for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){ vec2 q=texture2D(tA,vUv+(vec2(x,y)+.5)*px).xy; float k=max(.001,1.-abs(q.y-c.y)*90.); s+=q.x*k; w+=k; }
      vec3 col=texture2D(tC,vUv).rgb; float a=s/w; col*=mix(vec3(a),vec3(1.),.12+.5*smoothstep(.7,2.5,dot(col,vec3(.33)))); vec2 v=vUv-.5; col*=1.-dot(v,v)*.34; float l=dot(col,vec3(.2126,.7152,.0722)); col=max(vec3(0.),mix(vec3(l),col,1.1)); gl_FragColor=vec4(col,1.);
      \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    this.q1 = new FullScreenQuad(this.aoM); this.q2 = new FullScreenQuad(this.cM); this.resize();
  }
  resize() { const s = this.r.getDrawingBufferSize(new T.Vector2()); this.rt.setSize(s.x, s.y); const a = [Math.max(1, s.x >> 1), Math.max(1, s.y >> 1)]; this.ao.setSize(...a); this.bloom.setSize(...a); this.aoM.uniforms.px.value.set(1 / s.x, 1 / s.y); this.cM.uniforms.px.value.set(1 / a[0], 1 / a[1]); }
  render(scene) { const r = this.r, u = this.aoM.uniforms; r.setRenderTarget(this.rt); r.render(scene, this.cam); u.ip.value.copy(this.cam.projectionMatrixInverse); u.pr.value.copy(this.cam.projectionMatrix); r.setRenderTarget(this.ao); this.q1.render(r); this.bloom.render(r, null, this.rt, 0, false); r.setRenderTarget(null); this.q2.render(r); }
}
