// Route Rush core: deterministic course generation, terrain, vehicle dynamics, run codec. No rendering code.
// GEN is part of every online course id. Bump it whenever generation or physics changes so old ghosts stay with old courses.
export const GEN='g2';
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const wrap=a=>{a=(a+Math.PI)%(2*Math.PI);return a<0?a+Math.PI:a-Math.PI};
export function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}h^=h>>>13;h=Math.imul(h,1540483477);return(h^h>>>15)>>>0}
export function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const h2=(x,y,s)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
export function noise(x,y,s=0){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return lerp(lerp(h2(i,j,s),h2(i+1,j,s),u),lerp(h2(i,j+1,s),h2(i+1,j+1,s),u),v)*2-1}
export function fbm(x,y,s,o=4){let a=.5,r=0;for(let i=0;i<o;i++){r+=a*noise(x,y,s+i*17);x=x*2.03+11.7;y=y*2.03-7.3;a*=.5}return r}

export const HW=5.7,STEP=4,BAR=HW+1.15,SEA=0;
export const REGIONS={
 coast:{name:'Coast',base:16,amp:12,road:6,curv:1,k:['sweep','s','sweep','mid'],tree:'palm'},
 city:{name:'City',base:24,amp:5,road:3,curv:.8,k:['sweep','mid','long'],tree:'oak'},
 forest:{name:'Forest',base:46,amp:34,road:12,curv:1.1,k:['s','mid','sweep','mid'],tree:'pine'},
 alpine:{name:'Alpine pass',base:120,amp:60,road:22,curv:1.3,k:['hair','mid','s','hair','sweep'],tree:'pine'},
 desert:{name:'Canyon',base:60,amp:40,road:13,curv:1,k:['sweep','s','mid','long'],tree:'cactus'}};
export const PRACTICE=[
 {id:'p-harbor',name:'Harbor Run',desc:'Fast coastal sweepers, clear noon',regions:['coast','city'],len:3200,hour:13,weather:'clear'},
 {id:'p-switchback',name:'Switchback Pass',desc:'Hairpins and elevation',regions:['forest','alpine'],len:3400,hour:17.9,weather:'clear'},
 {id:'p-redrock',name:'Redrock Canyon',desc:'Crests, jumps and heat haze',regions:['desert'],len:3600,hour:9,weather:'clear'},
 {id:'p-neonrain',name:'Neon Rain',desc:'City at night, soaked asphalt',regions:['city','coast'],len:3200,hour:22,weather:'rain'},
 {id:'p-timberfog',name:'Timber Fog',desc:'Low visibility through the pines',regions:['forest'],len:3200,hour:7.2,weather:'fog'},
 {id:'p-grandtour',name:'Grand Tour',desc:'Five regions in one long stage',regions:['coast','city','forest','alpine','desert'],len:8200,hour:16,weather:'cloudy'}];
const A=['Crimson','Silver','Copper','Midnight','Golden','Cobalt','Ember','Falcon','Thunder','Velvet','Granite','Lone','Hollow','Northern','Broken','Wild'],B=['Ridge','Coast','Divide','Crossing','Pass','Mile','Loop','Gorge','Shore','Summit','Run','Bend','Valley','Horizon','Stage','Traverse'];

export const dayKey=(t=Date.now())=>'d-'+new Date(t).toISOString().slice(0,10);
export function spec(key){
  const p=PRACTICE.find(c=>c.id===key),r=rng(hashStr(GEN+key));
  if(p)return{...p,key,seed:hashStr(key)};
  const all=Object.keys(REGIONS),regs=[];while(regs.length<3){const q=all[r()*all.length|0];if(!regs.includes(q))regs.push(q)}
  const name=A[r()*A.length|0]+' '+B[r()*B.length|0],w=r();
  return{key,id:key,name,seed:hashStr(key),regions:regs,len:2800+Math.round(r()*1200),hour:[8.5,10,11.5,13,15,17,18.1][r()*7|0],weather:w<.62?'clear':w<.81?'cloudy':w<.94?'rain':'fog',desc:regs.map(k=>REGIONS[k].name).join(' → ')}
}
// Weather/time are functions of race time, so every driver gets identical conditions.
export function conditions(s,t){
  const n=noise(t/45,3.3,s.seed%9973);
  let rain=s.weather==='rain'?clamp(.7+.35*n,.25,1):0,cloud={clear:.18,cloudy:.72,rain:.95,fog:.6}[s.weather]+.08*n,fog={clear:0,cloudy:.12,rain:.3,fog:.85}[s.weather]*(1+.25*n);
  return{rain,cloud:clamp(cloud,0,1),fog,wet:s.weather==='rain'?clamp(.65+rain*.35,0,1):s.weather==='fog'?.22:0,hour:(s.hour+t/110)%24}
}

const CELL=32;
function road(pts,hw,main){ // pts: {x,z}
  const n=pts.length,R={n,hw,main,x:new Float64Array(n),z:new Float64Array(n),y:new Float64Array(n),h:new Float64Array(n),k:new Float64Array(n),b:new Float64Array(n),s:new Float64Array(n),kind:new Uint8Array(n),rail:new Uint8Array(n)};
  for(let i=0;i<n;i++){R.x[i]=pts[i].x;R.z[i]=pts[i].z;if(i)R.s[i]=R.s[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z)}
  for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);R.h[i]=Math.atan2(R.x[b]-R.x[a],R.z[b]-R.z[a])}
  for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);R.k[i]=wrap(R.h[b]-R.h[a])/Math.max(.1,R.s[b]-R.s[a])}
  R.len=R.s[n-1];return R}
function blur(a,w,times=2){const n=a.length;for(let q=0;q<times;q++){const p=new Float64Array(n+1);for(let i=0;i<n;i++)p[i+1]=p[i]+a[i];for(let i=0;i<n;i++){const l=Math.max(0,i-w),r=Math.min(n,i+w+1);a[i]=(p[r]-p[l])/(r-l)}}return a}

// The route traces a distinct peninsula / island rim, not an endless strip of land.
 // Arc-length resampling keeps the original physics, replay and road mesh interfaces.
function planMain(S,r){
  const tau=Math.PI*2,start=r()*tau,dir=r()<.5?1:-1,span=(1.47+r()*.27)*Math.PI;
  const phases=Array.from({length:4},()=>r()*tau),a=.13+r()*.06,b=.048+r()*.029,c=.018+r()*.014;
  const aspect=.77+r()*.47,twist=.022+r()*.017,shape=t=>1+a*Math.sin(3*t+phases[0])+b*Math.cos(5*t+phases[1])+c*Math.sin(8*t+phases[2])+.09*Math.cos(2*t+phases[3])+twist*Math.sin(11*t+phases[0]);
  const polar=t=>shape(t)/Math.sqrt(Math.sin(t)**2/aspect**2+Math.cos(t)**2);
  // Some courses swing through an inland saddle, others hug the coastline.
  const cutAngle=start+dir*span*(.32+r()*.36),cutDepth=r()<.72?.14+r()*.22:0,cutWidth=.31+r()*.17;
  const routeRadius=t=>polar(t)*(1-cutDepth*Math.exp(-.5*(wrap(t-cutAngle)/cutWidth)**2));
  const raw=t=>({x:Math.sin(t)*routeRadius(t),z:Math.cos(t)*routeRadius(t)});
  const dense=[];let len=0;for(let i=0;i<=2400;i++){const v=raw(start+dir*span*i/2400);if(i)len+=Math.hypot(v.x-dense[i-1].x,v.z-dense[i-1].z);dense.push({...v,s:len})}
  const scale=S.len/len,pts=[];let j=1;
  for(let d=0;d<=S.len;d+=STEP){const q=d/scale;while(j<dense.length-1&&dense[j].s<q)j++;const u=dense[j-1],v=dense[j],f=clamp((q-u.s)/(v.s-u.s),0,1);pts.push({x:lerp(u.x,v.x,f)*scale,z:lerp(u.z,v.z,f)*scale})}
  // Avoid sharp or self-overlapping curves. The gap between start and finish is intentional.
  const R=road(pts,HW,true);for(let i=1;i<R.n-1;i++)if(Math.abs(R.k[i])>.031)return null;
  for(let i=0;i<R.n;i+=4)for(let j=i+28;j<R.n;j+=4)if(Math.hypot(R.x[i]-R.x[j],R.z[i]-R.z[j])<48)return null;
  return{pts,start,dir,span,scale,radius:t=>polar(t)*scale,phases}
}

