import * as T from 'three';
import * as C from './core.js';
import {buildWorld,Sky,Particles,Rain,Skids,sharedAssets,U} from './world.js';
import {loadCars,makeCar,makeGhost,Traffic} from './car.js';
import {Post} from './post.js';
import {Sound} from './audio.js';
import * as N from './net.js';
const {clamp,lerp,smooth,wrap,fmt}=C,$=id=>document.getElementById(id),D=N.store,Q=new URLSearchParams(location.search);
const coarse=matchMedia('(pointer:coarse)').matches,DT=1/120;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const PAINTS=['c8321f','f2a81d','1f5fc4','0f8a6a','e9e6dc','15171b','7a2ea8','8fa3ad'];

// ---------------------------------------------------------------- renderer
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:false,powerPreference:'high-performance',stencil:false});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.info.autoReset=true;renderer.setClearColor(0,1);
const scene=new T.Scene;scene.fog=new T.FogExp2(0x888888,.0006);const cam=new T.PerspectiveCamera(62,1,.12,4200);cam.rotation.order='YXZ';
let qual,scale=1;const pickQ=()=>{let q=D.q,safe=false;try{safe=!!sessionStorage.getItem('apex-safe-graphics')}catch{}if(safe)q='low';else if(q==='auto')q=coarse?'low':'mid';return{high:{name:'high',msaa:4,ao:true,shadow:2048,pr:1.6},mid:{name:'mid',mid:true,msaa:2,ao:false,shadow:1536,pr:1.25},low:{name:'low',low:true,msaa:0,ao:false,shadow:1024,pr:1}}[q]};
qual=pickQ();sharedAssets(qual.low);
const post=new Post(renderer),sky=new Sky(renderer),parts=new Particles(qual.low?260:560),rain=new Rain(qual.low?1200:2800),skids=new Skids,snd=new Sound;snd.on=D.sound;snd.vol=D.vol;
scene.add(sky.mesh,sky.sun,sky.sun.target,sky.hemi,parts.mesh,rain.mesh,skids.mesh);
const spot=new T.SpotLight(0xe6efff,0,170,.5,.7,.95);scene.add(spot,spot.target);const cabin=new T.PointLight(0xffb070,0,2.2,1.5);scene.add(cabin);
const S=sky.sun.shadow;S.camera.left=S.camera.bottom=-58;S.camera.right=S.camera.top=58;S.camera.near=1;S.camera.far=420;S.bias=-.0006;S.normalBias=.14;sky.sun.castShadow=true;S.mapSize.set(qual.shadow,qual.shadow);
function resize(){const w=innerWidth,h=innerHeight,pr=Math.min(devicePixelRatio||1,qual.pr)*scale;renderer.setPixelRatio(pr);renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();post.size(Math.round(w*pr),Math.round(h*pr),qual);const ph=h*pr;parts.mesh.material.uniforms.h.value=ph;if(traffic)traffic.glow.mesh.material.uniforms.h.value=traffic.streak.mesh.material.uniforms.h.value=ph}
addEventListener('resize',()=>resize());

// ---------------------------------------------------------------- state
let W=null,world=null,traffic=null,mode='menu',course=null,day=C.dayKey(),car=null,vis=null,ghost=null,ghostRun=null,rival=null,T_live=[],simT=0,roamT=0,acc=0,recd=null,countdown=0,paused=false,cond=C.conditions(C.spec(day),0),rt=0,finishInfo=null,rep=null,cut=true,pace={},stepN=0,sub=0;
const prev={},cur={};const P=(o,c)=>{o.x=c.x;o.y=c.y;o.z=c.z;o.yaw=c.yaw;o.pitch=c.pitch;o.roll=c.roll;o.steer=c.steer;o.spin=c.spin};
const stats={near:0,over:0,drift:0,air:0,top:0,hits:0};
const toast=(t,cls='')=>{const e=$('toast');e.textContent=t;e.className='on '+cls;clearTimeout(toast.t);toast.t=setTimeout(()=>e.className='',1300)};
let paceW=null;function askPace(key){if(pace[key])return;pace[key]={};try{paceW??=new Worker(new URL('./pace.js',import.meta.url),{type:'module'});paceW.onmessage=e=>{if(!e.data)return;pace[e.data.key]=e.data;if(course?.key===e.data.key&&!$('menu').hidden)renderRuns()};paceW.postMessage(key)}catch{}}

async function loadCourse(key,force){if(W?.key===key&&!force)return;busy('Building '+C.spec(key).name);await new Promise(r=>setTimeout(r,40));
  world?.dispose();W=C.generate(key);world=buildWorld(W,renderer,qual);scene.add(world.group);course=W.spec;cam.far=Math.max(4200,W.island.max*8);cam.updateProjectionMatrix();parts.clear();skids.clear();cond=C.conditions(course,0);sky.last=-99;drawMap();askPace(key);spawn();busy()}
function spawn(s){vis?.dispose();vis=makeCar(D.car,D.paint);scene.add(vis.root,vis.shadow);car=C.newCar(W,D.car,s??W.start);P(cur,car);P(prev,car);cut=true}
function setGhost(run,id,color){ghost?.dispose();ghost=null;ghostRun=null;if(!run)return;ghostRun=run;ghost=makeGhost(id,color);scene.add(ghost.root);
  // progress table for live gaps
  const o={};let m=W.start;run.prog=Float32Array.from({length:run.n},(_,i)=>{W.near(run.x[i],run.z[i],o,1,0);if(o.r===0&&o.s>m&&o.s<m+40)m=o.s;return m})}
const ghostTimeAt=s=>{const a=ghostRun.prog;let l=0,h=a.length-1;if(s>a[h])return null;while(l<h){const m=l+h>>1;a[m]<s?l=m+1:h=m}return l?(l-1+clamp((s-a[l-1])/Math.max(.01,a[l]-a[l-1]),0,1))/C.HZ:0};
const busy=t=>{$('busy').hidden=!t;if(t)$('busyText').textContent=t};

// ---------------------------------------------------------------- input
const keys={},tch={steer:0,thr:0,brake:0,hb:0},inp={steer:0,thr:0,brake:0,hb:0};let pad=null,padBtn=[],tilt=null,camMode=D.cam|0;const CAMS=['Chase','Close','Hood','Cockpit','Scenic'];camMode=clamp(camMode,0,CAMS.length-1);
const used=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']);
addEventListener('keydown',e=>{if(e.target.matches?.('input'))return;if(driving()||mode==='replay')if(used.has(e.code))e.preventDefault();if(e.repeat)return;keys[e.code]=1;
  if(e.code==='Escape'||e.code==='KeyP')mode==='replay'?exitReplay():togglePause();if(e.code==='KeyC')nextCam();if(e.code==='KeyR')resetCar();if(e.code==='Backspace'&&mode==='race')startRace();if(mode==='replay'&&e.code==='Space')rep.play=!rep.play});
