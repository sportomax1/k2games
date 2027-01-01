// HDR pipeline: MSAA scene + depth → ambient occlusion → per-pixel camera motion blur + sun shafts → bloom → ACES grade.
import * as T from 'three';
import {UnrealBloomPass,FullScreenQuad} from '../vendor/three-r170-addons.min.js';
const vs='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const ign='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
export class Post{constructor(r){this.r=r;this.m4=new T.Matrix4;this.prev=new T.Matrix4;this.first=true;const tx=()=>({value:null});
    this.ao=new FullScreenQuad(new T.ShaderMaterial({uniforms:{tD:tx(),ip:{value:new T.Matrix4},p:{value:new T.Matrix4},res:{value:new T.Vector2}},vertexShader:vs,fragmentShader:`varying vec2 vUv;uniform sampler2D tD;uniform mat4 ip,p;uniform vec2 res;${ign}
      vec3 vp(vec2 u){float d=texture2D(tD,u).r;vec4 c=ip*vec4(vec3(u,d)*2.-1.,1.);return c.xyz/c.w;}
      void main(){vec3 P=vp(vUv);if(-P.z>160.){gl_FragColor=vec4(1.);return;}vec2 e=1./res;vec3 a=vp(vUv+vec2(e.x,0.))-P,b=P-vp(vUv-vec2(e.x,0.)),c=vp(vUv+vec2(0.,e.y))-P,d=P-vp(vUv-vec2(0.,e.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
       float R=clamp(-P.z*.055,.35,1.7),sr=R*p[1][1]*.5/-P.z,o=0.,ph=ign(gl_FragCoord.xy)*6.283;for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,an=ph+float(i)*2.4;vec2 q=vUv+vec2(cos(an)*res.y/res.x,sin(an))*sr*f;vec3 v=vp(q)-P;float l=length(v);o+=max(dot(v,N)/(l+.001)-.09,0.)*smoothstep(R*1.6,R*.3,l);}
       gl_FragColor=vec4(vec3(1.-clamp(o/12.*2.4,0.,.85)),1.);}`}));
    this.mix=new FullScreenQuad(new T.ShaderMaterial({uniforms:{tS:tx(),tD:tx(),tA:tx(),useA:{value:0},ivp:{value:new T.Matrix4},pvp:{value:new T.Matrix4},car:{value:new T.Matrix4},half_:{value:new T.Vector3},blur:{value:0},res:{value:new T.Vector2},sun:{value:new T.Vector3},sunC:{value:new T.Color},shaft:{value:0},N:{value:8}},vertexShader:vs,fragmentShader:`varying vec2 vUv;uniform sampler2D tS,tD,tA;uniform mat4 ivp,pvp,car;uniform vec3 half_,sun,sunC;uniform float blur,shaft,useA;uniform vec2 res;uniform int N;${ign}
      void main(){float d=texture2D(tD,vUv).r;vec4 w=ivp*vec4(vec3(vUv,d)*2.-1.,1.);w/=w.w;float j=ign(gl_FragCoord.xy);vec2 v=vec2(0.);
       if(blur>.001){vec3 l=abs((car*w).xyz);if(any(greaterThan(l,half_))){vec4 q=pvp*w;v=(vUv-(q.xy/q.w*.5+.5))*blur;float L=length(v);if(L>.045)v*=.045/L;}}
       vec3 c=vec3(0.);if(dot(v,v)*res.x*res.x>.6){for(int i=0;i<16;i++){if(i>=N)break;c+=min(texture2D(tS,vUv+v*((float(i)+j)/float(N)-.5)).rgb,vec3(40.));}c/=float(N);}else c=texture2D(tS,vUv).rgb;
       if(useA>.5){vec2 e=1.5/res;float a=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)a+=texture2D(tA,vUv+vec2(x,y)*e*1.3).r;a/=9.;c*=mix(1.,a,.85*exp(-dot(c,vec3(.25))*.6));}
       if(shaft>.01){vec2 dl=(sun.xy-vUv)/22.;vec2 u=vUv+dl*j;float s=0.,k=1.;for(int i=0;i<22;i++){vec2 q=clamp(u,0.,1.);s+=step(.99999,texture2D(tD,q).r)*min(dot(texture2D(tS,q).rgb,vec3(.33)),3.)*k;k*=.955;u+=dl;}c+=sunC*s/22.*shaft*(1.-smoothstep(.1,1.1,length((sun.xy-vUv)*vec2(res.x/res.y,1.))));}
       gl_FragColor=vec4(max(c,0.),1.);}`}));
    this.out=new FullScreenQuad(new T.ShaderMaterial({uniforms:{t:tx(),ex:{value:1},time:{value:0},res:{value:new T.Vector2},drops:{value:0},fade:{value:0},sat:{value:1}},vertexShader:vs,fragmentShader:`varying vec2 vUv;uniform sampler2D t;uniform float ex,time,drops,fade,sat;uniform vec2 res;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      vec3 aces(vec3 c){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(b*c,0.,1.);}
      void main(){vec2 u=vUv;if(drops>.01){vec2 g=vUv*vec2(res.x/res.y,1.)*9.;vec2 i=floor(g),f=fract(g)-.5;float r=h(i),tt=fract(time*.17+r);vec2 o=(vec2(h(i+3.),h(i+7.))-.5)*.6;o.y-=tt*.25;float dd=length(f-o),rr=.16*h(i+9.)*drops*(1.-tt);if(r<.35&&dd<rr)u+=(f-o)*.16*(1.-dd/rr);}
       vec2 q=vUv-.5;float e=dot(q,q);vec3 c;c.g=texture2D(t,u).g;c.r=texture2D(t,u+q*e*.006).r;c.b=texture2D(t,u-q*e*.006).b;c*=ex/.6;c=aces(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c=mix(c,c*c*(3.-2.*c),.16);c*=1.-e*.52;c+=(h(gl_FragCoord.xy+fract(time)*71.)-.5)*.016;gl_FragColor=vec4(c*(1.-fade),1.);}`,depthTest:false,depthWrite:false}));
    this.bloom=new UnrealBloomPass(new T.Vector2(256,256),.34,.55,1.15)}
  size(w,h,q){this.w=w;this.h=h;this.q=q;for(const k of['rt','rb','ra'])this[k]?.dispose();const o={type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false};this.rt=new T.WebGLRenderTarget(w,h,{...o,samples:q.msaa,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});this.rb=new T.WebGLRenderTarget(w,h,{...o,depthBuffer:false});this.ra=q.ao?new T.WebGLRenderTarget(w>>1,h>>1,{depthBuffer:false}):null;this.bloom.setSize(q.low?w/2:w,q.low?h/2:h);this.first=true}
  render(scene,cam,s){const r=this.r,M=this.mix.material.uniforms,O=this.out.material.uniforms;r.setRenderTarget(this.rt);r.render(scene,cam);
    this.m4.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);if(this.first||s.cut){this.prev.copy(this.m4);this.first=false}
    if(this.ra){const A=this.ao.material.uniforms;A.tD.value=this.rt.depthTexture;A.ip.value.copy(cam.projectionMatrixInverse);A.p.value.copy(cam.projectionMatrix);A.res.value.set(this.ra.width,this.ra.height);r.setRenderTarget(this.ra);this.ao.render(r);M.tA.value=this.ra.texture;M.useA.value=1}else M.useA.value=0;
    M.tS.value=this.rt.texture;M.tD.value=this.rt.depthTexture;M.ivp.value.copy(this.m4).invert();M.pvp.value.copy(this.prev);M.car.value.copy(s.carInv);M.half_.value.copy(s.half);M.blur.value=s.blur;M.N.value=this.q.low?5:this.q.mid?8:13;M.res.value.set(this.w,this.h);
    const p=new T.Vector3().copy(cam.position).addScaledVector(s.sun,500).project(cam),f=new T.Vector3;cam.getWorldDirection(f);const on=f.dot(s.sun)>.1&&Math.abs(p.x)<1.6&&Math.abs(p.y)<1.6;M.sun.value.set(p.x*.5+.5,p.y*.5+.5,0);M.shaft.value=on&&!this.q.low?s.shaft*Math.min(1,(f.dot(s.sun)-.1)*2):0;M.sunC.value.copy(s.sunC);
    r.setRenderTarget(this.rb);this.mix.render(r);this.prev.copy(this.m4);
    this.bloom.strength=s.bloom;this.bloom.render(r,null,this.rb,0,false);
    O.t.value=this.rb.texture;O.ex.value=s.ex;O.time.value=s.time%100;O.res.value.set(this.w,this.h);O.drops.value=s.drops;O.fade.value=s.fade;O.sat.value=s.sat;r.setRenderTarget(null);this.out.render(r)}}