export function generate(key,opt={}){
  const S=spec(key);let plan,att=0;do{plan=planMain(S,rng(S.seed+att*7919))}while(!plan&&++att<400);
  if(!plan)throw Error('Could not generate island route');
  const r=rng(S.seed^0xabcdef),W={spec:S,key,seed:S.seed%100000,roads:[],hash:new Map},M=road(plan.pts,HW,true);W.main=M;W.roads.push(M);
  const tau=2*Math.PI,nr=S.regions.length,wt=new Float64Array(nr);
  const {start,dir,span,scale,radius,phases}=plan;
  // Coastline is continuous and unique to the seed. Coves, headlands and beaches sit outside the route.
  const edge=t=>radius(t)+scale*(.22+.105*Math.sin(4*t+phases[1])+.058*Math.cos(9*t+phases[2]))+38;
  W.island={radius:scale,edge,max:Math.max(...Array.from({length:180},(_,i)=>edge(i/180*tau)))+45};
  W.cx=()=>0;W.z0=-W.island.max;W.z1=W.island.max;
  W.shore=(x,z)=>edge(Math.atan2(x,z))-Math.hypot(x,z);
  W.mods=[];
  const angular=(x,z)=>{const f=((dir*(Math.atan2(x,z)-start)%tau)+tau)%tau;return f<=span?f/span:1+(f-span)/(tau-span)};
  W.regionW=(x,z)=>{const f=angular(x,z),u=f*nr+noise(x/260,z/260,W.seed)*.12;wt.fill(0);
    if(f>1){const a=smooth(0,1,f-1);wt[nr-1]=1-a;wt[0]+=a;const m=smooth(0,scale*.24,Math.hypot(x,z));for(let i=0;i<nr;i++)wt[i]=lerp(1/nr,wt[i],m);return wt}
    let sum=0;for(let i=0;i<nr;i++){let w=1;if(i>0)w*=smooth(i-.23,i+.23,u);if(i<nr-1)w*=1-smooth(i+1-.23,i+1+.23,u);wt[i]=w;sum+=w}const m=smooth(0,scale*.24,Math.hypot(x,z));for(let i=0;i<nr;i++)wt[i]=lerp(1/nr,wt[i]/(sum||1),m);return wt};
  W.regionAt=(x,z)=>{const w=W.regionW(x,z);let b=0;for(let i=1;i<nr;i++)if(w[i]>w[b])b=i;return S.regions[b]};
  const height=(x,z)=>{const w=W.regionW(x,z),t=Math.atan2(x,z),rho=Math.hypot(x,z),shore=W.shore(x,z),inner=1-smooth(.20,.94,rho/radius(t)),f=fbm(x/215,z/215,W.seed+31,4),large=fbm(x/500,z/500,W.seed+77,3);
    const hill=inner*(35+85*(.5+.5*large)+24*Math.sin(t*3+phases[0]));
    let y=0;for(let i=0;i<nr;i++){if(w[i]<.001)continue;const id=S.regions[i],g=REGIONS[id];const base={coast:11,city:18,forest:31,alpine:64,desert:38}[id];
      let v=base+f*g.road*2.2+hill;
      if(id==='coast')v+=inner*(15+f*15);
      if(id==='city')v-=hill*.43;
      if(id==='forest')v+=inner*(35+f*35);
      if(id==='alpine')v+=inner*(115+70*Math.abs(large))*(.65+.35*Math.sin(t*2+phases[3]))+f*18;
      if(id==='desert'){const q=(f*.85+.5)*3;v+=inner*(Math.floor(q)+smooth(.65,.95,q%1))*28}
      y+=w[i]*v}
    return shore<0?Math.max(-34,shore*.25):y*smooth(0,Math.min(120,scale*.23),shore)+shore*.012
  };
  const low=(x,z)=>Math.max(7,height(x,z));
  W.natural=(x,z)=>{let y=height(x,z);for(const m of W.mods){const dx=x-m.x,dz=z-m.z,al=dx*m.tx+dz*m.tz,ac=dx*m.tz-dz*m.tx;if(Math.abs(al)<m.r*3&&Math.abs(ac)<480){const g=Math.exp(-(al*al)/(m.r*m.r))*(1-smooth(160,480,Math.abs(ac)));y=m.h<0?Math.min(y,lerp(y,m.y+m.h,g)):y+m.h*g}}return y};
  // road profile
  for(let i=0;i<M.n;i++)M.y[i]=low(M.x[i],M.z[i]);blur(M.y,14,2);
  const grade=(R,g)=>{for(let q=0;q<2;q++){for(let i=1;i<R.n;i++)R.y[i]=clamp(R.y[i],R.y[i-1]-g*STEP,R.y[i-1]+g*STEP);for(let i=R.n-2;i>=0;i--)R.y[i]=clamp(R.y[i],R.y[i+1]-g*STEP,R.y[i+1]+g*STEP)}};
  grade(M,.085);blur(M.y,6,2);for(let i=0;i<M.n;i++)M.y[i]=Math.max(M.y[i],SEA+5);for(let q=0;q<700;q++)for(let i=1;i<M.n-1;i++){const m=(M.y[i-1]+M.y[i+1])/2;M.y[i]=clamp(M.y[i],m-.04,m+.0075)}
  W.jumps=[];W.junctions=[];W.tunnels=[];W.bridges=[];const used=new Uint8Array(M.n);used.fill(1,0,36);used.fill(1,M.n-40);
  const straight=(a,b,kmax)=>{for(let i=a;i<=b;i++)if(i<0||i>=M.n||used[i]||Math.abs(M.k[i])>kmax)return false;return true},take=(a,b)=>used.fill(1,Math.max(0,a),b+1);
  const places=(cnt,half,kmax,fn,ok=()=>true)=>{for(let t=0;t<300&&cnt>0;t++){const i=40+r()*(M.n-85)|0;if(straight(i-half,i+half,kmax)&&ok(i)){take(i-half-3,i+half+3);fn(i);cnt--}}};
  const reg=i=>W.regionAt(M.x[i],M.z[i]),size=S.len/4500;
  places(Math.max(1,Math.round(2*size)),19,.010,i=>{const q=14+(r()*7|0);M.kind.fill(1,i-q,i+q+1);W.tunnels.push([i-q,i+q]);W.mods.push({x:M.x[i],z:M.z[i],tx:Math.sin(M.h[i]),tz:Math.cos(M.h[i]),r:q*STEP*.95,h:34,y:M.y[i]})},i=>['alpine','forest','desert'].includes(reg(i)));
  places(Math.max(2,Math.round(2*size)+1),17,.012,i=>{const q=12+(r()*6|0);M.kind.fill(2,i-q,i+q+1);W.bridges.push([i-q,i+q]);W.mods.push({x:M.x[i],z:M.z[i],tx:Math.sin(M.h[i]),tz:Math.cos(M.h[i]),r:q*STEP*.62,h:-Math.min(M.y[i]+5,55),y:M.y[i]})});
  const sides=[];places(Math.round(7*size)+4,7,.0055,i=>sides.push(i));
  places(Math.round(2*size),9,.004,i=>{W.jumps.push(i);for(let q=-10;q<=10;q++)M.y[i+q]+=.95*Math.exp(-((q*STEP)**2)/(2*18*18))},i=>{for(let q=-8;q<=8;q+=4)if(M.y[i+q-3]+M.y[i+q+3]-2*M.y[i+q]<-.2)return false;for(let q=0;q<34;q++)if(Math.abs(M.k[Math.min(M.n-1,i+q)])>.005)return false;return Math.abs(M.y[i+10]-M.y[i-10])<4&&Math.abs(M.y[i+20]-M.y[i])<5});
  for(let i=0;i<M.n;i++)M.b[i]=clamp(M.k[i]*13,-.15,.15);blur(M.b,5,2);
  // side roads: loops leaving and rejoining the main road
  sides.sort((a,b)=>a-b);const add=(R)=>{W.roads.push(R);return R};
  const freeJ=new Set;
  for(let a=0;a<sides.length;a++)for(let b=a+1;b<Math.min(sides.length,a+3);b++)for(const sd of[1,-1]){const i=sides[a],j=sides[b];if(freeJ.has(i+'|'+sd)||freeJ.has(j+'|'+sd))continue;
    const P=q=>({x:M.x[q],z:M.z[q],nx:Math.cos(M.h[q])*sd,nz:-Math.sin(M.h[q])*sd}),p=P(i),q=P(j),ch=Math.hypot(p.x-q.x,p.z-q.z);if(ch<155||ch>1250)continue;
    let best=null;for(const f of[.5,.72,1,.32]){const c=ch*f,pts=[];const B=t=>{const u=1-t,a=u*u*u,b=3*u*u*t,d=3*u*t*t,e=t*t*t;return{x:a*p.x+b*(p.x+p.nx*c)+d*(q.x+q.nx*c)+e*q.x,z:a*p.z+b*(p.z+p.nz*c)+d*(q.z+q.nz*c)+e*q.z}};
      let last=B(0),acc=0;pts.push(last);for(let t=1;t<=3000;t++){const v=B(t/3000);acc+=Math.hypot(v.x-last.x,v.z-last.z);last=v;if(acc>=STEP){pts.push(v);acc=0}}const end=B(1);if(Math.hypot(end.x-pts.at(-1).x,end.z-pts.at(-1).z)<STEP*.55)pts[pts.length-1]=end;else pts.push(end);
      let ok=true;for(let u=0;u<pts.length&&ok;u+=2){const near=Math.min(u,pts.length-1-u)*STEP;for(const R of W.roads){for(let m=0;m<R.n;m+=3){const d=Math.hypot(R.x[m]-pts[u].x,R.z[m]-pts[u].z);if(d<Math.min(60,near*.8-8)){ok=false;break}if(d>90)m+=Math.floor((d-90)/STEP/3)*3}if(!ok)break}if(ok&&(W.shore(pts[u].x,pts[u].z)<14||W.natural(pts[u].x,pts[u].z)<4))ok=false}
      if(ok){best=pts;break}}
    if(!best)continue;const R=road(best,4.6,false);for(let u=0;u<R.n;u++)R.y[u]=low(R.x[u],R.z[u]);blur(R.y,16,2);grade(R,.10);
    const ya=M.y[i],yb=M.y[j];for(let u=0;u<R.n;u++){const e0=smooth(4,40,u),e1=smooth(4,40,R.n-1-u);R.y[u]=lerp(ya,lerp(yb,R.y[u],e1),e0)}
    // Keep both junctions exactly at the main road while limiting side-road grades.
    if(Math.abs(ya-yb)>R.len*.11)continue;
    for(let u=0;u<R.n;u++){const a=R.s[u],b=R.len-a;R.y[u]=clamp(R.y[u],Math.max(ya-a*.11,yb-b*.11),Math.min(ya+a*.11,yb+b*.11))}
    for(let u=1;u<R.n;u++){const d=(R.s[u]-R.s[u-1])*.11;R.y[u]=clamp(R.y[u],R.y[u-1]-d,R.y[u-1]+d)}
    for(let u=R.n-2;u>=0;u--){const d=(R.s[u+1]-R.s[u])*.11;R.y[u]=clamp(R.y[u],R.y[u+1]-d,R.y[u+1]+d)}
    for(let u=0;u<R.n;u++)R.b[u]=clamp(R.k[u]*9,-.08,.08)*smooth(3,14,u)*smooth(3,14,R.n-1-u);
    for(const[q,e]of[[i,0],[j,R.n-1]]){const gr=(M.y[q+1]-M.y[q-1])/(2*STEP),dot=Math.sin(M.h[q])*Math.cos(R.h[e])-Math.cos(M.h[q])*Math.sin(R.h[e]);for(let u=0;u<14;u++)R.b[Math.abs(e-u)]-=gr*dot*(1-smooth(3,14,u))}
    add(R);freeJ.add(i+'|'+sd);freeJ.add(j+'|'+sd);W.junctions.push({i,sd},{i:j,sd})}
  W.roads.forEach((R,ri)=>{for(let i=0;i<R.n;i++){const k=Math.floor(R.x[i]/CELL)+','+Math.floor(R.z[i]/CELL);let c=W.hash.get(k);if(!c)W.hash.set(k,c=[]);c.push(ri,i)}});
  // nearest road point. rad in cells.
  const Q={};W.near=(x,z,out={},rad=1,only=-1)=>{const a=Math.floor(x/CELL),b=Math.floor(z/CELL);let bd=1e9,br=-1,bi=-1,md=1e9,mi=-1;
    for(let i=a-rad;i<=a+rad;i++)for(let j=b-rad;j<=b+rad;j++){const c=W.hash.get(i+','+j);if(c)for(let q=0;q<c.length;q+=2){if(only>=0&&c[q]!==only)continue;const R=W.roads[c[q]],m=c[q+1];let d=(R.x[m]-x)**2+(R.z[m]-z)**2;if(R.main&&d<md){md=d;mi=m}if(d<bd){bd=d;br=c[q];bi=m}}}
    if(br<0){out.d=1e9;out.r=-1;return out}if(br>0&&md<110){project(W.roads[0],mi,x,z,out,0);if(out.d<=HW+.3)return out}return project(W.roads[br],bi,x,z,out,br)};
  function project(R,i,x,z,out,ri){let sx=x-R.x[i],sz=z-R.z[i],al=sx*Math.sin(R.h[i])+sz*Math.cos(R.h[i]);let j=al>=0?i:i-1;let end=false;if(j<0){j=0}if(j>=R.n-1)j=R.n-2;
    const dx=R.x[j+1]-R.x[j],dz=R.z[j+1]-R.z[j],L2=dx*dx+dz*dz;let t=((x-R.x[j])*dx+(z-R.z[j])*dz)/L2;end=t<-.01||t>1.01;const over=t;t=clamp(t,0,1);
    const px=x-R.x[j]-dx*t,pz=z-R.z[j]-dz*t,l=Math.sqrt(L2);out.lat=(px*dz-pz*dx)/l;out.d=end?Math.hypot(px,pz):Math.abs(out.lat);out.end=end;out.r=ri;out.i=j;out.t=t;out.s=lerp(R.s[j],R.s[j+1],t);
    // Catmull-Rom height keeps the surface smooth under the suspension
    const y0=R.y[Math.max(0,j-1)],y1=R.y[j],y2=R.y[j+1],y3=R.y[Math.min(R.n-1,j+2)];
    out.yc=y1+.5*t*(y2-y0+t*(2*y0-5*y1+4*y2-y3+t*(3*(y1-y2)+y3-y0)));out.bank=-lerp(R.b[j],R.b[j+1],t);out.y=out.yc+out.lat*out.bank;out.kind=R.kind[t<.5?j:j+1];out.hw=R.hw;return out}
  W.project=project;
  W.at=(s,lat=0,o={})=>{s=clamp(s,0,M.len-.01);let i=Math.min(M.n-2,s/STEP|0);while(i>0&&M.s[i]>s)i--;while(i<M.n-2&&M.s[i+1]<=s)i++;const t=(s-M.s[i])/(M.s[i+1]-M.s[i]);o.h=M.h[i]+wrap(M.h[i+1]-M.h[i])*t;o.x=lerp(M.x[i],M.x[i+1],t)+Math.cos(o.h)*lat;o.z=lerp(M.z[i],M.z[i+1],t)-Math.sin(o.h)*lat;o.bank=-lerp(M.b[i],M.b[i+1],t);o.y=lerp(M.y[i],M.y[i+1],t)+lat*o.bank;o.k=lerp(M.k[i],M.k[i+1],t);o.grade=(M.y[i+1]-M.y[i])/STEP;o.i=i;o.kind=M.kind[i];return o};
  const nq={};
  W.terrain=(x,z)=>{let y=W.natural(x,z);const a=Math.floor(x/CELL),b=Math.floor(z/CELL);let sw=0,sy=0,d1=1e9,ds=1e9,tun=0,ty=0;
    for(let i=a-3;i<=a+3;i++)for(let j=b-3;j<=b+3;j++){const c=W.hash.get(i+','+j);if(c)for(let q=0;q<c.length;q+=2){const R=W.roads[c[q]],m=c[q+1],d2=(R.x[m]-x)**2+(R.z[m]-z)**2;if(d2>9216)continue;const d=Math.sqrt(d2);if(R.kind[m]){if(d<ds){ds=d;tun=R.kind[m];ty=R.y[m]}}else{const w=1/((d2+6)*(d2+6));sw+=w;sy+=w*R.y[m];if(d<d1)d1=d}}}
    if(sw>0){let inf=1-smooth(14,62,d1);if(ds<1e8)inf*=clamp(.5+(ds-d1)/(3+.5*Math.min(ds,d1)),0,1);
      let t=sy/sw;if(d1<34){W.near(x,z,nq,1);if(nq.r>=0&&nq.kind===0)t=lerp(nq.y,t,smooth(nq.hw+5,nq.hw+20,nq.d))}y=lerp(y,t-.55,inf)}
    if(tun===1&&ds<46&&ds<d1-1)y=Math.max(y,lerp(ty+10.5,y,smooth(20,46,ds)));
    if(tun===2&&ds<30&&ds<d1)y=Math.min(y,ty-5);
    // never let a hillside poke through the road surface where a bridge meets the ground
    if(Math.min(d1,ds)<26){W.near(x,z,nq,1);if(nq.r>=0&&nq.kind!==1&&nq.d<nq.hw+16)y=Math.min(y,nq.y-.5+Math.max(0,nq.d-nq.hw-9)*1.2)}
    return y};
  // rails: bridges, sharp bends, steep drops. bit1 = left, bit2 = right
  for(let i=0;i<M.n;i++){if(M.kind[i]){M.rail[i]=3;continue}let f=0;const c=Math.cos(M.h[i]),s=Math.sin(M.h[i]);
    if(M.k[i]>.0055)f|=2;if(M.k[i]<-.0055)f|=1;for(const[sd,bit]of[[1,1],[-1,2]]){if(W.terrain(M.x[i]+c*sd*34,M.z[i]-s*sd*34)<M.y[i]-6)f|=bit}M.rail[i]=f}
  for(let p=0;p<3;p++){const c=M.rail.slice();for(let i=2;i<M.n-2;i++)M.rail[i]|=c[i-1]&c[i+1]|(p<2?c[i-1]|c[i+1]:0)}
  for(const{i,sd}of W.junctions)for(let q=-4;q<=4;q++)M.rail[i+q]&=sd>0?~1:~2;
  W.start=30;W.finish=M.len-70;W.length=W.finish-W.start;
  W.par=parTime(W);W.medals={gold:W.par*1.2,silver:W.par*1.36,bronze:W.par*1.62};
  if(!opt.noProps)scatter(W,rng(S.seed^0x5151));
  W.traffic=makeTraffic(W,rng(S.seed^0x7777));
  return W}