addEventListener('keyup',e=>{keys[e.code]=0});addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&driving()&&!paused)togglePause(true)});
const driving=()=>mode==='race'||mode==='roam';
function readInput(dt){let st=0,th=0,br=0,hb=0;if(keys.ArrowLeft||keys.KeyA)st+=1;if(keys.ArrowRight||keys.KeyD)st-=1;if(keys.ArrowUp||keys.KeyW)th=1;if(keys.ArrowDown||keys.KeyS)br=1;if(keys.Space)hb=1;
  const g=[...(navigator.getGamepads?.()||[])].find(Boolean);pad=g;if(g){const dz=v=>Math.abs(v)<.09?0:Math.sign(v)*((Math.abs(v)-.09)/.91)**1.45,b=i=>g.buttons[i]?.value||0;st-=dz(g.axes[0]||0);if(b(14))st+=1;if(b(15))st-=1;th=Math.max(th,b(7));br=Math.max(br,b(6));if(b(0)>.5||b(5)>.5)hb=1;const press=i=>{const d=b(i)>.5,p=d&&!padBtn[i];padBtn[i]=d;return p};if(press(3))nextCam();if(press(1))resetCar();if(press(9))mode==='replay'?exitReplay():togglePause();if(press(8)&&mode==='race')startRace()}
  st+=tch.steer;th=Math.max(th,tch.thr);br=Math.max(br,tch.brake);hb=Math.max(hb,tch.hb);if(D.steer==='tilt'&&tilt!=null&&coarse)st-=clamp(tilt/24,-1,1);if(D.auto&&coarse&&br<.1&&driving())th=1;
  const rate=(keys.ArrowLeft||keys.ArrowRight||keys.KeyA||keys.KeyD)?5.5:16;st=clamp(st,-1,1);inp.steer+=clamp(st-inp.steer,-rate*dt,rate*dt);inp.thr=th;inp.brake=br;inp.hb=hb}
{const sp=$('steerPad'),kn=$('knob');let id=null,x0=0;const mv=e=>{if(e.pointerId!==id)return;const d=clamp((e.clientX-x0)/Math.min(95,innerWidth*.12),-1,1);tch.steer=-Math.sign(d)*Math.abs(d)**1.25;kn.style.transform=`translateX(${d*52}px)`};const up=e=>{if(e.pointerId!==id)return;id=null;tch.steer=0;kn.style.transform=''};
  sp.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;x0=e.clientX;sp.setPointerCapture(id);const r=sp.getBoundingClientRect();$('stick').style.left=clamp(e.clientX-r.left,80,r.width-80)+'px';$('stick').style.top=clamp(e.clientY-r.top,40,r.height-40)+'px';mv(e)});sp.addEventListener('pointermove',mv);sp.addEventListener('pointerup',up);sp.addEventListener('pointercancel',up);
  for(const[i,k]of[['bGas','thr'],['bBrake','brake'],['bDrift','hb']]){const b=$(i),s=new Set;b.addEventListener('pointerdown',e=>{e.preventDefault();s.add(e.pointerId);b.setPointerCapture(e.pointerId);tch[k]=1;b.classList.add('on')});const u=e=>{s.delete(e.pointerId);if(!s.size){tch[k]=0;b.classList.remove('on')}};b.addEventListener('pointerup',u);b.addEventListener('pointercancel',u)}
  addEventListener('deviceorientation',e=>{const a=screen.orientation?.angle??window.orientation??0;tilt=a===90?e.beta:a===270||a===-90?-e.beta:e.gamma})}
function nextCam(){if(mode==='replay'){rep.cam=(rep.cam+1)%RC.length;cut=true;syncRep();return}camMode=(camMode+1)%CAMS.length;D.cam=camMode;N.save();cut=true;toast(CAMS[camMode]+' camera')}
function resetCar(){if(!driving()||paused||countdown>0)return;if(mode==='race')C.place(W,car,car.prog);else{const o={};W.near(car.x,car.z,o,3);if(o.r<0)C.place(W,car,W.start);else{const R=W.roads[o.r];Object.assign(car,C.newCar(W,D.car,W.start));car.x=R.x[o.i];car.z=R.z[o.i];car.y=R.y[o.i];car.yaw=R.h[o.i];car.hw.fill(car.y)}}P(cur,car);P(prev,car);skids.last.fill(null);cut=true}

// ---------------------------------------------------------------- modes
function show(){for(const[i,v]of[['menu',mode==='menu'],['hud',driving()],['touch',driving()&&coarse&&!paused],['pause',paused],['finish',mode==='finish'],['replay',mode==='replay']])$(i).hidden=!v;document.body.dataset.mode=mode;$('steerPad').classList.toggle('tilt',D.steer==='tilt');$('bGas').hidden=D.auto}
async function startRace(){await loadCourse(course.key);mode='race';paused=false;finishInfo=null;spawn();parts.clear();skids.clear();simT=0;acc=0;stepN=0;countdown=3.6;snd.start();Object.assign(stats,{near:0,over:0,drift:0,air:0,top:0,hits:0});sec=0;
  recd=new C.Recorder(car);recd.add(car);T_live=C.liveTraffic(W,0,[],car.s,false,760);near.clear();let r=rival?.key===course.key?rival:null;if(!r){const b=N.best(course.key);if(b)r={...b,name:'Your best',key:course.key};else if(pace[course.key]?.data)r={...pace[course.key],car:'apex',name:'Pace car',key:course.key}}
  try{setGhost(r&&C.decode(r.data),r?.car||'apex',r?.name==='Your best'?'#6fd3ff':'#ffc46b')}catch{setGhost()}if(r&&ghostRun){ghostRun.name=r.name;ghostRun.ms=r.ms}$('vs').textContent=ghostRun?`vs ${ghostRun.name} ${fmt(ghostRun.ms)}`:'No ghost';$('gap').textContent='';$('courseName').textContent=course.name;show()}
async function startRoam(){await loadCourse(course.key);setGhost();mode='roam';paused=false;snd.start();const p=D.roam[course.key];spawn();if(p){Object.assign(car,{x:p.x,y:p.y+.3,z:p.z,yaw:p.yaw});car.hw.fill(p.y);roamT=p.t||0}else roamT=0;P(cur,car);P(prev,car);acc=0;countdown=0;simT=0;stepN=0;near.clear();parts.clear();skids.clear();$('courseName').textContent=course.name+' · Free drive';$('vs').textContent='Map saved. R returns you to the road';$('gap').textContent='';show()}
const saveRoam=()=>{if(mode==='roam'&&car){D.roam[course.key]={x:car.x,y:car.y,z:car.z,yaw:car.yaw,t:roamT};const k=Object.keys(D.roam);if(k.length>12)delete D.roam[k[0]];N.save()}};addEventListener('pagehide',saveRoam);
function toMenu(){saveRoam();mode='menu';paused=false;rep=null;setGhost();if(W)spawn();parts.clear();show();openTab(tab)}
function togglePause(v){if(!driving())return;paused=v??!paused;if(paused)saveRoam();$('pauseRestart').hidden=mode!=='race';show()}
async function finish(){const over=(car.prog-W.finish)/Math.max(8,car.u),ms=Math.max(1,Math.round((simT-clamp(over,0,DT))*1000));recd.add(car);mode='finish';const r={ms,data:recd.out(),car:D.car,paint:D.paint,at:Date.now()},old=N.best(course.key),key=course.key;N.keep(key,r);finishInfo={...r,name:D.name||'You',key};rt=0;cut=true;
  rep=null;setGhost();startAuto(finishInfo);const m=W.medals,s=ms/1000,md=s<=m.gold?'Gold':s<=m.silver?'Silver':s<=m.bronze?'Bronze':'';
  $('fTime').textContent=fmt(ms);$('fMedal').textContent=md?md+' medal':`Bronze is ${fmt(m.bronze*1000)}`;$('fMedal').dataset.m=md;$('fBest').textContent=old?(ms<old.ms?`New personal best, ${((old.ms-ms)/1000).toFixed(3)}s faster`:`${((ms-old.ms)/1000).toFixed(3)}s off your best`):'First finish on this course';
  $('fStats').textContent=`Top speed ${spd(stats.top)} · Overtakes ${stats.over} · Near misses ${stats.near} · Drift ${stats.drift.toFixed(1)}s · Air ${stats.air.toFixed(1)}s`;$('fRank').textContent='';$('fName').hidden=!!D.name;show();if(D.name)upload(key,r);else $('fRank').textContent='Pick a driver name to post this run.'}
async function upload(key,r){$('fRank').textContent='Posting your run…';try{const j=await N.submit(key,r);finishInfo.id=j.id;$('fRank').textContent=j.rank?`You are #${j.rank} on ${C.spec(key).name}`:'Run posted'}catch(e){if(e.offline||e.status===429||e.status>=500){D.queue.push({key,...r});D.queue=D.queue.slice(-8);N.save();$('fRank').textContent='Could not reach the leaderboard. Your run is saved here and will post later.'}else{$('fRank').textContent=e.message;if(e.status===409){D.name='';N.save();$('fName').hidden=false}}}}
const spd=v=>D.units==='mph'?Math.round(v*2.23694)+' mph':Math.round(v*3.6)+' km/h';

// ---------------------------------------------------------------- replays
const RC=['Director','Trackside','Chase','Helicopter','Wheel','Orbit','Hood','Cockpit','Island'];
function highlights(R){const ev=[];let sl=0,air=0;for(let i=5;i<R.n-5;i++){sl=R.f[i]&2&&R.v[i]>14?sl+1:0;air=R.f[i]&4?air+1:0;if(sl===9)ev.push([i/C.HZ-.5,'Drift',3]);if(air===3)ev.push([i/C.HZ-.25,'Jump',4]);if(R.f[i]&32)ev.push([i/C.HZ-.25,'Impact',2]);}
  const o={},p=new Map;for(let t=0;t<R.dur;t+=.25){const i=t*C.HZ|0;W.near(R.x[i],R.z[i],o,1,0);if(o.r!==0)continue;for(const c of W.traffic){const d=C.trafficS(W,c,t)-o.s,q=p.get(c);if(q!==undefined&&q*d<0&&Math.abs(d-q)<60&&Math.abs(c.lat-o.lat)<3.6&&R.v[i]>20)ev.push([t-.45,c.v<0?'Near miss':'Overtake',c.v<0?2.5:1.5]);p.set(c,d)}}
  ev.sort((a,b)=>b[2]-a[2]);const out=[];for(const e of ev){if(out.length>R.dur/11)break;if(out.every(x=>Math.abs(x[0]-e[0])>6))out.push(e)}return out.sort((a,b)=>a[0]-b[0])}
