// Ambient occlusion: soft shading where things meet, worked out from the depth buffer at half
// size, blurred without crossing edges, and applied to the picture before bloom.
import * as T from 'three';

const N = q => (q === 'high' ? 14 : 8);
const HEAD = `varying vec2 v;uniform sampler2D d;uniform mat4 iP;
float lin(vec2 u){vec4 p=iP*vec4(0.,0.,texture2D(d,u).r*2.-1.,1.);return p.z/p.w;}
vec3 pos(vec2 u){vec4 p=iP*vec4(u*2.-1.,texture2D(d,u).r*2.-1.,1.);return p.xyz/p.w;}`;

export const aoPass = (pass, q) =>
  pass(
    HEAD.replace('varying vec2 v;', '') +
      `uniform vec2 px;uniform float s,R;
    void main(){vec3 p=pos(v);float z=-p.z;if(z>46.){gl_FragColor=vec4(1.);return;}
      vec3 r=pos(v+vec2(px.x,0.))-p,l=p-pos(v-vec2(px.x,0.)),t=pos(v+vec2(0.,px.y))-p,b=p-pos(v-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
      float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
      float rad=min(R*s/z,.22),sum=0.;float asp=px.x/px.y;
      for(int i=0;i<${N(q)};i++){float f=(float(i)+.5)/${N(q)}.;float a=a0+f*6.2832*5.;
        vec2 u=v+vec2(cos(a)*asp,sin(a))*rad*f;vec3 w=pos(u)-p;float dd=dot(w,w);
        float k=max(0.,1.-dd/(R*R));sum+=k*max(0.,dot(w,n)-.02-.0012*z)/sqrt(dd+.0004);}
      float ao=clamp(1.-sum*2.1/${N(q)}.,0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(26.,46.,z)));}`,
    { d: { value: null }, iP: { value: new T.Matrix4() }, px: { value: new T.Vector2() }, s: { value: 1 }, R: { value: 0.6 } },
  );

export const aoBlur = pass =>
  pass(
    HEAD.replace('varying vec2 v;', '') +
      `uniform sampler2D t;uniform vec2 px;
    void main(){float z=lin(v),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 u=v+px*float(i);float k=exp(-float(i*i)*.12)*max(0.,1.-abs(lin(u)-z)/(.12-.02*z));s+=texture2D(t,u).r*k;w+=k;}
      gl_FragColor=vec4(w>0.?s/w:texture2D(t,v).r);}`,
    { t: { value: null }, d: { value: null }, iP: { value: new T.Matrix4() }, px: { value: new T.Vector2() } },
  );

// Depth of field at half size. F: how far away it is sharp. The blur is kept in alpha, so the
// last pass knows how much of it to use.
export const dofPass = pass =>
  pass(
    HEAD.replace('varying vec2 v;', '') +
      `uniform sampler2D t;uniform float F;uniform vec2 a;
    float coc(vec2 u){float z=max(.3,-lin(u));return clamp((abs(1./z-1./F)-.022)*3.6,0.,1.);}
    void main(){float me=coc(v),far=max(.3,-lin(v)),k=me,w=1.;vec3 s=min(texture2D(t,v).rgb,vec3(9.));
      for(int i=1;i<30;i++){float f=sqrt(float(i)/30.),g=float(i)*2.39996;vec2 u=v+vec2(cos(g),sin(g))*a*f*.0135;float c=coc(u);
        // Something sharp behind never bleeds onto what is in front, and the other way about.
        float q=smoothstep(f-.12,f+.06,-lin(u)>far+.4?min(c,me):c);s+=min(texture2D(t,u).rgb,vec3(9.))*q;k+=c*q;w+=q;}
      gl_FragColor=vec4(s/w,max(me,k/w));}`,
    { t: { value: null }, d: { value: null }, iP: { value: new T.Matrix4() }, F: { value: 6 }, a: { value: new T.Vector2(1, 1) } },
  );

// Give a floor material a mirror image of what stands on it. RU: the uniforms the stage fills in
// (see Stage.reflect). k0 straight down, k1 more at a grazing angle.
export const mirrorU = () => ({ uRef: { value: null }, uRM: { value: new T.Matrix4() }, uRk: { value: 0 } });
export function mirror(m, RU, k0 = 0.24, k1 = 0.55, soft = 1) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, RU);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uRM;varying vec4 vRf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRf=uRM*modelMatrix*vec4(position,1.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uRef;uniform float uRk;varying vec4 vRf;')
      .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular*=.06;')
      .replace(
        '#include <opaque_fragment>',
        `if(uRk>0.){vec2 ru=vRf.xy/vRf.w+(normal-nonPerturbedNormal).xy*vec2(.035,.06);vec3 rc=vec3(0.);float rw=0.;for(int i=-2;i<=2;i++)for(int j=-1;j<=1;j++){vec2 o=vec2(float(j)*.0016,float(i)*.0034)*${soft.toFixed(2)};vec4 rs=texture2D(uRef,ru+o);rc+=min(rs.rgb,vec3(6.));rw+=1.;}rc/=rw;float fr=${k0.toFixed(3)}+${k1.toFixed(3)}*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight=mix(outgoingLight,rc+outgoingLight*.55,fr*uRk);}\n#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `mirror${k0}_${k1}_${soft}`;
  return m;
}