function parTime(W){const M=W.main,v=new Float64Array(M.n);for(let i=0;i<M.n;i++){const q=Math.max(3,Math.min(M.n-4,i)),yy=(M.y[q-3]+M.y[q+3]-2*M.y[q])/(9*STEP*STEP);v[i]=Math.min(80,Math.sqrt(12.5/Math.max(Math.abs(M.k[i])-1.27*Math.min(0,yy)*(Math.abs(M.k[i])>.0008?1:0),1e-5)))}v[0]=5;for(let i=1;i<M.n;i++)v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*STEP*Math.min(9.5,290/v[i-1])));for(let i=M.n-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*STEP*10.5));W.vref=v;let t=0;for(let i=1;i<M.n;i++)if(M.s[i]>W.start&&M.s[i]<W.finish)t+=STEP/Math.max(5,v[i]);return t}

function scatter(W,r){ // trees, rocks, buildings, lamps: {t,x,z,y,s,a}
  const M=W.main,P=W.props=[],grid=W.solid=new Map,o={},B=W.buildings=[];
  const put=(x,z,e)=>{const k=Math.floor(x/16)+','+Math.floor(z/16);(grid.get(k)||grid.set(k,[]).get(k)).push(e)};
  W.lamps=[];
  const building=(x,z,w,d,h,a,rural)=>{const R=Math.hypot(w,d)/2;W.near(x,z,o,2);if(o.r>=0&&o.d<o.hw+4+R)return;
    if(B.some(b=>Math.abs(b.x-x)<55&&Math.hypot(b.x-x,b.z-z)<(b.R+R)*.94))return;
    const y=W.terrain(x,z);if(y<4||W.shore(x,z)<22)return;
    const slope=Math.max(...[[w/2,0],[-w/2,0],[0,d/2],[0,-d/2]].map(([dx,dz])=>Math.abs(W.terrain(x+dx,z+dz)-y)));if(slope>3.8)return;
    const b={x,z,y:y-2,w,d,h:h+2,a,R,v:r(),st:r()*4|0,rural};B.push(b);
    for(let gx=Math.floor((x-R-2)/16);gx<=Math.floor((x+R+2)/16);gx++)for(let gz=Math.floor((z-R-2)/16);gz<=Math.floor((z+R+2)/16);gz++){const k=gx+','+gz;(grid.get(k)||grid.set(k,[]).get(k)).push(b)}};
  // Compact hamlets with building heights, roof colors and orientations driven by the seed.
  for(const R of W.roads){const hop=R.main?Math.max(65,Math.floor(R.n/7)):Math.max(38,Math.floor(R.n/3));
    for(let i=25;i<R.n-25;i+=hop)for(const sd of[1,-1]){if(R.kind[i]||r()<.32)continue;
      const g=W.regionAt(R.x[i],R.z[i]);if(g==='alpine'&&r()<.55)continue;
      for(let j=-2;j<=2;j++)for(let row=0;row<2;row++){if(r()<.22)continue;const q=Math.max(1,Math.min(R.n-2,i+j*5)),a=R.h[q],w=7+r()*6,d=8+r()*6,l=sd*(R.hw+16+row*18+r()*4),x=R.x[q]+Math.cos(a)*l,z=R.z[q]-Math.sin(a)*l;
        building(x,z,w,d,4+r()*6,a+(r()<.4?Math.PI/2:0),true)} }}
  // City blocks kept to a small-town / harbor scale rather than a skyscraper corridor.
  for(let i=6;i<M.n-4;i+=6)for(const sd of[1,-1]){const c=Math.cos(M.h[i]),s=Math.sin(M.h[i]);if(M.kind[i])continue;
    for(const row of[0,1,2]){const w=15+r()*12,d=15+r()*13,lat=sd*(HW+12+w/2+row*36+r()*4),x=M.x[i]+c*lat,z=M.z[i]-s*lat;if(W.regionAt(x,z)!=='city'||W.regionW(x,z)[W.spec.regions.indexOf('city')]<.75)continue;W.near(x,z,o,2);if(o.d<o.hw+5+Math.hypot(w,d)/2)continue;
      const R=Math.hypot(w,d)/2;if(B.some(b=>Math.abs(b.x-x)<50&&Math.hypot(b.x-x,b.z-z)<(b.R+R)*.86))continue;const y=W.terrain(x,z);if(y<2)continue;
      building(x,z,w,d,7+row*3+r()*r()*15,M.h[i],r()<.78)}}
  for(let i=5;i<M.n-2;i+=9){const g=W.regionAt(M.x[i],M.z[i]);if((g==='city'||M.kind[i]===2&&g!=='desert')&&M.kind[i]!==1)for(const sd of[1,-1]){const l=sd*(HW+1.9),q=W.at(M.s[i],l);W.near(q.x,q.z,o);if(o.d<o.hw+1.2)continue;const e={t:'lamp',x:q.x,z:q.z,y:M.kind[i]?q.y:Math.min(q.y,W.terrain(q.x,q.z)+.6),a:q.h+(sd>0?-Math.PI/2:Math.PI/2),s:1,c:.25};W.lamps.push(e);put(e.x,e.z,e)}}
  // vegetation: dense near the road, thinning outward
  W.roads.forEach((R,ri)=>{const per=R.main?7:4;for(let i=1;i<R.n-1;i++)for(let q=0;q<per;q++){const sd=r()<.5?-1:1,f=r(),l=sd*(R.hw+6+f*f*(R.main?190:70)),c=Math.cos(R.h[i]),s=Math.sin(R.h[i]),x=R.x[i]+c*l+(r()-.5)*4,z=R.z[i]-s*l+(r()-.5)*4,g=W.regionAt(x,z),roll=r(),sz=r(),an=r()*6.283;
    const clump=noise(x/46,z/46,W.seed+3);let t=null,den=1;
    if(g==='forest'){den=.62+clump*.5;t=roll<.78?'pine':roll<.94?'oak':'rock'}
    else if(g==='alpine'){den=.3+clump*.5;t=roll<.72?'pine':'rock'}
    else if(g==='coast'){den=.15+clump*.4;t=roll<.5?'palm':roll<.85?'bush':'rock'}
    else if(g==='desert'){den=.2+clump*.25;t=roll<.28?'cactus':roll<.7?'bush':'rock'}
    else{den=.1+clump*.15;t=roll<.8?'oak':'bush'}
    if(r()>den)continue;W.near(x,z,o,1);if(o.d<o.hw+(t==='bush'?3.5:5.5))continue;let hit=false;const k=Math.floor(x/16)+','+Math.floor(z/16);for(const e of grid.get(k)||[])if(e.w?Math.hypot(e.x-x,e.z-z)<e.R+2:Math.hypot(e.x-x,e.z-z)<2.6){hit=true;break}if(hit)continue;
    const y=W.terrain(x,z);if(y<1.5)continue;if(t==='pine'&&y>205)continue;
    if(o.kind===1&&o.d<22)continue;const sc=t==='rock'?.5+sz*sz*2.2:t==='bush'?.6+sz*.8:.75+sz*.6,e={t,x,z,y:y-.15,s:sc,a:an,c:t==='bush'?0:t==='rock'?sc*.9:.38};P.push(e);if(e.c)put(x,z,e)}});
  // Further from the asphalt, clustered groves make the whole landscape readable from the aerial camera.
  const max=W.island.max;
  for(let gx=-max;gx<max;gx+=15)for(let gz=-max;gz<max;gz+=15){
    const x=gx+r()*15,z=gz+r()*15,shore=W.shore(x,z);if(shore<8)continue;
    const g=W.regionAt(x,z),cl=fbm(x/105,z/105,W.seed+83,3),dens=g==='forest'?.34:g==='alpine'?.20:g==='coast'?.17:g==='city'?.05:.06;
    if(r()>dens*smooth(-.27,.26,cl))continue;W.near(x,z,o,3);if(o.d<70)continue;
    const y=W.terrain(x,z);if(y<4||y>210)continue;const t=g==='coast'?'palm':g==='desert'?'cactus':g==='city'?'oak':r()<.8?'pine':'oak';
    const k=Math.floor(x/16)+','+Math.floor(z/16);if((grid.get(k)||[]).length)continue;
    const e={t,x,z,y:y-.15,s: .9+r()*.65,a:r()*6.283,c:.38};P.push(e);put(x,z,e);
  }
}