function startAuto(r){const R=C.decode(r.data);rep={R,r,t:0,play:true,rate:1,cam:0,ev:highlights(R),shot:null,slow:1,auto:true};vis?.dispose();vis=makeCar(r.car,r.paint);scene.add(vis.root,vis.shadow);car=null;parts.clear();skids.clear();near.clear()}
async function watch(r){try{busy('Loading run');if(!r.data){r={...r,...await N.run(r.id)}}await loadCourse(r.key);snd.start();setGhost();startAuto(r);rep.auto=false;mode='replay';busy();$('rName').textContent=r.name||'You';$('rInfo').textContent=`${course.name} · ${fmt(r.ms??r.time_ms)} · ${C.CARS[r.car].name}`;$('rShare').hidden=!r.id;cut=true;syncRep();show()}catch(e){busy();notice(e.message)}}
function exitReplay(){if(mode!=='replay')return;rep=null;if(Q.has('run')){history.replaceState(null,'',location.pathname);Q.delete('run')}toMenu()}
function syncRep(){$('rCam').textContent='Camera: '+RC[rep.cam];$('rRate').textContent=rep.rate+'×'}
const rs={},rcar={};
function replayTick(dt){const R=rep.R;let k=1;for(const e of rep.ev)if(rep.t>e[0]&&rep.t<e[0]+.85){k=.3;if(rep.said!==e&&mode==='replay'){rep.said=e;toast(e[1])}}rep.slow+=(k-rep.slow)*Math.min(1,dt*7);const rate=rep.play?rep.rate*(rep.rate>1?1:rep.slow):0;rep.dt=dt*rate;rep.t+=rep.dt;if(rep.t>=R.dur){if(rep.auto||rep.cam===0){rep.t=0;cut=true;rep.shot=null;skids.clear()}else{rep.t=R.dur;rep.play=false}}
  C.sampleRun(R,rep.t,rs);rs.spin=rs.dist/C.CARS[rep.r.car].wheelR;cond=C.conditions(course,rep.t);simT=rep.t;const pv=rep.pv??rs.v,a=rep.dt>0?(rs.v-pv)/rep.dt:0;rep.pv=rs.v;
  const lo=rs.v<16?0:rs.v<26?16:rs.v<37?26:rs.v<49?37:rs.v<62?49:rs.v<76?62:76,hi=[16,26,37,49,62,76,96].find(v=>v>lo);Object.assign(rcar,{id:rep.r.car,u:rs.v,thr:rs.thr?1:0,rpm:.2+.8*clamp((rs.v-lo*.62)/(hi-lo*.62),0,1),slip:rs.slide?.3:.02,slipF:0,surf:'road',air:rs.airb?.2:0,inTunnel:0,shift:0});
  for(let n=rep.dt>0?1:0;n>0;n--){const i=rs.i;if(rs.slide&&!rs.airb){const s=Math.sin(rs.yaw),c=Math.cos(rs.yaw),K=C.CARS[rep.r.car];for(const[w,sd]of[[2,1],[3,-1]]){const x=rs.x-s*K.b+c*K.tr*sd,z=rs.z-c*K.b-s*K.tr*sd;skids.add(w,x,C.ground(W,x,z,{}),z,c,-s,.5*(1-cond.wet*.8))}}else{skids.add(2,0,0,0,0,0,0);skids.add(3,0,0,0,0,0,0)}}
  const o=near0;W.near(rs.x,rs.z,o,1,0);rcar.inTunnel=o.r===0&&o.kind===1?1:0;rs.s=o.r===0?o.s:0;rs.lat=o.lat;rcar.surf=o.d>o.hw+1?'grass':'road'}
const near0={};

// ---------------------------------------------------------------- simulation tick
const near=new Map;let sec=0;
function simStep(){if(countdown>0){const o=countdown;countdown-=DT;for(const[k,f]of[[3,440],[2,440],[1,440],[0,880]])if(o>k&&countdown<=k){snd.beep(f,k?.16:.5);$('count').textContent=k||'GO';$('count').className='on'+(k?'':' go')}if(countdown<=0)setTimeout(()=>$('count').className='',500);if(countdown>0){const th=inp.thr;C.step(W,car,{steer:inp.steer,thr:0,brake:1,hb:1},DT,cond,null);car.rpm+=((.17+.7*th)-car.rpm)*.06;car.thr=th;return}}
  if(stepN%12===0)cond=mode==='roam'?roamCond():C.conditions(course,simT);if(stepN%3===0)T_live=C.liveTraffic(W,mode==='roam'?roamT:simT,T_live,car.s,mode==='roam',760);
  C.step(W,car,inp,DT,cond,T_live);simT+=DT;roamT+=DT;stepN++;if(car.hit>1.2){car.hitLog=1;stats.hits++;snd.hit(car.hit);shake=Math.min(1.4,shake+car.hit*.09);sparks(car.hitX,car.y+.5,car.hitZ,Math.min(26,car.hit*3));if(pad?.vibrationActuator)pad.vibrationActuator.playEffect?.('dual-rumble',{duration:180,strongMagnitude:clamp(car.hit/14,0,1),weakMagnitude:.5}).catch(()=>{});navigator.vibrate?.(Math.min(60,car.hit*6))}
  if(car.scrape&&stepN%4===0)sparks(car.x+Math.cos(car.yaw)*Math.sign(car.lat||1),car.y+.55,car.z-Math.sin(car.yaw)*Math.sign(car.lat||1),2);
  if(car.drift>.25)stats.drift+=DT;if(car.air>.1)stats.air+=DT;stats.top=Math.max(stats.top,car.u);if(wasAir>.28&&car.air===0){shake+=.35;snd.hit(5);toast(`Air ${wasAir.toFixed(1)}s`)}wasAir=car.air;
  if(stepN%4===0)for(const t of T_live){const d=t.s-car.s,q=near.get(t.ref);if(q!==undefined&&q*d<0&&Math.abs(d-q)<25&&Math.abs(car.u)>12){const l=Math.abs(t.lat-car.lat),rel=Math.abs(car.u-t.sv);if(t.sv>0&&d<0)stats.over++;if(l<4.6&&rel>10)snd.pass(clamp((t.lat-car.lat)*-.3,-1,1));if(l<2.95&&l>1.9&&rel>14&&!car.hit){stats.near++;toast('Near miss','hot')}}near.set(t.ref,d)}
  if(mode==='race'){if(stepN%12===0)recd.add(car);if(car.off>3)resetCar();const q=Math.floor((car.prog-W.start)/W.length*4);if(q>sec&&q<4){sec=q;const g=ghostRun&&ghostTimeAt(car.prog);if(g!=null&&ghostRun){const d=simT-g;toast(`Sector ${q}  ${d<0?'−':'+'}${Math.abs(d).toFixed(2)}`,d<0?'good':'bad')}else toast(`Sector ${q}  ${fmt(simT*1000)}`)}if(car.prog>=W.finish)finish();else if(simT>1100)toMenu()}
  else if(Math.hypot(car.x,car.z)>W.island.max+120||car.y<-6)resetCar()}