// Traffic is a pure function of race time, so a course is identical for every driver and replay.
function makeTraffic(W,r){const out=[],L=W.main.len;for(let s=220;s<L;s+=290+r()*350)out.push({s0:s,v:19+r()*7,lat:-2.65-r()*.35,type:r()*3|0,c:r()*8|0});
  for(let s=280;s<L+3600;s+=300+r()*380)out.push({s0:s,v:-(19+r()*7),lat:2.65+r()*.35,type:r()*3|0,c:r()*8|0});return out}
export function trafficS(W,c,t,loop){let s=c.s0+c.v*t;if(loop){const L=W.main.len;s=((s%L)+L)%L}return s}

// ---------------------------------------------------------------- vehicle
export const CARS={
 apex:{name:'Rush Concept',desc:'Mid-engine, AWD. Planted and quick.',mass:1420,P:455e3,F:15500,mu:1.38,rear:1.07,drive:.36,hcg:.46,a:1.36,b:1.44,tr:.95,len:4.35,wid:2.1,ht:1.15,wheelR:.37},
 gt:{name:'Velocity GT',desc:'Rear-drive. Faster on top, loves to slide.',mass:1380,P:500e3,F:14200,mu:1.33,rear:1.0,drive:0,hcg:.5,a:1.42,b:1.48,tr:.88,len:4.7,wid:2.05,ht:1.25,wheelR:.39}};
const GEARS=[16,26,37,49,62,76,96];
export function newCar(W,id,s=30,lat=-2.1){const q=W.at(s,lat),c=CARS[id];return{id,x:q.x,y:q.y,z:q.z,yaw:q.h,vx:0,vy:0,vz:0,yr:0,pitch:q.grade,roll:q.bank,pr:0,rr:0,steer:0,u:0,w:0,spin:0,rpm:.2,gear:0,hw:[0,0,0,0].map(()=>q.y),comp:[.08,.08,.08,.08],air:0,surf:'road',slip:0,slipF:0,lock:0,s,lat,prog:s,off:0,hit:0,hitX:0,hitZ:0,scrape:0,drift:0,ax:0,ay:0,brake:0,thr:0,hb:0,near:{},inTunnel:0,wall:0}}
const SURF={road:[1,0],grass:[.62,520],sand:[.55,900],gravel:[.66,600],city:[.85,220]};
const G=9.81;
export function ground(W,x,z,o){W.near(x,z,o,1);if(o.r<0||o.d>o.hw+30)return W.terrain(x,z);if(o.d<=o.hw+.3||o.kind===1&&o.d<o.hw+3||o.kind===2&&o.d<o.hw+3)return o.y;const t=W.terrain(x,z);return o.d>o.hw+4?t:lerp(o.y,t,smooth(o.hw+.3,o.hw+4,o.d))}
const g0=[{},{},{},{}];
export function step(W,c,inp,dt,cond,traffic){
  const C=CARS[c.id],m=C.mass,sf=Math.sin(c.yaw),cf=Math.cos(c.yaw);c.hit=0;c.scrape=0;
  let u=c.vx*sf+c.vz*cf,w=c.vx*cf-c.vz*sf;const spd=Math.hypot(u,w);
  // steering: authority falls with speed; mild automatic counter-steer in slides
  const mu0=C.mu*(1-.27*cond.wet),L=C.a+C.b,beta=u>6?Math.atan2(w,u):0;
  const maxA=Math.min(.58,Math.atan(L*mu0*G/Math.max(40,u*u))+.085);
  let target=inp.steer*maxA;if(u>8)target+=clamp(beta*.62,-.3,.3)*smooth(.05,.16,Math.abs(beta));
  c.steer+=clamp(target-c.steer,-dt*(3.4-1.6*smooth(20,70,spd)),dt*(3.4-1.6*smooth(20,70,spd)));
  // suspension / heave, pitch, roll
  const k=m*G/4/.085,d=m*3.1,ax=[C.a,C.a,-C.b,-C.b],bx=[C.tr,-C.tr,C.tr,-C.tr];let Fz=[0,0,0,0],sum=0,tp=0,tr=0,muA=[0,0],drag=0,con=0;
  for(let i=0;i<4;i++){const x=c.x+sf*ax[i]+cf*bx[i],z=c.z+cf*ax[i]-sf*bx[i],o=g0[i],h=ground(W,x,z,o);const yc=c.y+ax[i]*c.pitch+bx[i]*c.roll,hd=clamp((h-c.hw[i])/dt,-14,14);c.hw[i]=h;
    let comp=h-yc+.085;const vd=hd-(c.vy+ax[i]*c.pr+bx[i]*c.rr);let f=0;if(comp>0){f=k*comp+d*vd;if(comp>.2)f+=k*5*(comp-.2);if(comp>.3){const p=comp-.3;c.y+=p*.35;c.vy=Math.max(c.vy,hd*.3)}f=clamp(f,0,m*G*2.6)}
    c.comp[i]=clamp(comp,-.12,.2);Fz[i]=f;sum+=f;tp+=f*ax[i];tr+=f*bx[i];if(f>0)con++;
    const on=o.r>=0&&o.d<=o.hw+.9||(o.r>=0&&o.kind&&o.d<o.hw+3);let sr='road';if(!on){const g=W.regionAt(x,z);sr=g==='desert'||g==='coast'?'sand':g==='alpine'?'gravel':g==='city'?'city':'grass'}
    const S=SURF[sr];muA[i>>1]+=S[0]*(on?1-.27*cond.wet:1-.2*cond.wet)/2;drag+=S[1]/4;if(i===2)c.surf=sr}
  c.air=con===0?c.air+dt:con<2?c.air:0;
  const FzF=Fz[0]+Fz[1],FzR=Fz[2]+Fz[3],grounded=con>=2;
  // engine and gearbox
  let gi=0;while(gi<6&&u>GEARS[gi]*(c.gear>gi?.9:1))gi++;if(gi!==c.gear){if(gi>c.gear)c.shift=.13;c.gear=gi}c.shift=Math.max(0,(c.shift||0)-dt);
  const lo=gi?GEARS[gi-1]*.62:0,rp=clamp((Math.abs(u)-lo)/(GEARS[gi]-lo),0,1);c.rpm+=((.16+.84*Math.max(rp,grounded?0:inp.thr*.9,inp.thr*.35*(1-smooth(0,8,spd))))-c.rpm)*Math.min(1,dt*14);
  let thr=inp.thr,br=inp.brake,rev=0;if(br>.1&&u<1.2&&thr<.1){rev=br;br=0}if(u<-.5&&thr>.1){br=1;}
  let Fd=thr*Math.min(C.F,C.P/Math.max(8,u))*(c.shift>0?.35:1);if(rev)Fd=u>-9?-rev*6500:0;
  let Ff=Fd*C.drive,Fr=Fd*(1-C.drive);const bs=clamp(u/.8,-1,1),Bt=br*m*G*1.22*bs;Ff-=Bt*.62;Fr-=Bt*.38;
  const capF=C.mu*muA[0]*FzF,capR=C.mu*C.rear*muA[1]*FzR;let gR=1;if(inp.hb){Fr-=capR*.55*bs;gR=.56}
  c.lock=Math.abs(Fr)>capR*.98&&spd>3?1:0;c.spin2=thr>.5&&Fr>capR*.96;
  Ff=clamp(Ff,-capF*.97,capF*.97);Fr=clamp(Fr,-capR*.97,capR*.97);
  const den=Math.max(Math.abs(u),3),aF=Math.atan2(w+C.a*c.yr,den)-c.steer*Math.sign(u||1),aR=Math.atan2(w-C.b*c.yr,den);
  const sat=x=>Math.sin(1.45*Math.atan(x*12.5)),lowv=clamp(spd/1.5,0,1);
  let Yf=-capF*Math.sqrt(1-(Ff/(capF+1))**2*.92)*sat(aF)*lowv,Yr=-capR*gR*Math.sqrt(1-(Fr/(capR+1))**2*.86)*sat(aR)*lowv;
  c.slip=Math.abs(aR)*smooth(3,9,spd)*(grounded?1:0);c.slipF=Math.abs(aF)*smooth(3,9,spd)*(grounded?1:0);
  const cs=Math.cos(c.steer),ss=Math.sin(c.steer),sgF=((c.hw[0]+c.hw[1])-(c.hw[2]+c.hw[3]))/2/L,sgL=((c.hw[0]+c.hw[2])-(c.hw[1]+c.hw[3]))/2/(2*C.tr);
  let Fx=Ff*cs-Yf*ss+Fr,Fy=Yf*cs+Ff*ss+Yr;const ix=Fx,iy=Fy;
  Fx-=.6*u*Math.abs(u)+(180+drag*(spd>1?1:spd))*clamp(u,-1,1)*(grounded?1:0);Fy-=w*40;
  const down=clamp(sum,0,m*G*1.6);Fx-=down*clamp(sgF,-.6,.6);Fy-=down*clamp(sgL,-.6,.6);
  const yt=C.a*(Yf*cs+Ff*ss)-C.b*Yr,want=clamp(u*Math.tan(c.steer)/L,-mu0*G/Math.max(6,Math.abs(u)),mu0*G/Math.max(6,Math.abs(u)));
  const assist=grounded?(inp.hb?700:3300)*(want-c.yr):-500*c.yr;
  c.yr+=(yt+assist)/2150*dt;if(spd<1&&grounded)c.yr*=1-Math.min(1,6*dt);
  c.vx+=(sf*Fx+cf*Fy)/m*dt;c.vz+=(cf*Fx-sf*Fy)/m*dt;c.ax=ix/m;c.ay=iy/m;
  c.vy+=(sum/m-G)*dt;c.pr+=(tp+ix*C.hcg*1.15)/1900*dt;c.rr+=(tr+iy*C.hcg*1.25)/640*dt;if(con===0){c.pr*=1-1.2*dt;c.rr*=1-2*dt}
  c.x+=c.vx*dt;c.y+=c.vy*dt;c.z+=c.vz*dt;c.yaw=wrap(c.yaw+c.yr*dt);c.pitch=clamp(c.pitch+c.pr*dt,-.7,.7);c.roll=clamp(c.roll+c.rr*dt,-.6,.6);
  if(Math.abs(u)<.25&&thr<.05&&!rev&&(br>.1||inp.hb||spd<.12)&&grounded){c.vx*=.9;c.vz*=.9}
  // contacts
  const hitN=(nx,nz,px,pz,pen,vox,voz,rest,fr)=>{c.x+=nx*pen;c.z+=nz*pen;const rx=px-c.x,rz=pz-c.z,vx=c.vx+c.yr*rz-vox,vz=c.vz-c.yr*rx-voz,vn=vx*nx+vz*nz;if(vn<0){const rn=rz*nx-rx*nz,j=-(1+rest)*vn/(1/m+rn*rn/2150*.5);c.vx+=j*nx/m;c.vz+=j*nz/m;c.yr+=clamp(j*rn/2150*.45,-2.2,2.2);const tx=-nz,tz=nx,vt=vx*tx+vz*tz,jt=clamp(vt*fr,-.5*-vn,.5*-vn);c.vx-=tx*jt;c.vz-=tz*jt;c.hit=Math.max(c.hit,-vn);c.hitX=px;c.hitZ=pz}};
  const o=c.near;W.near(c.x,c.z,o,1);
  if(o.r===0){const R=W.main;for(const e of[1,-1]){const fx=Math.sin(c.yaw)*C.len/2*e*.9,fz=Math.cos(c.yaw)*C.len/2*e*.9,q=g0[0];W.near(c.x+fx,c.z+fz,q,1,0);if(q.r!==0)continue;const sd=q.lat>0?1:-1,rl=R.rail[q.i]&(sd>0?1:2),lim=BAR-C.wid*.44;
      if(rl&&Math.abs(q.lat)>lim&&Math.abs(q.lat)<lim+2.6&&c.y<q.y+2.2){const h=R.h[q.i],nx=-Math.cos(h)*sd,nz=Math.sin(h)*sd;hitN(nx,nz,c.x+fx,c.z+fz,Math.abs(q.lat)-lim,0,0,.18,.02);c.scrape=Math.max(c.scrape,spd>4?1:0)}}}
  const cells=[-C.len*.33,0,C.len*.33];for(const e of cells){const px=c.x+Math.sin(c.yaw)*e,pz=c.z+Math.cos(c.yaw)*e,g=W.solid?.get(Math.floor(px/16)+','+Math.floor(pz/16));if(g)for(const b of g){
      if(b.w){const ca=Math.cos(b.a),sa=Math.sin(b.a),dx=px-b.x,dz=pz-b.z,lx=dx*ca-dz*sa,lz=dx*sa+dz*ca,qx=clamp(lx,-b.w/2,b.w/2),qz=clamp(lz,-b.d/2,b.d/2);let ex=lx-qx,ez=lz-qz,D=Math.hypot(ex,ez);if(D<1.02){if(D<.001){const a=b.w/2-Math.abs(lx),e2=b.d/2-Math.abs(lz);if(a<e2){ex=Math.sign(lx);ez=0}else{ex=0;ez=Math.sign(lz)}D=-Math.min(a,e2)}else{ex/=D;ez/=D}const nx=ex*ca+ez*sa,nz=-ex*sa+ez*ca;hitN(nx,nz,px-nx,pz-nz,1.02-D,0,0,.25,.1)}}
      else{const dx=px-b.x,dz=pz-b.z,D=Math.hypot(dx,dz),R=1+b.c;if(D<R&&D>.01&&c.y<b.y+4)hitN(dx/D,dz/D,b.x,b.z,R-D,0,0,.2,.1)}}
    if(traffic)for(const t of traffic){const ex=t.x-c.x,ez=t.z-c.z;if(ex*ex+ez*ez>60)continue;for(const e2 of[-1.5,0,1.5]){const qx=t.x+Math.sin(t.h)*e2,qz=t.z+Math.cos(t.h)*e2,dx=px-qx,dz=pz-qz,D=Math.hypot(dx,dz);if(D<2&&D>.01&&Math.abs(t.y-c.y)<1.8){hitN(dx/D,dz/D,px-dx/2,pz-dz/2,2-D,Math.sin(t.h)*t.v,Math.cos(t.h)*t.v,.3,.1);t.struck=1}}}}
  // progress along the stage cannot skip ahead
  c.u=c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw);c.w=c.vx*Math.cos(c.yaw)-c.vz*Math.sin(c.yaw);c.spin+=(c.lock&&br>.5?c.u*.3:c.spin2?c.u*1.25+4:c.u)/C.wheelR*dt;
  W.near(c.x,c.z,o,1,0);if(o.r===0){c.s=o.s;c.lat=o.lat;c.inTunnel=o.kind===1?1:0;if(o.s>c.prog&&o.s<c.prog+30&&o.d<HW+16)c.prog=o.s;c.off=o.d>HW+26||Math.abs(o.s-c.prog)>90?c.off+dt:0}else{c.off+=dt;c.inTunnel=0}
  c.drift=c.slip>.16&&Math.abs(c.u)>9?c.drift+dt:0;c.brake=br>0||inp.hb?1:0;c.thr=thr;c.hb=inp.hb?1:0;c.rev=rev>0;
  if(!Number.isFinite(c.x+c.y+c.z+c.yaw)||c.y<-30)place(W,c,c.prog);
  return c}