let wasAir=0,shake=0;const warm=new T.Color(1,.72,.45);
function roamCond(){const t=roamT,n=C.noise(t/150,7.7,W.seed),m=C.noise(t/210,2.1,W.seed+3),base={clear:-.25,cloudy:0,rain:.35,fog:-.1}[course.weather],r=smooth(.12,.5,n+base);return{rain:r,wet:smooth(.05,.5,n+base+.08),cloud:clamp(.35+n*.5+r*.5,.08,1),fog:clamp(smooth(.25,.7,m+(course.weather==='fog'?.5:0))*.8+r*.25,0,.85),hour:(course.hour+t/40)%24}}
const sparks=(x,y,z,n)=>{for(let i=0;i<n;i++){const a=Math.random()*6.3,s=2+Math.random()*7;parts.emit(x,y,z,Math.cos(a)*s+car.vx*.5,1+Math.random()*4,Math.sin(a)*s+car.vz*.5,.06,0,.3+Math.random()*.4,9,4.5,1.2,1,12)}};
let pe=0;function effects(dt,c,p,v){ // c: live or replay car facts
  const K=C.CARS[c.id],s=Math.sin(p.yaw),k=Math.cos(p.yaw),sp=Math.abs(c.u);pe+=dt*60;const R=Math.random;while(pe>=1){pe--;for(const sd of[1,-1]){const x=p.x-s*K.b+k*K.tr*sd,z=p.z-k*K.b-s*K.tr*sd,y=p.y+.15;if(c.air>.1)continue;
      if(c.surf==='road'){const q=clamp((c.slip-.13)*5,0,1)*(1-cond.wet*.75);if(q>.05&&R()<.3+q*.6)parts.emit(x,y,z,v.x*.16+(R()-.5)*1.6,.5+R()*1,v.z*.16+(R()-.5)*1.6,.7,2.3,.9+R()*.8,.8,.8,.82,.24*q+.05,-.35);
        if(cond.wet>.25&&sp>9&&!c.inTunnel&&R()<sp/55)parts.emit(x-s*.5,y,z-k*.5,v.x*.55+(R()-.5)*2,1+R()*1.8,v.z*.55+(R()-.5)*2,.5,3.1,.45+R()*.45,.72,.77,.82,.13*cond.wet,2.5)}
      else if(sp>4&&R()<sp/26){const g=W.regionAt(x,z),t=g==='desert'?[.72,.45,.28]:g==='coast'?[.7,.62,.46]:g==='alpine'?[.52,.5,.47]:[.4,.35,.24];parts.emit(x,y,z,v.x*.25+(R()-.5)*3,1+R()*2,v.z*.25+(R()-.5)*3,.6,2.9,.8+R()*.8,...t,.3*(1-cond.wet*.6),.8);if(R()<.25)parts.emit(x,y,z,v.x*.5+(R()-.5)*4,2+R()*3,v.z*.5+(R()-.5)*4,.09,0,.6,t[0]*.5,t[1]*.5,t[2]*.5,1,11)}}
    if(c.shift>.08&&R()<.2)parts.emit(p.x-s*2.3,p.y+.35,p.z-k*2.3,v.x*.8-s*3,.1,v.z*.8-k*3,.22,1.5,.13,7,3,.8,.8)}}

// ---------------------------------------------------------------- cameras
const cp=new T.Vector3,cl=new T.Vector3,v3=new T.Vector3,look=new T.Vector3,velW=new T.Vector3;let cy=0,cfov=62,cv={x:0,z:0},occ=0;
const placeCam=(x,y,z,lx,ly,lz,roll=0)=>{cam.position.set(x,y,z);cam.up.set(0,1,0);cam.lookAt(lx,ly,lz);if(roll)cam.rotateZ(roll)};
function rig(id,kind,p,u,dt,o={}){const K=C.CARS[id],s=Math.sin(p.yaw),k=Math.cos(p.yaw);cam.near=.12;
  if(kind==='Hood'||kind==='Cockpit'){const ck=kind==='Cockpit',[lx,ly,lz]=ck?(id==='apex'?[0,.915,.3]:[-.42,1.03,-.42]):[0,id==='apex'?1.06:1.12,id==='apex'?1.32:1.05];v3.set(lx,ly,lz).applyEuler(vis.root.rotation).add(vis.root.position);cam.position.copy(v3);cam.rotation.set(p.pitch*.92+(ck?-.045:-.05),p.yaw+Math.PI+clamp((p.steer||0)*.32,-.2,.2),-p.roll*.85);cam.near=ck?.05:.12;cfov+=((ck?70:66)+u*.12-cfov)*Math.min(1,dt*3);vis.interior(ck);return}
  vis.interior(false);
  if(kind==='Scenic'&&!o.inTunnel){const d=30+u*.12,side=18,x=p.x-Math.sin(p.yaw)*d+Math.cos(p.yaw)*side,z=p.z-Math.cos(p.yaw)*d-Math.sin(p.yaw)*side,y=Math.max(p.y+33,C.ground(W,x,z,{})+14);
    if(cut)cp.set(x,y,z);else cp.lerp(v3.set(x,y,z),Math.min(1,dt*4));placeCam(cp.x,cp.y,cp.z,p.x+Math.sin(p.yaw)*13,p.y,p.z+Math.cos(p.yaw)*13);cfov+=(49-cfov)*Math.min(1,dt*3);return}
  const close=kind==='Close',dist=(close?4.7:6.1)+u*.014,h=close?1.45:2.05;
  const vy=u>5?Math.atan2(velW.x,velW.z):p.yaw,aim=p.yaw+wrap(vy-p.yaw)*.5*smooth(5,16,u);if(cut)cy=aim;cy+=wrap(aim-cy)*Math.min(1,dt*(5+u*.05));
  const tx=p.x-Math.sin(cy)*dist,tz=p.z-Math.cos(cy)*dist;let g=C.ground(W,tx,tz,near0),ty=Math.max(p.y+h+p.pitch*-dist*.55,g+.75);if(near0.r>=0&&near0.kind===1&&near0.d<W.main.hw+3)ty=Math.min(ty,near0.y+4.6);if(cut)cp.set(tx,ty,tz);cp.x=tx;cp.z=tz;cp.y+=(ty-cp.y)*Math.min(1,dt*9);
  const accl=clamp(o.ax||0,-14,10)*.025;cl.set(p.x+Math.sin(cy)*3.4,p.y+.95,p.z+Math.cos(cy)*3.4);placeCam(cp.x+Math.sin(cy)*-accl,cp.y,cp.z+Math.cos(cy)*-accl,cl.x,cl.y,cl.z,-p.roll*.25);cfov+=((close?64:58)+u*.28-cfov)*Math.min(1,dt*2.6)}
function shotCam(dt){const u=rs.v;velW.set(W?Math.sin(rs.yaw)*u:0,0,Math.cos(rs.yaw)*u);let kind=RC[rep.cam];
  if(kind==='Director'){const sh=rep.shot,bad=sh&&(rep.t>sh.end||rep.t<sh.t0||sh.kind==='Trackside'&&(Math.hypot(sh.x-rs.x,sh.z-rs.z)>120&&rep.t>sh.t0+2.5));if(!sh||bad){const n=rep.n=(rep.n??-1)+1,evt=rep.ev.find(e=>e[0]>rep.t-.3&&e[0]<rep.t+3);const seq=rcar.inTunnel?['Chase','Wheel','Hood']:evt&&evt[1]==='Jump'?['Trackside']:['Trackside','Chase','Helicopter','Trackside','Wheel','Orbit','Trackside','Hood','Close'];newShot(seq[n%seq.length],4+((n*7)%4)*.8);cut=true}kind=rep.shot.kind}
  else if(!rep.shot||rep.shot.kind!==kind||kind==='Trackside'&&(rep.t>rep.shot.end||rep.t<rep.shot.t0)){newShot(kind,kind==='Trackside'?5:1e9);cut=true}
  const s=rep.shot,t=rep.t-s.t0,K=C.CARS[rep.r.car];
  if(['Hood','Cockpit','Chase','Close'].includes(kind)){rig(rep.r.car,kind,rs,u,dt);return}vis.interior(false);cam.near=.12;let fv=45;
  if(kind==='Trackside'){const d=Math.hypot(s.x-rs.x,s.y-rs.y,s.z-rs.z);look.set(rs.x,rs.y+.7,rs.z);if(cut)cl.copy(look);cl.lerp(look,Math.min(1,dt*14));placeCam(s.x,s.y,s.z,cl.x,cl.y,cl.z);fv=clamp(2*Math.atan(5.2/Math.max(6,d))*57.3,9,62)}
  else if(kind==='Helicopter'){const a=s.a+t*.07,r=43,x=rs.x+Math.sin(a)*r,z=rs.z+Math.cos(a)*r,y=Math.max(rs.y+32,C.ground(W,x,z,{})+14);if(rcar.inTunnel){rig(rep.r.car,'Chase',rs,u,dt);return}if(cut)cp.y=y;cp.y+=(y-cp.y)*Math.min(1,dt*3);placeCam(x,cp.y,z,rs.x+Math.sin(rs.yaw)*3,rs.y,rs.z+Math.cos(rs.yaw)*3);fv=49}
  else if(kind==='Island'){const a=rep.t*.018+1.2,r=W.island.max*.9,alt=W.island.max*2.35;placeCam(Math.sin(a)*r,alt,Math.cos(a)*r,0,25,0);fv=53}
  else if(kind==='Orbit'){const a=rs.yaw+s.a+t*.42,r=5.6,x=rs.x+Math.sin(a)*r,z=rs.z+Math.cos(a)*r,y=Math.max(rs.y+1.15,C.ground(W,x,z,{})+.5);if(cut)cp.y=y;cp.y+=(y-cp.y)*Math.min(1,dt*8);placeCam(x,cp.y,z,rs.x,rs.y+.62,rs.z);fv=47}
  else{const sd=s.sd,x=rs.x-Math.sin(rs.yaw)*2.7+Math.cos(rs.yaw)*1.75*sd,z=rs.z-Math.cos(rs.yaw)*2.7-Math.sin(rs.yaw)*1.75*sd;placeCam(x,Math.max(rs.y+.55,C.ground(W,x,z,{})+.3),z,rs.x+Math.sin(rs.yaw)*3+Math.cos(rs.yaw)*.9*sd,rs.y+.6,rs.z+Math.cos(rs.yaw)*3-Math.sin(rs.yaw)*.9*sd);fv=62}
  cfov=cut||kind!=='Trackside'?fv:cfov+(fv-cfov)*Math.min(1,dt*6)}
// how many of the points P have a tree, lamp or building between them and the camera at c
function blocked(c,P){let n=0;for(const q of P){const dx=q.x-c.x,dz=q.z-c.z,L=Math.hypot(dx,dz)||1,seen=new Set;let hit=false;for(let d=0;d<L&&!hit;d+=8){const gx=Math.floor((c.x+dx*d/L)/16),gz=Math.floor((c.z+dz*d/L)/16);for(let i=-1;i<2&&!hit;i++)for(let j=-1;j<2&&!hit;j++){const k=(gx+i)+','+(gz+j);if(seen.has(k))continue;seen.add(k);for(const b of W.solid.get(k)||[]){const u=clamp(((b.x-c.x)*dx+(b.z-c.z)*dz)/(L*L),0,1);if(Math.hypot(c.x+dx*u-b.x,c.z+dz*u-b.z)<(b.R||(b.t==='lamp'?.25:b.t==='rock'?1.2:2.6)*(b.s||1))){hit=true;break}}}}if(hit)n++}return n}
function newShot(kind,len){const s=rep.shot={kind,t0:rep.t,end:rep.t+len,a:(rep.n||0)*1.9+.6,sd:(rep.n||0)%2?1:-1};if(kind==='Trackside'){const o={},f={};C.sampleRun(rep.R,rep.t+Math.min(len*.52,2.6),f);W.near(f.x,f.z,o,1,0);const at=o.r===0?o.s:rs.s;let best=null,bs=99;const P=[];for(let i=0;i<=10;i++)P.push({...C.sampleRun(rep.R,rep.t+len*i/10,{})});for(const sd of[s.sd,-s.sd])for(const l of[10.2,13,17,8.4]){const q=W.at(at+6,sd*l),y=Math.max(C.ground(W,q.x,q.z,{}),q.kind===2?q.y-1:-99)+1.1+(l>12?1.3:0),gx=Math.floor(q.x/16),gz=Math.floor(q.z/16);let bl=false;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const b of W.solid.get((gx+i)+','+(gz+j))||[])if(Math.hypot(b.x-q.x,b.z-q.z)<(b.R?b.R+2:b.t==='lamp'?1.5:7))bl=true;if(bl||Math.abs(y-q.y)>=5)continue;const n=blocked(q,P);if(n<bs){bs=n;best={x:q.x,y,z:q.z}}}const q=W.at(at+6,0);if(!best||bs>2&&blocked(q,P)<bs)best={x:q.x,y:q.y+5.5,z:q.z};if(q.kind===1)best={...W.at(at+6,6.5)},best.y+=1.6;Object.assign(s,best)}}
function menuCam(t){vis.interior(false);const wd=innerWidth>innerHeight*1.15;
  if(tab!=='garage'&&tab!=='driver'){
    const a=rt*.035+.75,extent=W.island.max,r=extent*.90,alt=extent*(wd?2.45:5.25);
    cam.near=2;placeCam(Math.sin(a)*r,alt,Math.cos(a)*r,0,35,0);cfov=wd?49:51;
    cam.setViewOffset(innerWidth,innerHeight,wd?-innerWidth*.14:0,wd?0:innerHeight*.28,innerWidth,innerHeight);
    return
  }
  const a=rt*.11+2.5,p=cur,r=innerWidth<800?7.8:6.3,x=p.x+Math.sin(p.yaw+a)*r,z=p.z+Math.cos(p.yaw+a)*r,y=Math.max(p.y+1.15+.4*Math.sin(rt*.13),C.ground(W,x,z,{})+.6);
  cam.near=.12;placeCam(x,y,z,p.x,p.y+.55,p.z);cfov=44;cam.setViewOffset(innerWidth,innerHeight,wd?-innerWidth*.17:0,wd?0:innerHeight*.2,innerWidth,innerHeight)
}