export function place(W,c,s,lat=-2.1){Object.assign(c,{...newCar(W,c.id,clamp(s,W.start,W.main.len-20),lat),prog:c.prog,spin:c.spin})}

// Stage AI, used for the pace ghost and automated tests.
export function bot(W,c,traffic,skill=.9){if(W.spec.weather==='rain')skill*=.86;const v=Math.max(5,Math.hypot(c.vx,c.vz)),la=clamp(7+v*.55,8,46);let lane=-clamp(W.at(c.s+la*1.1).k*260,-3.4,3.4)*-1;
  let best=1e9,pick=lane;for(let L=-4.2;L<=4.25;L+=1.05){let cost=Math.abs(L-lane)*.25+Math.abs(L-(c.aim??c.lat))*.5;for(const t of traffic||[]){const ds=t.s-c.s,cl=v-t.sv,ttc=ds/Math.max(1,cl);if(ds<-6||ds>260)continue;const g=Math.abs(t.lat-L);if(g<3.1&&(ttc<3.2||ds<12))cost+=(3.1-g)*(ttc<1?14:9)*(t.sv<0?1.4:1);if(ds<8&&Math.abs(t.lat-c.lat)<9&&(t.lat-c.lat)*(t.lat-L)<0)cost+=20}if(cost<best){best=cost;pick=L}}
  c.aim=pick;lane=pick;const q=W.at(c.s+la,lane),e=wrap(Math.atan2(q.x-c.x,q.z-c.z)-c.yaw);let vt=1e9;for(const t of traffic||[]){const ds=t.s-c.s-5;if(ds>0&&ds<70&&Math.abs(t.lat-c.lat)<2.3)vt=Math.min(vt,Math.sqrt(Math.max(0,Math.max(t.sv,4)**2+16*Math.max(0,ds-3))))}const i=W.at(c.s).i;for(let j=0;j<32;j++){const n=Math.min(W.main.n-1,i+j);vt=Math.min(vt,Math.sqrt((W.vref[n]*skill)**2+2*8*j*STEP))}
  return{steer:clamp(e*3.2,-1,1),thr:v<vt-1?1:v<vt?.45:0,brake:v>vt+1.5?clamp((v-vt)/5,0,1):0,hb:0}}
export function liveTraffic(W,t,out,near=null,loop=false,range=420){out.length=0;for(const c of W.traffic){const s=trafficS(W,c,t,loop);if(s<4||s>W.main.len-6)continue;if(near!=null&&Math.abs(s-near)>range)continue;const q=W.at(s,c.lat,{});out.push({ref:c,s,lat:c.lat,x:q.x,y:q.y,z:q.z,h:c.v<0?q.h+Math.PI:q.h,v:Math.abs(c.v),sv:c.v,bank:c.v<0?-q.bank:q.bank,grade:c.v<0?-q.grade:q.grade,k:q.k,type:c.type,c:c.c})}return out}

// ---------------------------------------------------------------- run codec: 10 Hz, 12 bytes per sample, drift-free deltas
export const HZ=10;
export class Recorder{constructor(c){this.b=[];this.o=[c.x,c.y,c.z].map(v=>Math.round(v*50));this.p=this.o.slice()}
  add(c){const q=[c.x,c.y,c.z].map(v=>Math.round(v*50));for(let i=0;i<3;i++){const d=clamp(q[i]-this.p[i],-32767,32767);this.p[i]+=d;this.b.push(d&255,d>>8&255)}const y=Math.round(c.yaw*10000);this.b.push(y&255,y>>8&255,Math.round(clamp(c.pitch*200,-127,127))&255,Math.round(clamp(c.roll*200,-127,127))&255,Math.round(clamp(c.steer*200,-127,127))&255,(c.brake?1:0)|(c.slip>.14?2:0)|(c.air>.12?4:0)|(c.thr>.1?8:0)|(c.hb?16:0)|(c.hitLog?32:0));c.hitLog=0}
  get n(){return this.b.length/12}
  out(){let s='';const a=new Uint8Array(12+this.b.length);new DataView(a.buffer).setInt32(0,this.o[0],true);new DataView(a.buffer).setInt32(4,this.o[1],true);new DataView(a.buffer).setInt32(8,this.o[2],true);a.set(this.b,12);for(let i=0;i<a.length;i+=4096)s+=String.fromCharCode(...a.subarray(i,i+4096));return btoa(s)}}