// ---------------------------------------------------------------- frame
let last=0,fps=[],slow=0,ex=1,tun=0,cinv=new T.Matrix4,half=new T.Vector3(1.35,1.5,2.75),ho=[0,0,0,0];
function frame(now){requestAnimationFrame(frame);if(!W||!vis||document.hidden)return;const raw=(now-last)/1000;last=now;const dt=clamp(raw,.001,.05);rt+=dt;adapt(raw);readInput(dt);
  if(mode!=='menu'&&cam.view)cam.clearViewOffset();let p=cur,facts=car,drive=driving(),fx=dt;const q={};
  if(drive){if(!paused){acc+=dt;while(acc>=DT&&driving()){P(prev,car);simStep();if(!car)break;acc-=DT}}if(!driving()){drive=false}else{P(cur,car);if(Math.hypot(cur.x-prev.x,cur.z-prev.z)>4)P(prev,car);const a=acc/DT;for(const k of['x','y','z','pitch','roll','steer','spin'])q[k]=lerp(prev[k],cur[k],a);q.yaw=prev.yaw+wrap(cur.yaw-prev.yaw)*a;p=q;fx=paused?0:dt}}
  if(rep){replayTick(dt);p=rs;facts=rcar;fx=rep.dt}
  if(mode==='menu'){cond=C.conditions(course,0);if(tab!=='garage'&&tab!=='driver')cond={...cond,hour:14,cloud:.13,rain:0,fog:0,wet:0};p=cur;fx=0;facts={...car,thr:0}}
  const t=mode==='roam'?roamT:simT;if(!drive)T_live=C.liveTraffic(W,mode==='menu'?0:t,T_live,rep?rs.s:car.s,false,rep?900:600);else if(countdown<=0&&!paused)C.liveTraffic(W,t+acc-(0),T_live,car.s,mode==='roam',760);
  // pose: wheels follow the surface under each corner
  {const K=vis.C,s=Math.sin(p.yaw),k=Math.cos(p.yaw),h=[];for(let i=0;i<4;i++){const ax=i<2?K.a:-K.b,bx=i%2?-K.tr:K.tr;h[i]=C.ground(W,p.x+s*ax+k*bx,p.z+k*ax-s*bx,near0);ho[i]=clamp(h[i]-(p.y+ax*p.pitch+bx*p.roll),-.11,.085)}p.gy=(h[0]+h[1]+h[2]+h[3])/4;p.gp=((h[0]+h[1])-(h[2]+h[3]))/2/(K.a+K.b);p.gr=((h[0]+h[2])-(h[1]+h[3]))/2/(2*K.tr);vis.pose(p,ho)}
  if(ghost){const g=C.sampleRun(ghostRun,countdown>0?0:simT+acc,{});ghost.pose(g);const d=Math.hypot(g.x-p.x,g.z-p.z);ghost.mat.uniforms.a.value=(simT>=ghostRun.dur?.25:1)*smooth(1.5,7,d)}
  velW.set(drive?car.vx:Math.sin(p.yaw)*(rep?rs.v:0),0,drive?car.vz:Math.cos(p.yaw)*(rep?rs.v:0));
  if(mode==='menu')menuCam();else if(rep)shotCam(dt);else rig(D.car,CAMS[camMode],p,Math.max(0,car.u),dt,{ax:car.ax,inTunnel:car.inTunnel});
  const u=Math.abs(facts.u||0);if(drive&&!paused){const rough=facts.surf!=='road'&&facts.air<.1?clamp(u/30,0,1)*.45:clamp((u-45)/50,0,1)*.1;shake=Math.max(0,shake-dt*2.2*Math.max(.3,shake));const a=(shake*.05+rough*.022)*(camMode>1?.55:1),n=rt*38;cam.position.y+=Math.sin(n*1.13)*a;cam.rotateZ(Math.sin(n*.91)*a*.35);cam.rotateX(Math.sin(n*1.37)*a*.25)}
  if(Math.abs(cam.fov-cfov)>.01||cam.userData.n!==cam.near){cam.fov=Math.min(98,cfov*(innerHeight>innerWidth&&drive?1.22:1));cam.userData.n=cam.near;cam.updateProjectionMatrix()}cam.updateMatrixWorld();
  // environment
  U.time.value=rt;sky.set(cond,scene);const islandView=mode==='menu'&&tab!=='garage'&&tab!=='driver'||rep&&RC[rep.cam]==='Island';if(islandView)scene.fog.density=.12/W.island.max;const inT=facts.inTunnel?1:0;tun+=(inT-tun)*Math.min(1,dt*3.2);scene.environmentIntensity=sky.base*(1-.9*tun);sky.hemi.color.lerp(warm,tun);sky.hemi.intensity=lerp(sky.hemi.intensity,1.15,tun);const night=sky.night,hl=clamp(Math.max(night*1.15,tun,cond.rain*.55,cond.fog*.8),0,1);sky.mesh.position.set(0,0,0);ex+=(lerp(.95,1.55,Math.max(night*.8,tun*.55))-ex)*Math.min(1,dt*1.6);
  const L=sky.sun,fw=v3.set(Math.sin(p.yaw),0,Math.cos(p.yaw)),sx=Math.round((p.x+fw.x*22)*2)/2,sz=Math.round((p.z+fw.z*22)*2)/2;if(rep&&rep.shot?.kind==='Trackside')L.target.position.set(p.x,p.y,p.z);else L.target.position.set(sx,p.y,sz);L.position.copy(L.target.position).addScaledVector(sky.dir,210);L.target.updateMatrixWorld();
  v3.set(0,.75,1.6).applyEuler(vis.root.rotation).add(vis.root.position);spot.position.copy(v3);v3.set(0,-1.1,30).applyEuler(vis.root.rotation).add(vis.root.position);spot.target.position.copy(v3);spot.target.updateMatrixWorld();spot.intensity=hl>.25?hl*62:0;cabin.intensity=mode!=='menu'&&(rep?rep.shot?.kind==='Cockpit':camMode===3)?.1+.45*hl:0;cabin.position.copy(cam.position);cabin.position.y+=.08;
  const sig=drive?(u<14&&Math.abs(car.steer)>.16?Math.sign(car.steer):car.rev?2:0):0;vis.haze=cond.fog*.8;vis.lights(drive?car.brake||countdown>0:rep?rs.brake:mode==='menu',Math.max(hl,.12),sig,rt);
  world.update(cam.position,rt,Math.max(night,cond.fog*.35),islandView);traffic.update(T_live,t,cam.position,Math.max(night,cond.rain*.5,cond.fog*.5),world.lamps);
  if(fx>0){effects(fx,facts,p,velW);if(drive&&!paused)tyreMarks()}parts.mesh.material.uniforms.lit.value.copy(U.fogc.value).multiplyScalar(.9).addScalar(.02+.25*hl*night);parts.update(fx);skids.flush();rain.update(rt,cam.position,velW,cond.rain*(1-tun),inT);
  vis.root.updateMatrixWorld();cinv.copy(vis.root.matrixWorld).invert();const inside=mode!=='menu'&&(rep?rep.shot?.kind==='Cockpit':drive&&camMode===3);
  // The island overview is a lightweight direct render; full HDR post-processing
  // is kept for driving and close cameras. Avoid allocating/rendering costly
  // multiresolution passes for a distant whole-world scene.
  if(islandView){renderer.setRenderTarget(null);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;renderer.shadowMap.enabled=false;renderer.render(scene,cam);post.first=true}
  else {renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.enabled=true;post.render(scene,cam,{cut,carInv:cinv,half,blur:mode==='menu'||paused?0:clamp(.0085/Math.max(dt,.004),.25,.75)*(rep?clamp(rep.slow*rep.rate,.2,1)*(rep.play?1:0):1),sun:sky.dir,sunC:L.color,shaft:(1-cond.cloud*.6)*(1-night)*.5*(1-tun)+cond.fog*.15*(1-night),bloom:.26+.24*night,ex,time:rt,drops:rain.mesh.visible&&drive&&camMode>1?cond.rain:0,fade:mode==='menu'?0:0,sat:1.06})}cut=false;
  snd.tick(facts,cond,{active:!paused&&(drive||mode==='replay'),inside,slow:rep?rep.slow*Math.min(1,rep.rate):1,att:rep?clamp(14/cam.position.distanceTo(vis.root.position),.12,1):1});
  if(inside)vis.dash(Math.round(u*(D.units==='mph'?2.23694:3.6)),facts.rpm||0);
  if(drive)hud();if(mode==='replay'){$('rTime').textContent=fmt(rep.t*1000);if(!scrub)$('rBar').value=rep.t/rep.R.dur*1000;$('rPlay').textContent=rep.play?'Pause':'Play';$('rSpeed').textContent=spd(rs.v)}window.__f=(window.__f||0)+1}
function tyreMarks(){const K=C.CARS[car.id],s=Math.sin(car.yaw),k=Math.cos(car.yaw),a=car.surf==='road'&&car.air===0?clamp((car.slip-.1)*4,0,1)+(car.lock?.5:0)+(car.spin2&&car.u<9?.4:0):0;for(const[w,sd]of[[2,1],[3,-1]])skids.add(w,car.x-s*K.b+k*K.tr*sd,car.hw[w],car.z-k*K.b-s*K.tr*sd,k,-s,Math.min(.72,a*.7)*(1-cond.wet*.85))}
// drop or restore resolution to hold frame rate
function adapt(raw){if(raw>.25||Q.has('noadapt'))return;fps.push(raw);if(fps.length<70)return;const a=fps.reduce((x,y)=>x+y)/fps.length;fps=[];if(a>1/46&&scale>.55){scale=Math.max(.55,scale*.86);resize();slow=0}else if(a<1/58.5&&scale<1){if(++slow>6){scale=Math.min(1,scale*1.1);slow=0;resize()}}else slow=0}

// ---------------------------------------------------------------- HUD
const g2=$('gauge').getContext('2d'),mp=$('map').getContext('2d');let mapImg,mk=1,mx=0,mz=0,hn=0;
const preview=document.createElement('canvas');preview.width=preview.height=300;preview.id='coursePreview';preview.setAttribute('role','img');
const previewText=el('span','preview-facts'),previewPanel=el('div','course-preview'),previewInfo=el('div','preview-info');
previewInfo.append(el('strong','','Island route'),previewText,el('span','','S  Start  ·  F  Finish'));previewPanel.append(preview,previewInfo);$('cFacts').after(previewPanel);
function drawMap(){
  const c=document.createElement('canvas'),L=300,M=W.main;c.width=c.height=L;
  mx=mz=0;mk=(L-16)/(2*W.island.max);const x=c.getContext('2d'),mapX=v=>L/2-(v-mx)*mk,mapZ=v=>L/2-(v-mz)*mk;
  const n=128,base=document.createElement('canvas');base.width=base.height=n;const bx=base.getContext('2d'),im=bx.createImageData(n,n),heights=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const X=(L/2-(i+.5)*L/n)/mk,Z=(L/2-(j+.5)*L/n)/mk;heights[j*n+i]=W.natural(X,Z)}
  const colors={coast:[94,141,79],city:[130,148,101],forest:[65,115,68],alpine:[108,139,95],desert:[190,144,91]};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const y=heights[j*n+i],X=(L/2-(i+.5)*L/n)/mk,Z=(L/2-(j+.5)*L/n)/mk,k=(j*n+i)*4;
    let col;if(y<0){const d=smooth(0,26,-y);col=[lerp(53,17,d),lerp(153,77,d),lerp(150,102,d)]}
    else if(y<5)col=[202,184,132];else {const b=colors[W.regionAt(X,Z)],shade=clamp(.94+(heights[Math.max(0,j-1)*n+i]-heights[j*n+Math.max(0,i-1)])*.022,.6,1.24),rock=smooth(100,200,y);col=b.map((v,k)=>lerp(v,[174,170,153][k],rock)*shade)}
    im.data[k]=col[0];im.data[k+1]=col[1];im.data[k+2]=col[2];im.data[k+3]=255}
  bx.putImageData(im,0,0);x.drawImage(base,0,0,L,L);
  const ln=(R,w,color)=>{x.strokeStyle=color;x.lineWidth=w;x.lineJoin=x.lineCap='round';x.beginPath();for(let i=0;i<R.n;i+=2){const a=mapX(R.x[i]),b=mapZ(R.z[i]);i?x.lineTo(a,b):x.moveTo(a,b)}x.lineTo(mapX(R.x[R.n-1]),mapZ(R.z[R.n-1]));x.stroke()};
  for(const R of W.roads.slice(1)){ln(R,3.2,'#374a44');ln(R,1.7,'#cbd0b0')}
  ln(M,6,'#273939');ln(M,3.4,'#f3d38e');
  for(const [a,b] of W.bridges){x.beginPath();for(let i=a;i<=b;i++){i===a?x.moveTo(mapX(M.x[i]),mapZ(M.z[i])):x.lineTo(mapX(M.x[i]),mapZ(M.z[i]))}x.strokeStyle='#e9e4d3';x.lineWidth=3.5;x.stroke()}
  const mark=(s,tag,color)=>{const q=W.at(s),px=mapX(q.x),py=mapZ(q.z);x.beginPath();x.arc(px,py,8,0,Math.PI*2);x.fillStyle='#172c32';x.fill();x.beginPath();x.arc(px,py,6,0,Math.PI*2);x.fillStyle=color;x.fill();x.font='bold 10px system-ui';x.textAlign='center';x.fillStyle='#142728';x.fillText(tag,px,py+3.4)};
  mark(W.start,'S','#a8dfb0');mark(W.finish,'F','#f3a27e');mapImg=c;
  preview.getContext('2d').clearRect(0,0,L,L);preview.getContext('2d').drawImage(c,0,0);preview.setAttribute('aria-label',W.spec.name+' island map with start, finish and connected roads');
  previewText.textContent=W.roads.length+' roads · '+W.bridges.length+' bridges · '+W.tunnels.length+' tunnels';
}
function hud(){if(hn++%2)return;const ms=simT*1000;$('time').textContent=mode==='race'?fmt(ms):`${String(cond.hour|0).padStart(2,'0')}:${String(cond.hour%1*60|0).padStart(2,'0')}`;$('wind').hidden=true;
  const c=g2.canvas,S2=c.width,u=Math.max(0,car.u);g2.clearRect(0,0,S2,S2);g2.lineCap='butt';const a0=2.35,a1=a0+4.0*.82;g2.lineWidth=S2*.045;for(let i=0;i<44;i++){const t=i/44,A=a0+(a1-a0)*t;g2.strokeStyle=t<car.rpm?(t>.86?'#ff4a2e':'#f4f0e6'):'rgba(244,240,230,.18)';g2.beginPath();g2.arc(S2/2,S2/2,S2*.44,A,A+(a1-a0)/44*.66);g2.stroke()}g2.fillStyle='#f4f0e6';g2.textAlign='center';g2.font=`700 ${S2*.31}px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",system-ui`;g2.fillText(Math.round(u*(D.units==='mph'?2.23694:3.6)),S2/2,S2*.58);g2.font=`600 ${S2*.085}px system-ui`;g2.fillStyle='rgba(244,240,230,.75)';g2.fillText(D.units==='mph'?'mph':'km/h',S2/2,S2*.69);g2.fillStyle='#f6b21b';g2.font=`800 ${S2*.13}px system-ui`;g2.fillText(car.rev?'R':u<.5&&countdown>0?'N':car.gear+1,S2*.76,S2*.88);
  const L=300;mp.clearRect(0,0,L,L);mp.drawImage(mapImg,0,0);const dot=(x,z,col,r)=>{mp.fillStyle=col;mp.beginPath();mp.arc(L/2-(x-mx)*mk,L/2-(z-mz)*mk,r,0,7);mp.fill()};if(ghost)dot(ghost.root.position.x,ghost.root.position.z,'#6fd3ff',7);dot(car.x,car.z,'#0c0e10',11);dot(car.x,car.z,'#f6b21b',8);
  if(mode==='race'){$('prog').style.transform=`scaleX(${clamp((car.prog-W.start)/W.length,0,1)})`;const o=$('warn'),w=Math.abs(wrap(car.yaw-W.at(car.prog).h))>2&&u>3?'Wrong way':car.off>.4?'Off course':'';if(o.textContent!==w)o.textContent=w;if(ghostRun&&countdown<=0){const g=ghostTimeAt(car.prog),e=$('gap');if(g==null)e.textContent='';else{const d=simT-g;e.textContent=(d<0?'−':'+')+Math.abs(d).toFixed(2);e.className=d<0?'good':'bad'}}}else{$('prog').style.transform='scaleX(0)';$('warn').textContent=''}}

// ---------------------------------------------------------------- menus
let tab='today',runsTab='best',boardData={},sel={practice:C.PRACTICE[0].id};
const notice=t=>{const n=$('notice');n.textContent=t;n.hidden=!t;clearTimeout(notice.t);if(t)notice.t=setTimeout(()=>n.hidden=true,5200)};
const ord=k=>({clear:'Clear',cloudy:'Overcast',rain:'Rain',fog:'Fog'})[k],hr=h=>`${h|0}:${String(Math.round(h%1*60)).padStart(2,'0')}`;
async function openTab(t){tab=t;for(const b of document.querySelectorAll('#tabs button'))b.setAttribute('aria-selected',b.dataset.t===t);for(const p of document.querySelectorAll('.page'))p.hidden=p.dataset.p!==(t==='practice'||t==='today'?'course':t);$('dayNav').hidden=t!=='today';$('pracList').hidden=t!=='practice';$('who').textContent=D.name||'Set driver name';
  if(t==='today')await choose(day);if(t==='practice'){renderPractice();await choose(sel.practice)}if(t==='drive')renderDrive();if(t==='garage')renderGarage();if(t==='driver'){$('nameIn').value=D.name;$('nameMsg').textContent=''}}
async function choose(key){const s=C.spec(key);if(rival&&rival.key!==key)rival=null;course=s;const today=C.dayKey();$('cTitle').textContent=s.name;$('cRoute').textContent=s.regions.map(r=>C.REGIONS[r].name).join(' → ');$('cFacts').textContent=`${ord(s.weather)}, ${hr(s.hour)}`;if(key.startsWith('d-')){const d=new Date(key.slice(2)+'T12:00:00Z');$('dayLabel').textContent=key===today?'Today':d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});$('dayNext').disabled=key>=today}
  await loadCourse(key);if(course.key!==key)return;$('cFacts').textContent=`${(W.length/1000).toFixed(1)} km · ${ord(s.weather)}, ${hr(s.hour)}`;$('medals').replaceChildren(...['gold','silver','bronze'].map(m=>{const e=el('span',m,fmt(W.medals[m]*1000).slice(0,-2));e.title=m;return e}));spawn();renderRuns();try{const b=await N.board(key);boardData[key]=b}catch(e){boardData[key]={err:e.message}}if(course.key===key)renderRuns()}
function renderRuns(){const key=course.key,b=boardData[key],L=$('runs');for(const x of document.querySelectorAll('#runTabs button'))x.setAttribute('aria-selected',x.dataset.r===runsTab);L.replaceChildren();const row=(rank,r,o={})=>{const li=el('li',o.me?'me':''),rk=el('b','',rank),nm=el('span','nm',r.name),tm=el('span','tm',fmt(r.time_ms??r.ms)),sw=el('i','sw');sw.style.background='#'+(r.paint||'999999');sw.title=C.CARS[r.car||'apex'].name;const w=el('button','sm','Watch'),g=el('button','sm',rival&&rival.id===(r.id??r.name)?'Racing':'Race');w.onclick=()=>watch({...r,key});g.setAttribute('aria-pressed',!!(rival&&rival.id===(r.id??r.name)));g.onclick=async()=>{try{const f=r.data?r:await N.run(r.id);rival={id:r.id??r.name,key,name:r.name,car:r.car||'apex',ms:r.time_ms??r.ms,data:f.data};renderRuns();notice(`${r.name} will be your ghost.`)}catch(e){notice(e.message)}};li.append(rk,sw,nm,tm,w,g);L.append(li)};
  const mine=D.runs[key]||[],pc=pace[key];if(runsTab==='mine'){if(!mine.length)L.append(el('li','empty','No runs on this device yet.'));mine.forEach((r,i)=>row(i+1,{...r,name:i?new Date(r.at).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'Your best'},{}))}
  else if(!b)L.append(el('li','empty','Loading times…'));else if(b.err){L.append(el('li','empty',b.err));if(mine[0])row('–',{...mine[0],name:'Your best'})}else{const l=runsTab==='best'?b.board:b.recent;if(!l.length)L.append(el('li','empty','No times yet. Be the first on the board.'));l.forEach((r,i)=>row(runsTab==='best'?i+1:'·',r,{me:D.name&&r.name.toLowerCase()===D.name.toLowerCase()}))}
  if(runsTab==='best'&&pc?.data)row('AI',{...pc,name:'Pace car',car:'apex',paint:'f2a81d'})}