export function decode(b64){const s=atob(b64),a=Uint8Array.from(s,c=>c.charCodeAt(0)),v=new DataView(a.buffer),n=(a.length-12)/12|0;if(n<2)throw Error('bad run');const R={n,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),yaw:new Float32Array(n),pitch:new Float32Array(n),roll:new Float32Array(n),steer:new Float32Array(n),f:new Uint8Array(n),v:new Float32Array(n),dist:new Float32Array(n)};const p=[v.getInt32(0,true),v.getInt32(4,true),v.getInt32(8,true)];
  for(let i=0;i<n;i++){const o=12+i*12;for(let j=0;j<3;j++)p[j]+=v.getInt16(o+j*2,true);R.x[i]=p[0]/50;R.y[i]=p[1]/50;R.z[i]=p[2]/50;R.yaw[i]=v.getInt16(o+6,true)/10000;R.pitch[i]=v.getInt8(o+8)/200;R.roll[i]=v.getInt8(o+9)/200;R.steer[i]=v.getInt8(o+10)/200;R.f[i]=a[o+11];if(i){R.v[i]=Math.hypot(R.x[i]-R.x[i-1],R.z[i]-R.z[i-1])*HZ;R.dist[i]=R.dist[i-1]+R.v[i]/HZ}}R.v[0]=R.v[1]*.5;R.dur=(n-1)/HZ;return R}
const cr=(a,i,n,t)=>{const p0=a[Math.max(0,i-1)],p1=a[i],p2=a[i+1],p3=a[Math.min(n-1,i+2)];if(Math.abs(p2-p1)>15)return t<.5?p1:p2;return p1+.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)))};
export function sampleRun(R,t,o={}){const q=clamp(t*HZ,0,R.n-1.0001),i=q|0,f=q-i;o.x=cr(R.x,i,R.n,f);o.y=cr(R.y,i,R.n,f);o.z=cr(R.z,i,R.n,f);o.yaw=R.yaw[i]+wrap(R.yaw[i+1]-R.yaw[i])*f;o.pitch=lerp(R.pitch[i],R.pitch[i+1],f);o.roll=lerp(R.roll[i],R.roll[i+1],f);o.steer=lerp(R.steer[i],R.steer[i+1],f);const g=R.f[i];o.brake=g&1;o.slide=g&2;o.airb=g&4;o.thr=g&8;o.v=lerp(R.v[i],R.v[i+1],f);o.dist=lerp(R.dist[i],R.dist[i+1],f);o.i=i;return o}
export const fmt=ms=>{if(!Number.isFinite(ms))return'--:--.---';ms=Math.max(0,Math.round(ms));return`${ms/60000|0}:${String((ms%60000)/1000|0).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`};
export function botRun(W,id='apex',skill=.86,max=400){const c=newCar(W,id,W.start),rec=new Recorder(c),T=[];let t=0,n=0,hits=0,stuck=0,res=0,best=0;rec.add(c);const dt=1/120;while(c.prog<W.finish&&t<max){if(n%6===0)liveTraffic(W,t,T,c.s);const inp=bot(W,c,T,skill);step(W,c,inp,dt,conditions(W.spec,t),T);if(c.hit>2)hits++;best=Math.max(best,c.u);if(Math.abs(c.u)<2&&t>4)stuck+=dt;else stuck=0;if(stuck>2||c.off>2){place(W,c,c.prog);stuck=0;res++}t+=dt;n++;if(n%12===0)rec.add(c)}rec.add(c);return{ms:Math.round(t*1000),data:rec.out(),hits,res,done:c.prog>=W.finish,prog:c.prog,top:best,n:rec.n}}