function renderPractice(){const l=$('pracList');const items=[...C.PRACTICE];if(sel.practice.startsWith('c-'))items.push({...C.spec(sel.practice),id:sel.practice});l.replaceChildren(...items.map(p=>{const b=el('button','pc');b.append(el('strong','',p.name),el('span','',p.desc));b.setAttribute('aria-pressed',sel.practice===p.id);b.onclick=()=>{sel.practice=p.id;renderPractice();choose(p.id)};return b}));const r=el('button','pc');r.append(el('strong','','New random course'),el('span','','Generates a fresh stage you can share'));r.onclick=()=>{sel.practice='c-'+Math.random().toString(36).slice(2,8);renderPractice();choose(sel.practice)};l.append(r)}
function renderDrive(){const l=$('driveList');const ids=[C.dayKey(),...C.PRACTICE.map(p=>p.id),...Object.keys(D.roam).filter(k=>k!==C.dayKey()&&!k.startsWith('p-'))];l.replaceChildren(...ids.map(k=>{const s=C.spec(k),b=el('button','pc');b.append(el('strong','',s.name+(k===C.dayKey()?' (today)':'')),el('span','',s.regions.map(r=>C.REGIONS[r].name).join(', ')+(D.roam[k]?' · saved position':'')));b.onclick=()=>{course=s;startRoam()};return b}))}
function renderGarage(){$('cars').replaceChildren(...Object.entries(C.CARS).map(([k,v])=>{const b=el('button','pc');b.append(el('strong','',v.name),el('span','',v.desc),el('span','',`${Math.round(v.P/745.7)} hp · ${v.mass} kg · ${v.drive?'AWD':'RWD'}`));b.setAttribute('aria-pressed',D.car===k);b.onclick=()=>{D.car=k;N.save();spawn();renderGarage()};return b}));$('paints').replaceChildren(...PAINTS.map(p=>{const b=el('button','paint');b.style.background='#'+p;b.setAttribute('aria-label','Paint #'+p);b.setAttribute('aria-pressed',D.paint===p);b.onclick=()=>{D.paint=p;N.save();vis.setPaint(p);renderGarage()};return b}));$('paintAny').value='#'+D.paint;
  for(const s of document.querySelectorAll('[data-set]')){const k=s.dataset.set;s.type==='checkbox'?s.checked=D[k]:s.value=D[k]}$('touchOpts').hidden=!coarse}
async function setName(v,msg){v=v.trim();if(!/^[A-Za-z0-9_-]{3,16}$/.test(v)){msg.textContent='Use 3 to 16 letters, numbers, _ or -';return false}msg.textContent='Checking…';try{const r=await N.claim(v);D.name=r.name;N.save();msg.textContent='Saved. This name is yours on this device.';$('who').textContent=D.name;N.flush();return true}catch(e){if(e.offline){D.name=v;N.save();$('who').textContent=v;msg.textContent='Saved here. We will claim it when you are back online.';return true}msg.textContent=e.message;return false}}
function tick(){const n=new Date,l=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()+1)-n;$('next').textContent=`New course in ${l/36e5|0}h ${String(l/6e4%60|0).padStart(2,'0')}m`}setInterval(tick,20000);tick();
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>openTab(b.dataset.t));document.querySelectorAll('#runTabs button').forEach(b=>b.onclick=()=>{runsTab=b.dataset.r;renderRuns()});$('who').onclick=()=>openTab('driver');
$('dayPrev').onclick=()=>{day='d-'+new Date(Date.parse(day.slice(2))-864e5).toISOString().slice(0,10);choose(day)};$('dayNext').onclick=()=>{if(day<C.dayKey()){day='d-'+new Date(Date.parse(day.slice(2))+864e5).toISOString().slice(0,10);choose(day)}};
$('go').onclick=()=>startRace();$('nameForm').onsubmit=e=>{e.preventDefault();setName($('nameIn').value,$('nameMsg'))};$('fName').onsubmit=async e=>{e.preventDefault();if(await setName($('fNameIn').value,$('fRank'))){$('fName').hidden=true;upload(finishInfo.key,finishInfo)}};
$('resume').onclick=()=>togglePause(false);$('pauseRestart').onclick=startRace;$('quit').onclick=$('fMenu').onclick=toMenu;$('fAgain').onclick=startRace;$('fWatch').onclick=()=>watch(finishInfo);$('bPause').onclick=()=>togglePause();$('bCam').onclick=nextCam;$('bReset').onclick=resetCar;
$('rExit').onclick=exitReplay;$('rPlay').onclick=()=>{if(rep.t>=rep.R.dur)rep.t=0;rep.play=!rep.play};$('rCam').onclick=nextCam;$('rRate').onclick=()=>{rep.rate={1:2,2:.25,.25:.5,.5:1}[rep.rate];syncRep()};$('rRace').onclick=()=>{const r=rep.r;rival={id:r.id??r.name,key:r.key,name:r.name||'You',car:r.car,ms:r.ms??r.time_ms,data:r.data};rep=null;course=W.spec;startRace()};
$('rShare').onclick=async()=>{const u=`${location.origin}${location.pathname}?run=${rep.r.id}`;try{navigator.share&&coarse?await navigator.share({title:'Route Rush run',url:u}):(await navigator.clipboard.writeText(u),toast('Link copied'))}catch{}};
let scrub=false;$('rBar').oninput=e=>{scrub=true;rep.t=e.target.value/1000*rep.R.dur;rep.shot=null;cut=true;skids.clear()};$('rBar').onchange=()=>scrub=false;
$('paintAny').oninput=e=>{D.paint=e.target.value.slice(1);N.save();vis.setPaint(D.paint)};
for(const s of document.querySelectorAll('[data-set]'))s.onchange=async()=>{const k=s.dataset.set;D[k]=s.type==='checkbox'?s.checked:s.type==='range'?+s.value:s.value;N.save();snd.on=D.sound;snd.vol=D.vol;if(k==='steer'&&D.steer==='tilt')try{await DeviceOrientationEvent.requestPermission?.()}catch{}if(k==='q'){try{sessionStorage.removeItem('apex-safe-graphics')}catch{}qual=pickQ();scale=1;S.mapSize.set(qual.shadow,qual.shadow);S.map?.dispose();S.map=null;resize();await loadCourse(course.key,true)}};
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();try{sessionStorage.setItem('apex-safe-graphics','1')}catch{}busy('Graphics were reset. Reload the page to continue in reduced quality.')});

// ---------------------------------------------------------------- boot
(async()=>{try{busy('Loading cars');await loadCars(p=>$('busyBar').style.transform=`scaleX(${p*.7})`);traffic=new Traffic(scene,qual.low?26:44);resize();course=C.spec(day);show();const id=Q.get('run');requestAnimationFrame(frame);if(Q.get('course')){const k=Q.get('course');if(/^(p|c)-[a-z0-9-]{1,20}$/.test(k)){tab='practice';sel.practice=k}else if(/^d-\d{4}-\d\d-\d\d$/.test(k)&&k<=C.dayKey())day=k}
  await openTab(tab);if(id)await watch({id});N.flush()}catch(e){console.error(e);$('busyText').textContent='The game could not start: '+(e.message||e);$('busy').hidden=false}})();
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.__g={C,D,get W(){return W},get car(){return car},get mode(){return mode},get rep(){return rep},set rep(v){rep=v},startRace,startRoam,watch,renderer,keys,inp,cam,scene,get simT(){return simT},set simT(v){simT=v},set countdown(v){countdown=v},setCam(i){camMode=i;cut=true},get T(){return T_live},setHour(h){course={...course,hour:h};W.spec=course},get stats(){return stats},loadCourse,finish,get pace(){return pace},get course(){return course}};
