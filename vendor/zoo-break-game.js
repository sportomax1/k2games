import {T,ANIMALS,HAB,LIMIT,ROUTES,ITEMS,buildWorld,makeAnimal,animateAnimal,makePerson,animatePerson,mat} from './zoo-break-world.js?v=20270102-2';
import {MiniGames} from './zoo-break-mini.js';
const $=id=>document.getElementById(id), clamp=(v,l=0,h=100)=>Math.max(l,Math.min(h,v)), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), mod=(v,n)=>(v%n+n)%n;
const KEY='k2-zoo-break-v1',PREF='k2-zoo-break-settings-v1',DAY=115,NIGHT=180;
const modes=[
 ['career','Career','Earn trust, recruit friends and escape.'],
 ['team','Great Escape','Recruit three other animals before escaping together.'],
 ['chaos','Night of Chaos','Maximum mischief before dawn.'],
 ['arcade','Mini-game Arcade','Practice any animal activity and beat records.'],
 ['sandbox','Sandbox','Explore freely, toggle day and night.'],
 ['keeper','Zoo Keeper','Patrol the zoo and return escaped animals to their enclosures.']
];
const mobile=matchMedia('(pointer:coarse)').matches;
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
let preferences={quality:mobile?'balanced':'high',camera:0,...read(PREF,{})};
if(!['high','balanced','low'].includes(preferences.quality))preferences.quality='balanced';
let saved=read(KEY,null),records=read(KEY+'-records',{}),selected=saved?.animal??0,selectedMode='career',state=null,paused=true,menuView='start',player=null,playerPerson=null,world,scene,camera,renderer,amb,sun,nightLight,sky,pmrem,lamps=[],guards=[],visitors=[],escapees=[],time=0,saveTimer=0,toastTimer=0,abilityCooldown=0,abilityTime=0,abilityKind='',sneak=false,context=null,cameraMode=clamp(preferences.camera,0,2),last=performance.now(),frame=0,perfTime=0,perfFrames=0,gamepadPrev=[],gamepadIndex=-1;
const keys=new Set(),joy={id:null,x:0,y:0,ox:0,oy:0},velocity=new T.Vector2(),cameraGoal=new T.Vector3(),lookGoal=new T.Vector3(),look=new T.Vector3();
const sceneDay=new T.Color('#b8d8ca'),sceneNight=new T.Color('#162738'),fogDay=new T.Color('#b5c9b3'),fogNight=new T.Color('#263a43');
function newState(mode,a){return {version:1,mode,animal:a,day:1,phase:mode==='keeper'||mode==='chaos'?'night':'day',clock:0,trust:mode==='chaos'?30:0,suspicion:0,energy:100,points:0,mischief:0,completed:0,recruited:[],open:[],items:[],escaped:0,catches:0,keeperTagged:[],pos:null,facing:0,finished:false}}
function sanitize(s){if(!s||s.version!==1||!modes.some(m=>m[0]===s.mode)||!Number.isInteger(s.animal)||!ANIMALS[s.animal])return null;let n={...newState(s.mode,s.animal),...s};for(let x of ['recruited','open','items','keeperTagged'])if(!Array.isArray(n[x]))n[x]=[];n.open=n.open.filter(i=>Number.isInteger(i)&&ANIMALS[i]);n.recruited=n.recruited.filter(i=>Number.isInteger(i)&&ANIMALS[i]);n.trust=clamp(+n.trust||0);n.suspicion=clamp(+n.suspicion||0);n.energy=clamp(+n.energy||0);n.day=Math.max(1,+n.day||1);n.clock=clamp(+n.clock||0,0,n.phase==='day'?DAY:NIGHT);if(!['day','night'].includes(n.phase))n.phase='day';return n}
saved=sanitize(saved);selected=saved?.animal??0;
function applyQuality(){const q=preferences.quality;renderer.setPixelRatio(Math.min(devicePixelRatio,q==='high'?1.75:q==='balanced'?1.25:1));renderer.shadowMap.enabled=q!=='low';sun.shadow.mapSize.set(q==='high'?2048:1024,q==='high'?2048:1024);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}renderer.setSize(innerWidth,innerHeight,false);write(PREF,preferences)}
function init(){
 try{renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})}catch(e){$('error').style.display='grid';$('overlay').classList.remove('show');return false}
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;renderer.outputColorSpace=T.SRGBColorSpace;
 scene=new T.Scene();scene.background=sceneDay.clone();scene.fog=new T.FogExp2(fogDay.clone(),.012);
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{night:{value:0}},vertexShader:'varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`varying vec3 vDir;uniform float night;
 float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
 void main(){vec3 d=normalize(vDir);float e=max(0.,d.y);vec3 day=mix(vec3(.76,.83,.74),vec3(.27,.55,.75),pow(e,.58));vec3 dark=mix(vec3(.13,.20,.23),vec3(.025,.053,.105),pow(e,.6));vec2 uv=d.xz/(e+.28)*2.2;float cloud=n(uv*2.)*.55+n(uv*4.)*.28+n(uv*8.)*.17;cloud=smoothstep(.53,.85,cloud)*smoothstep(.02,.22,e);day=mix(day,vec3(.97,.95,.85),cloud*.72);float stars=step(.997,h(floor(d.xz*1100.)))*smoothstep(.08,.6,e);dark+=stars*.45;gl_FragColor=vec4(mix(day,dark,night),1.);}
 `});sky=new T.Mesh(new T.SphereGeometry(100,40,24),skyMat);sky.renderOrder=-100;sky.frustumCulled=false;scene.add(sky);
 camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.1,160);
 // A procedural studio-sky HDR-like reflection probe, no remote texture dependencies.
 const env=new T.Scene();env.background=new T.Color(0xb7c7bb);let room=new T.Mesh(new T.SphereGeometry(50,32,16),new T.MeshBasicMaterial({color:0x9ba693,side:T.BackSide}));env.add(room);
 for(let p of [[-8,9,6,0xffe1a5],[8,5,-9,0xc5e1e7],[0,-8,0,0x77836a]]){let m=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshBasicMaterial({color:p[3],side:T.DoubleSide}));m.position.set(p[0],p[1],p[2]);m.lookAt(0,0,0);env.add(m)}
 pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(env,.05).texture;scene.environmentIntensity=.65;pmrem.dispose();
 amb=new T.HemisphereLight('#d4e6e2','#7c775a',2.1);scene.add(amb);sun=new T.DirectionalLight('#ffe2bb',2.7);sun.position.set(-24,36,19);sun.castShadow=true;sun.shadow.camera.left=-32;sun.shadow.camera.right=32;sun.shadow.camera.top=32;sun.shadow.camera.bottom=-32;sun.shadow.camera.near=1;sun.shadow.camera.far=100;sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;sun.shadow.radius=2;scene.add(sun,sun.target);
 nightLight=new T.DirectionalLight('#9bb5e5',.0);nightLight.position.set(24,22,-25);scene.add(nightLight);for(let i=0;i<3;i++){let l=new T.PointLight('#efd19b',0,12,2);scene.add(l);lamps.push(l)}
 world=buildWorld(scene,preferences.quality);
 const patrols=[[[0,-40],[0,40],[20,40],[20,-40]], [[-20,-40],[-20,40],[-40,40],[-40,-40]], [[40,-40],[40,40],[0,40],[0,-40]], [[-40,0],[40,0],[40,20],[-40,20]], [[-40,-20],[40,-20],[40,0],[-40,0]]];
 guards=patrols.map((path,i)=>{let o=makePerson(true);o.position.set(path[0][0],0,path[0][1]);scene.add(o);return {o,path,index:1,disabled:0,offset:i*.7}});
 for(let i=0;i<10;i++){let o=makePerson(false);scene.add(o);visitors.push({o,phase:i/10,path:i%2})}
 applyQuality();setPlayer(selected);camera.position.set(player.position.x+4,7,player.position.z+9);look.copy(player.position).add(new T.Vector3(0,1,0));camera.lookAt(look);
 addEventListener('resize',resize);renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;showToast('Graphics context lost. Reload to resume your saved game.');save()});
 return true
}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false)}
function setPlayer(index,pos=null){
 if(player){scene.remove(player);if(player.userData?.parts)player.traverse(o=>{if(o.isMesh&&o.geometry.type==='TubeGeometry')o.geometry.dispose()})}
 let a=ANIMALS[index];player=state?.mode==='keeper'?makePerson(true):makeAnimal(a,preferences.quality==='low'?'medium':'high');scene.add(player);player.position.set(pos?.x??a.x,0,pos?.z??a.z-1);player.rotation.y=state?.facing??0;world.npcAnimals.forEach((o,i)=>o.visible=state?.mode==='keeper'||i!==index);velocity.set(0,0);if(state){state.animal=index;state.pos={x:player.position.x,z:player.position.z}}$('animalName').textContent=state?.mode==='keeper'?'Zoo Keeper':a.name;$('abilityName').textContent=state?.mode==='keeper'?'Whistle':a.ability;abilityCooldown=0;abilityTime=0;abilityKind='';
}
function resetWorld(){
 for(let i=0;i<world.habitats.length;i++){let h=world.habitats[i];h.open=state?.open.includes(i)||state?.mode==='sandbox'||state?.mode==='keeper';h.gate.rotation.y=h.open?-Math.PI*.48:0;world.npcAnimals[i].position.set(h.a.x+2.3,0,h.a.z-1.2);world.npcAnimals[i].visible=state?.mode==='keeper'||i!==state?.animal}
 escapees=[];if(state?.mode==='keeper'){for(let i of [1,4,8,13,15]){let o=world.npcAnimals[i];let a=ANIMALS[i];let gate={x:a.x,z:a.z+8.5};o.position.set(gate.x,0,gate.z);let path=[[a.x,a.z+10],[a.x-10,a.z+10],[a.x-10,0],[0,0],[0,40]];let tagged=state.keeperTagged.includes(i);if(tagged)o.position.set(a.x+2,0,a.z-1);escapees.push({i,o,path,index:1,tagged})}}
 syncPhase()
}
function syncPhase(){let night=state?.phase==='night';world.itemMeshes.forEach((o,i)=>o.visible=night&&!state?.items.includes(ITEMS[i].id)&&state?.mode!=='keeper');world.routeMeshes.forEach(o=>o.visible=night&&state?.mode!=='keeper');world.markers.forEach((m,i)=>m.g.visible=!night&&(!state||state.mode==='sandbox'||i===state.animal)||night&&state?.mode==='chaos');guards.forEach((g,i)=>{g.o.visible=night&&state?.mode!=='keeper'&&i<Math.min(5,2+Math.floor((state?.day||1)/2)+Math.floor((state?.mischief||0)/9));g.disabled=0});visitors.forEach(v=>v.o.visible=!night)}
function save(){if(!state||state.mode==='arcade'||state.mode==='sandbox')return;state.pos={x:player.position.x,z:player.position.z};state.facing=player.rotation.y;saved=JSON.parse(JSON.stringify(state));write(KEY,saved)}
function start(mode,index,resume=false){
 state=resume?sanitize(saved):newState(mode,index);if(!state)return;paused=false;menuView='';$('overlay').classList.remove('show');if(!resume&&mode==='keeper')state.pos={x:0,z:31};setPlayer(state.animal,state.pos);if(mode==='arcade'){paused=true;showArcade();return}
 resetWorld();save();toast(mode==='keeper'?'Find escaped animals and tag them with Interact.':state.phase==='day'?'Complete challenges to earn trust before nightfall.':'Explore the zoo, recruit allies and find an exit.');hud()
}
const mini=new MiniGames((win,cancel,a)=>{
 if(state?.mode==='arcade'){if(!cancel){records[a.id]={played:(records[a.id]?.played||0)+1,wins:(records[a.id]?.wins||0)+(win?1:0)};write(KEY+'-records',records)}showArcade();return}
 if(!state)return;if(!cancel){state.trust=clamp(state.trust+(win?21:5));state.energy=clamp(state.energy+(win?16:6));state.completed+=win?1:0;state.points+=win?100:15;state.suspicion=clamp(state.suspicion-7);records[a.id]={played:(records[a.id]?.played||0)+1,wins:(records[a.id]?.wins||0)+(win?1:0)};write(KEY+'-records',records);toast(win?'Challenge won! +21 keeper trust':'Practice complete. +5 keeper trust');save()}hud()
});
function showToast(msg){toast(msg)}
function toast(msg){$('toast').textContent=msg;$('toast').style.opacity='1';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity='0',2800)}
function overlay(html,view){menuView=view;paused=true;$('dialog').innerHTML=html;$('overlay').classList.add('show');keys.clear();clearJoy();sneak=false}
const speciesButtons=(indices=ANIMALS.map((_,i)=>i),sel=selected)=>indices.map(i=>{let a=ANIMALS[i];return '<button class="species '+(i===sel?'selected':'')+'" data-animal="'+i+'"><i>'+a.emoji+'</i><strong>'+a.name+'</strong><small>'+a.ability+'</small></button>'}).join('');
function showStart(){
 const resume=saved&&!saved.finished;overlay('<div class="eyebrow">K2 Games · 3D adventure</div><h1>Zoo Break</h1><p>Perfect little zoo residents by day. Escape artists by night.</p><div class="section-label">Game mode</div><div class="modegrid">'+modes.map(m=>'<button data-mode="'+m[0]+'" class="mode '+(m[0]===selectedMode?'selected':'')+'"><strong>'+m[1]+'</strong><small>'+m[2]+'</small></button>').join('')+'</div><div class="section-label">Choose an animal</div><div class="speciesgrid">'+speciesButtons()+'</div><div class="buttons"><button class="primary" id="startBtn">Start '+modes.find(m=>m[0]===selectedMode)[1]+'</button>'+(resume?'<button class="secondary" id="resumeSaved">Resume '+modes.find(m=>m[0]===saved.mode)[1]+' · Day '+saved.day+'</button>':'')+'<a class="secondary" style="text-align:center;text-decoration:none;color:inherit" href="./index.html">K2 Games</a></div><p class="muted">Move with touch joystick, WASD or controller left stick. Interact near markers. Use your animal’s unique ability. All progress is saved on this device.</p>','start');
 $('dialog').querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{selectedMode=b.dataset.mode;showStart()});
 $('dialog').querySelectorAll('[data-animal]').forEach(b=>b.onclick=()=>{selected=+b.dataset.animal;setPlayer(selected);showStart()});
 $('startBtn').onclick=()=>{if(resume&&['career','team','chaos','keeper'].includes(selectedMode)&&!confirm('Start a new adventure and replace the existing career save?'))return;start(selectedMode,selected)};
 if(resume)$('resumeSaved').onclick=()=>start(saved.mode,saved.animal,true)
}
function showArcade(){
 overlay('<div class="eyebrow">Mini-game Arcade</div><h2>Animal challenges</h2><p>Pick any activity. Wins are recorded on this device.</p><div class="speciesgrid">'+ANIMALS.map((a,i)=>'<button class="species" data-animal="'+i+'"><i>'+a.emoji+'</i><strong>'+a.title+'</strong><small>'+a.name+' · '+(records[a.id]?.wins||0)+' wins</small></button>').join('')+'</div><div class="buttons"><button class="secondary" id="backStart">Main menu</button></div>','arcade');$('dialog').querySelectorAll('[data-animal]').forEach(b=>b.onclick=()=>{$('overlay').classList.remove('show');mini.start(ANIMALS[+b.dataset.animal])});$('backStart').onclick=()=>{state=null;showStart()}
}
function showMenu(){
 if(!state||state.mode==='arcade'){showStart();return}save();
 overlay('<div class="eyebrow">'+modes.find(m=>m[0]===state.mode)[1]+' · Day '+state.day+'</div><h2>Paused</h2><p>'+ (state.mode==='keeper'?'Return all escaped animals to their enclosures.':ANIMALS[state.animal].name+' · '+state.points+' points · '+state.recruited.length+' allies · '+state.items.length+' access items')+'</p><div class="section-label">Graphics quality</div><div class="modegrid">'+['low','balanced','high'].map(q=>'<button class="mode '+(preferences.quality===q?'selected':'')+'" data-quality="'+q+'"><strong>'+q[0].toUpperCase()+q.slice(1)+'</strong><small>'+({low:'No dynamic shadows',balanced:'Mobile-friendly shadows',high:'Detailed meshes & high-resolution shadows'})[q]+'</small></button>').join('')+'</div><div class="section-label">Escape plan</div><div>'+ROUTES.map(r=>'<div class="route" style="margin:5px 0"><strong>'+r.name+'</strong><div class="muted">'+r.desc+'</div></div>').join('')+'</div><div class="buttons"><button class="primary" id="resumeBtn">Resume</button>'+(state.mode!=='keeper'?'<button class="secondary" id="phaseBtn">'+(state.phase==='day'?'Start night':'Return to daytime')+'</button><button class="secondary" id="switchBtn">Switch animal</button>':'')+'<button class="secondary" id="mainBtn">Main menu</button></div><p class="muted">WASD / arrows or left stick · E / A interact · Space / X ability · Shift / B sneak · C / Y camera · Tab allies · Esc / Start menu.</p>','pause');
 $('dialog').querySelectorAll('[data-quality]').forEach(b=>b.onclick=()=>{preferences.quality=b.dataset.quality;applyQuality();setPlayer(state.animal,{x:player.position.x,z:player.position.z});showMenu()});
 $('resumeBtn').onclick=resumePlay;if($('phaseBtn'))$('phaseBtn').onclick=()=>{if(state.phase==='night'&&state.mode!=='sandbox')endNight(false,'You returned to your enclosure safely.');else phase(state.phase==='day'?'night':'day');resumePlay()};if($('switchBtn'))$('switchBtn').onclick=showSwitch;$('mainBtn').onclick=()=>{save();state=null;showStart()}
}
function showSwitch(){
 if(!state||state.mode==='keeper')return;let choices=state.mode==='sandbox'?ANIMALS.map((a,i)=>i):[...new Set([state.animal,...state.recruited])];overlay('<div class="eyebrow">Animal roster</div><h2>Switch animal</h2><p>'+ (state.mode==='sandbox'?'Choose any animal in sandbox.':'Recruit friends at their habitats during the night to unlock more animals.')+'</p><div class="speciesgrid">'+speciesButtons(choices,state.animal)+'</div><div class="buttons"><button id="switchBack" class="secondary">Back</button></div>','switch');$('dialog').querySelectorAll('[data-animal]').forEach(b=>b.onclick=()=>{let i=+b.dataset.animal;if(i!==state.animal){let p=state.mode==='sandbox'?{x:ANIMALS[i].x,z:ANIMALS[i].z}:state.phase==='night'?{x:player.position.x,z:player.position.z}:{x:ANIMALS[i].x,z:ANIMALS[i].z};if(!state.recruited.includes(state.animal))state.recruited.push(state.animal);setPlayer(i,p);if(state.phase==='day')resetWorld();toast('Now playing as '+ANIMALS[i].name);save()}resumePlay()});$('switchBack').onclick=resumePlay
}
function resumePlay(){paused=false;menuView='';$('overlay').classList.remove('show');keys.clear();clearJoy();hud()}
function phase(p){if(!state)return;state.phase=p;state.clock=0;state.suspicion=0;state.energy=clamp(state.energy+20);if(p==='night'){if(state.mode==='sandbox')state.open=ANIMALS.map((a,i)=>i);toast('Nightfall. Interact with the habitat gate to get out.')}else{state.open=state.mode==='sandbox'?ANIMALS.map((a,i)=>i):[];state.day++;state.items=[];state.pos=null;setPlayer(state.animal);toast('A new day at the zoo.')}resetWorld();save()}
function endNight(win,reason){
 if(state.mode==='sandbox'){phase('day');return}
 if(state.mode==='keeper'){let tagged=state.keeperTagged.length;state.finished=true;state.points+=tagged*150;save();showResult(tagged===5?'Zoo secured!':'Patrol complete',reason+' '+tagged+'/5 animals returned.',true);return}
 if(state.mode==='chaos'){state.finished=true;state.points+=state.mischief*75;save();showResult('Night of Chaos complete',reason+' Mischief: '+state.mischief+'.',true);return}
 if(win){state.escaped++;state.points+=1000+state.recruited.length*150;state.finished=true;save();showResult('The great escape!',reason+' You escaped with '+state.recruited.filter(i=>i!==state.animal).length+' allies.',true);return}
 state.catches+=reason.includes('Caught')?1:0;state.trust=clamp(state.trust-(reason.includes('Caught')?10:0));state.points+=Math.round(state.mischief*4);phase('day');save();showResult('Back at the zoo',reason+' Start a new day and try again.',false)
}
function showResult(title,desc,done){overlay('<div class="eyebrow">Adventure report</div><h2>'+title+'</h2><p>'+desc+'</p><div class="route"><strong>'+Math.round(state.points)+' points</strong><div class="muted">Day '+state.day+' · '+state.completed+' challenges won · '+state.mischief+' mischief · '+state.catches+' captures</div></div><div class="buttons"><button class="primary" id="resultBtn">'+(done?'Main menu':'Next day')+'</button></div>','result');$('resultBtn').onclick=()=>{if(done){state=null;showStart()}else resumePlay()}}
function openGate(i,forced=false){let h=world.habitats[i];if(h.open)return;h.open=true;if(!state.open.includes(i))state.open.push(i);if(forced){state.suspicion=clamp(state.suspicion+13);state.mischief++;state.points+=40;toast('Gate forced open! Security is more alert.')}else {if(state.mode==='chaos'){state.mischief++;state.points+=30}toast('Gate opened quietly.')}save()}
function inside(a,x,z,margin=0){return Math.abs(x-a.x)<HAB.hx-margin&&Math.abs(z-a.z)<HAB.hz-margin}
function blocked(x,z,ox,oz){
 const r=.28;
 // Treat every perimeter fence as a boundary except for an open south gate.
 for(let h of world.habitats){let a=h.a,dx=x-a.x,dz=z-a.z,odx=ox-a.x,odz=oz-a.z;if(Math.abs(dx)>HAB.hx+r||Math.abs(dz)>HAB.hz+r)continue;
  let gate=h.open&&Math.abs(dx)<HAB.gate-r&&dz>HAB.hz-r;
  if(gate)continue;
  let vert=Math.abs(Math.abs(dx)-HAB.hx)<r&&Math.abs(dz)<HAB.hz+r;
  let horiz=Math.abs(Math.abs(dz)-HAB.hz)<r&&Math.abs(dx)<HAB.hx+r;
  if(vert||horiz){let oldVert=Math.abs(Math.abs(odx)-HAB.hx)<r,oldHoriz=Math.abs(Math.abs(odz)-HAB.hz)<r;if(!(oldVert||oldHoriz))return true;if((vert&&Math.abs(Math.abs(dx)-HAB.hx)<Math.abs(Math.abs(odx)-HAB.hx))||(horiz&&Math.abs(Math.abs(dz)-HAB.hz)<Math.abs(Math.abs(odz)-HAB.hz)))return true;}
 }
 return false
}
function nearby(){
 let p=player.position,a=ANIMALS[state.animal],near=[];
 if(state.mode==='keeper'){for(let e of escapees)if(!e.tagged&&dist(p,e.o.position)<3.5)near.push({type:'tag',i:e.i,d:dist(p,e.o.position),text:'Return '+ANIMALS[e.i].name});return near.sort((a,b)=>a.d-b.d)[0]||null}
 if(state.phase==='day'){
  for(let i=0;i<ANIMALS.length;i++){let h=ANIMALS[i];if(i!==state.animal&&state.mode!=='sandbox')continue;let d=dist(p,{x:h.x,z:h.z+3});if(d<3.3)near.push({type:'mini',i,d,text:'Play '+h.title})}
  let d=dist(p,{x:a.x,z:a.z+7});if(d<3.8&&state.trust>=35)near.push({type:'daygate',i:state.animal,d,text:'Open keeper gate'})
 }else{
  for(let i=0;i<ITEMS.length;i++){let it=ITEMS[i],d=dist(p,it);if(!state.items.includes(it.id)&&d<3.3)near.push({type:'item',i,d,text:'Take '+it.name})}
  for(let i=0;i<ROUTES.length;i++){let r=ROUTES[i],d=dist(p,r);if(d<3.4)near.push({type:'route',i,d,text:'Escape via '+r.name})}
  for(let i=0;i<world.habitats.length;i++){let h=world.habitats[i],d=dist(p,{x:h.a.x,z:h.a.z+7});if(!h.open&&d<3.7)near.push({type:'gate',i,d,text:'Open '+h.a.name+' gate'});else if(h.open&&i!==state.animal&&!state.recruited.includes(i)&&d<3.7)near.push({type:'recruit',i,d,text:'Recruit '+h.a.name});if(state.mode==='chaos'&&!state.open.includes(i)&&d<3.7)near.push({type:'gate',i,d,text:'Make mischief at '+h.a.name+' gate'})}
  for(let i=0;i<world.npcAnimals.length;i++){if(i===state.animal||state.recruited.includes(i))continue;let d=dist(p,world.npcAnimals[i].position);if(d<2.7&&world.habitats[i].open)near.push({type:'recruit',i,d,text:'Recruit '+ANIMALS[i].name})}
 }
 return near.sort((a,b)=>a.d-b.d)[0]||null
}
function takeItem(i){let it=ITEMS[i];if(state.items.includes(it.id))return;state.items.push(it.id);state.points+=100;state.mischief++;world.itemMeshes[i].visible=false;toast(it.name+' acquired!');save()}
function interact(){
 if(!state||paused||mini.active)return;context=nearby();if(!context){toast(state.mode==='keeper'?'Move close to an escaped animal.':'Move closer to a gold marker or a gate.');return}
 let {type,i}=context;
 if(type==='mini'){mini.start(ANIMALS[i]);return}
 if(type==='daygate'){openGate(i);return}
 if(type==='gate'){let a=ANIMALS[state.animal],quiet=state.trust>=20||state.items.includes('badge')||['lock','squeeze','vault'].includes(a.skill);openGate(i,!quiet);return}
 if(type==='item'){takeItem(i);return}
 if(type==='recruit'){state.recruited.push(i);state.points+=100;state.mischief++;toast(ANIMALS[i].name+' joined the escape crew! Switch in the menu.');save();return}
 if(type==='tag'){let e=escapees.find(e=>e.i===i);if(!e||e.tagged)return;e.tagged=true;state.keeperTagged.push(i);e.o.position.set(ANIMALS[i].x+2,0,ANIMALS[i].z-1);state.points+=100;save();toast(ANIMALS[i].name+' returned safely!');if(state.keeperTagged.length>=5)endNight(true,'Every animal is accounted for.');return}
 if(type==='route'){let r=ROUTES[i],a=ANIMALS[state.animal];if(state.mode==='chaos'){toast('Keep causing mischief until dawn!');return}if(state.mode==='team'&&state.recruited.filter(i=>i!==state.animal).length<3){toast('Recruit at least three other animals first.');return}if(state.mode==='sandbox'||state.items.includes(r.need)||(r.id==='water'&&a.skill==='swim')){endNight(true,'You slipped out via the '+r.name.toLowerCase()+'.')}else toast(r.desc)}
}
function ability(){
 if(!state||paused||mini.active)return;if(abilityCooldown>0){toast('Ability recharging · '+Math.ceil(abilityCooldown)+'s');return}
 if(state.energy<10){toast('Too tired. Rest by standing still.');return}
 state.energy=clamp(state.energy-12);abilityCooldown=4;abilityTime=1.7;let a=ANIMALS[state.animal],p=player.position;abilityKind=state.mode==='keeper'?'whistle':a.skill;
 if(state.mode==='keeper'){for(let e of escapees)if(!e.tagged&&dist(e.o.position,p)<10)e.freeze=3;toast('Whistle! Nearby animals stopped.');return}
 if(a.skill==='distract'){for(let g of guards)if(dist(g.o.position,p)<14)g.disabled=6;state.suspicion=clamp(state.suspicion-12);toast('Roar! Nearby guards are distracted.')}
 if(a.skill==='hide'){state.suspicion=clamp(state.suspicion-28);abilityTime=5;toast('Blending in. Detection reduced.')}
 if(a.skill==='dash'){abilityTime=2.2;toast(a.ability+'! Speed boosted.')}
 if(a.skill==='swim'){abilityTime=3;state.suspicion=clamp(state.suspicion-8);toast(a.ability+'! Waterway exit unlocked for this animal.')}
 if(a.skill==='reach'){let i=ITEMS.findIndex((it)=>!state.items.includes(it.id)&&dist(it,p)<7);if(i>=0&&state.phase==='night')takeItem(i);else toast('Reach can collect access items from farther away.')}
 if(['break','vault','squeeze','lock'].includes(a.skill)){
  let list=world.habitats.map((h,i)=>({i,h,d:dist(p,{x:h.a.x,z:h.a.z+7})})).filter(x=>!x.h.open&&x.d<5).sort((a,b)=>a.d-b.d);
  if(list.length&&state.phase==='night'){openGate(list[0].i,a.skill==='break');if(a.skill==='vault'||a.skill==='squeeze'){let h=list[0].h.a;player.position.set(h.x,0,p.z>h.z+7?h.z+5.8:h.z+8.1)}}else if(a.skill==='vault'){abilityTime=1.1;toast(a.ability+'! Leap or fly through the air.')}else toast(a.ability+' works near closed habitat gates at night.')
 }
 if(state.phase==='day'&&a.skill==='reach')state.energy=clamp(state.energy+6);save()
}
function movement(dt){
 if(!state)return;let input=new T.Vector2((keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+joy.x,(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)+joy.y);
 const pad=getPad();if(pad){input.x+=(Math.abs(pad.axes[0])>.15?pad.axes[0]:0);input.y+=(Math.abs(pad.axes[1])>.15?pad.axes[1]:0)}
 if(input.length()>1)input.normalize();let a=ANIMALS[state.animal],sneaking=state.mode!=='keeper'&&(sneak||keys.has('shift')||!!pad?.buttons[1]?.pressed),speed=state.mode==='keeper'?6.3:a.speed;
 if(abilityTime>0&&['dash','swim','vault'].includes(abilityKind))speed*=abilityKind==='dash'?1.85:1.35;if(sneaking)speed*=.49; if(state.energy<15)speed*=.70;
 // Camera-aligned horizontal movement; tactical map remains north-up.
 let angle=cameraMode===1?player.rotation.y-Math.PI:cameraMode===2?0:.32;
 let dx=input.x*Math.cos(angle)+input.y*Math.sin(angle),dz=-input.x*Math.sin(angle)+input.y*Math.cos(angle);
 velocity.lerp(new T.Vector2(dx*speed,dz*speed),1-Math.exp(-dt*11));let p=player.position,nx=clamp(p.x+velocity.x*dt,-LIMIT+.4,LIMIT-.4),nz=clamp(p.z+velocity.y*dt,-LIMIT+.4,LIMIT-.4);
 if(!blocked(nx,p.z,p.x,p.z))p.x=nx;else velocity.x=0;if(!blocked(p.x,nz,p.x,p.z))p.z=nz;else velocity.y=0;
 let move=velocity.length();if(move>.12){let desired=Math.atan2(velocity.x,velocity.y);if(cameraMode!==1||Math.abs(input.x)>.09||input.y<0)player.rotation.y+=(mod(desired-player.rotation.y+Math.PI,Math.PI*2)-Math.PI)*Math.min(1,dt*12); }
 if(state.mode==='keeper')animatePerson(player,time,move>.12);else animateAnimal(player,dt,Math.min(1,move/Math.max(1,a.speed)),abilityTime>0?1:0,sneaking);
 if(abilityTime>0&&abilityKind==='vault')p.y=Math.sin(Math.PI*clamp(abilityTime/1.7,0,1))*.7;else p.y=Math.max(0,p.y-dt*4);
 state.energy=clamp(state.energy+dt*(move<.2?4:-(sneaking?.08:.37)));sneakVisual(sneaking)
}
function sneakVisual(on){$('sneak').style.background=on?'#7c8d61':'#29453ae8';$('sneak').setAttribute('aria-pressed',String(on))}
function updateSecurity(dt){
 if(state.phase==='day'||state.mode==='sandbox'||state.mode==='keeper')return;
 guards.forEach((g,i)=>g.o.visible=i<Math.min(5,2+Math.floor(state.day/2)+Math.floor(state.mischief/4)+Math.floor(state.suspicion/45)));let p=player.position,found=false,sn=sneak||keys.has('shift')||!!getPad()?.buttons[1]?.pressed,hidden=abilityTime>0&&abilityKind==='hide';
 for(let g of guards){if(!g.o.visible)continue;if(g.disabled>0){g.disabled-=dt;g.o.userData.cone.visible=false;continue}g.o.userData.cone.visible=true;let target=g.path[g.index],o=g.o.position,dx=target[0]-o.x,dz=target[1]-o.z,d=Math.hypot(dx,dz);if(d<.4){g.index=(g.index+1)%g.path.length;continue}let speed=2.0+Math.min(1.5,state.day*.13+state.mischief*.06);o.x+=dx/d*speed*dt;o.z+=dz/d*speed*dt;g.o.rotation.y=Math.atan2(dx,dz);animatePerson(g.o,time+g.offset);
  let dd=dist(p,o),threshold=hidden?2:sn?5.5:9,ang=Math.atan2(p.x-o.x,p.z-o.z)-g.o.rotation.y,aligned=Math.abs(mod(ang+Math.PI,Math.PI*2)-Math.PI)<.68;
  if(!inside(ANIMALS[state.animal],p.x,p.z,.3)&&((dd<threshold&&aligned)||dd<1.6)){found=true;state.suspicion=clamp(state.suspicion+dt*(sn?9:17)*(hidden?.25:1));g.o.userData.cone.material.opacity=.18}else g.o.userData.cone.material.opacity=.09;
 }
 if(!found)state.suspicion=clamp(state.suspicion-dt*(sn?5:2.6));
 if(state.suspicion>=100){endNight(false,'Caught by security!');return}
}
function updateKeeper(dt){if(state.mode!=='keeper')return;for(let e of escapees){if(e.tagged)continue;if(e.freeze>0){e.freeze-=dt;continue}let o=e.o.position,p=e.path[e.index],dx=p[0]-o.x,dz=p[1]-o.z,d=Math.hypot(dx,dz);if(d<.6)e.index=(e.index+1)%e.path.length;else{let s=1.8+state.day*.18;o.x+=dx/d*s*dt;o.z+=dz/d*s*dt;e.o.rotation.y=Math.atan2(dx,dz);animateAnimal(e.o,dt,.7)}}}
function updateWorld(dt){
 let night=state?.phase==='night',mix=night?1:0;scene.background.lerp(night?sceneNight:sceneDay,dt*2);scene.fog.color.lerp(night?fogNight:fogDay,dt*2);scene.fog.density=night?.014:.009;amb.intensity+=( (night?.76:2.1)-amb.intensity)*dt*2;sun.intensity+=((night?.10:2.65)-sun.intensity)*dt*2;nightLight.intensity+=((night?1.45:0)-nightLight.intensity)*dt*2;renderer.toneMappingExposure=night?1.12:1;scene.environmentIntensity=night?.35:.70;let candidates=[];for(let z=-38;z<=38;z+=19)for(let x=-39;x<=39;x+=19)candidates.push({x,z});candidates.sort((a,b)=>dist(a,player.position)-dist(b,player.position));lamps.forEach((l,i)=>{let p=candidates[i];l.position.set(p.x,3.08,p.z);l.intensity=night?22:0});
 sky.material.uniforms.night.value+=(mix-sky.material.uniforms.night.value)*Math.min(1,dt*2);if(state?.phase==='night'&&state.mode==='keeper'&&!paused&&!mini.active)updateKeeper(dt);
 for(let i=0;i<world.npcAnimals.length;i++){let npc=world.npcAnimals[i];if(!npc.visible||escapees.some(e=>e.i===i&&!e.tagged))continue;let a=ANIMALS[i],t=time*.28+i*.72;if(!paused){npc.position.x=a.x+2.5+Math.sin(t)*1.3;npc.position.z=a.z-1.9+Math.cos(t)*1.1;npc.rotation.y=t+Math.PI/2;animateAnimal(npc,dt,.24)}}
 for(let h of world.habitats)h.gate.rotation.y+=((h.open?-Math.PI*.48:0)-h.gate.rotation.y)*Math.min(1,dt*8);
 for(let marker of world.markers){marker.jewel.rotation.y+=dt;marker.jewel.position.y=1.2+Math.sin(time*2)*.18}
 for(let item of world.itemMeshes)if(item.visible){item.children[0].rotation.y+=dt;item.children[0].position.y=.66+Math.sin(time*2)*.16}
 if(!night){for(let v of visitors){let t=mod(time*.025+v.phase,1)*160,z=t<80?-40+t:40-(t-80),x=v.path?20:-20;v.o.position.set(x,0,z);v.o.rotation.y=t<80?0:Math.PI;animatePerson(v.o,time+v.phase*5)}}
}
function updateCamera(dt){
 let p=player.position,a=ANIMALS[state?.animal??selected],h=state?.mode==='keeper'?1.6:Math.max(.9,a.size*1.1);
 if(cameraMode===0){let distance=(mobile?6.5:6.0)+h*.95;cameraGoal.set(p.x+2.1,p.y+3.7+h*.75,p.z+distance);lookGoal.set(p.x,p.y+h*.70,p.z-.7)}
 if(cameraMode===1){let d=new T.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));cameraGoal.set(p.x-d.x*2.2,p.y+h+1.3,p.z-d.z*2.2);lookGoal.set(p.x+d.x*5,p.y+h*.75,p.z+d.z*5)}
 if(cameraMode===2){cameraGoal.set(p.x,p.y+25,p.z+.1);lookGoal.set(p.x,p.y,p.z)}
 let k=1-Math.exp(-dt*7);camera.position.lerp(cameraGoal,k);look.lerp(lookGoal,k);camera.lookAt(look);sky.position.copy(camera.position);
 sun.position.set(p.x-24,36,p.z+19);sun.target.position.set(p.x,0,p.z);
}
function cameraCycle(){cameraMode=(cameraMode+1)%3;preferences.camera=cameraMode;write(PREF,preferences);toast(['Trailing camera','Over-shoulder camera','Tactical camera'][cameraMode]);}
function clockText(){let f=state.clock/(state.phase==='day'?DAY:NIGHT),mins=state.phase==='day'?Math.floor(9*60+f*12*60):Math.floor(21*60+f*12*60);return String(Math.floor(mins/60)%24).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')}
function hud(){
 if(!state)return;let a=ANIMALS[state.animal];$('animalName').textContent=state.mode==='keeper'?'Zoo Keeper':a.name;$('modeLabel').textContent=modes.find(m=>m[0]===state.mode)[1]+' · Day '+state.day;$('phase').textContent=state.phase==='day'?'☀ Daytime':'☾ Nighttime';$('time').textContent=clockText();
 for(let k of ['trust','energy']){$(k+'Num').textContent=Math.round(state[k]);$(k+'Bar').style.width=state[k]+'%'}$('susNum').textContent=Math.round(state.suspicion);$('susBar').style.width=state.suspicion+'%';
 let goal,sub;if(state.mode==='keeper'){goal='Return escaped animals';sub=state.keeperTagged.length+'/5 returned · Whistle to stop nearby animals.'}else if(state.phase==='day'){goal='Earn keeper trust';sub=state.completed+' challenges won · Gold marker: '+a.title+'.'}else if(state.mode==='chaos'){goal='Cause chaos before dawn';sub=state.mischief+' mischief · Open gates, collect items and recruit.'}else if(!world.habitats[state.animal].open&&inside(a,player.position.x,player.position.z)){goal='Escape your habitat';sub='Reach the south gate. Interact or use '+a.ability+'.'}else{goal=state.mode==='team'?'Recruit 3 other animals and escape':'Find an escape route';sub=state.recruited.filter(i=>i!==state.animal).length+' allies · '+state.items.length+'/3 items · Gold diamonds on map.'}
 $('goal').textContent=goal;$('subgoal').textContent=sub;context=nearby();$('prompt').textContent=context?context.text:state.phase==='day'?'Find your gold activity marker.':state.mode==='keeper'?'Track orange dots on the map.':'Follow the paths or gold markers on the map.';$('interactName').textContent=context?({mini:'Play',gate:'Gate',daygate:'Gate',recruit:'Recruit',item:'Take',route:'Escape',tag:'Return'})[context.type]:'Interact';$('interact').disabled=!context;$('ability').disabled=abilityCooldown>0||state.energy<10;$('abilityName').textContent=abilityCooldown>0?Math.ceil(abilityCooldown)+'s':state.mode==='keeper'?'Whistle':a.ability;
}
const ctx=$('minimap').getContext('2d');
function drawMap(){if(!player)return;let scale=1.9,X=x=>90+x*scale,Z=z=>90+z*scale;ctx.clearRect(0,0,180,180);ctx.fillStyle=state?.phase==='night'?'#172e2f':'#394c3b';ctx.fillRect(0,0,180,180);ctx.strokeStyle='#929b7d';ctx.strokeRect(X(-43),Z(-43),86*scale,86*scale);ctx.fillStyle='#c2b79b44';for(let i=-2;i<=2;i++){ctx.fillRect(X(i*20-2.4),Z(-43),4.8*scale,86*scale);ctx.fillRect(X(-43),Z(i*20-2.7),86*scale,5.4*scale)}for(let i=0;i<ANIMALS.length;i++){let a=ANIMALS[i];ctx.fillStyle=i===state?.animal?'#a8b685':'#61765a';ctx.fillRect(X(a.x-7.5),Z(a.z-7),15*scale,14*scale);ctx.strokeStyle=world.habitats[i].open?'#d3bd7d':'#203d31';ctx.strokeRect(X(a.x-7.5),Z(a.z-7),15*scale,14*scale);ctx.fillStyle='#d9e1cc';ctx.font='8px system-ui';ctx.textAlign='center';ctx.fillText(a.name.slice(0,3),X(a.x),Z(a.z)+3)}let dot=(x,z,c,r=3)=>{ctx.beginPath();ctx.fillStyle=c;ctx.arc(X(x),Z(z),r,0,Math.PI*2);ctx.fill()};if(state?.phase==='day')dot(ANIMALS[state.animal].x,ANIMALS[state.animal].z+3,'#f0c37b',4);else if(state?.mode==='keeper')escapees.forEach(e=>{if(!e.tagged)dot(e.o.position.x,e.o.position.z,'#e3a064',3.6)});else{ITEMS.forEach(it=>{if(!state?.items.includes(it.id))dot(it.x,it.z,'#e7b56c',3)});ROUTES.forEach(r=>{ctx.fillStyle='#e8d5a1';ctx.fillRect(X(r.x)-3,Z(r.z)-3,6,6)});guards.forEach(g=>{if(g.o.visible)dot(g.o.position.x,g.o.position.z,'#d27a64',2.7)})}dot(player.position.x,player.position.z,'#fff',4.1);ctx.strokeStyle='#243229';ctx.stroke();ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(X(player.position.x),Z(player.position.z));ctx.lineTo(X(player.position.x)+Math.sin(player.rotation.y)*8,Z(player.position.z)+Math.cos(player.rotation.y)*8);ctx.stroke()}
function getPad(){let p=navigator.getGamepads?.();if(!p)return null;if(gamepadIndex>=0&&p[gamepadIndex])return p[gamepadIndex];for(let a of p)if(a){gamepadIndex=a.index;return a}return null}
function pollPad(){let p=getPad();if(!p)return;let now=p.buttons.map(b=>b.pressed),hit=i=>now[i]&&!gamepadPrev[i];if(mini.active){let axis=p.axes[0]||0,ay=p.axes[1]||0;if(ay<-.2)mini.keys.add('arrowup');else mini.keys.delete('arrowup');if(ay>.2)mini.keys.add('arrowdown');else mini.keys.delete('arrowdown');if(axis<-.2)mini.keys.add('arrowleft');else mini.keys.delete('arrowleft');if(axis>.2)mini.keys.add('arrowright');else mini.keys.delete('arrowright');if(hit(0))mini.press();if(hit(12))mini.choose(0);if(hit(15))mini.choose(1);if(hit(13))mini.choose(2);if(hit(14))mini.choose(3)}else if(hit(9)){if(paused&&menuView==='pause')resumePlay();else if(state)showMenu()}else if(!paused){if(hit(0))interact();if(hit(2))ability();if(hit(3))cameraCycle();if(hit(4))showSwitch()}gamepadPrev=now}
function clearJoy(){joy.id=null;joy.x=joy.y=0;$('knob').style.transform='none';$('stick').style.left='';$('stick').style.bottom='';$('stick').style.top=''}
const canvas=$('view');
canvas.addEventListener('pointerdown',e=>{if(paused||mini.active||joy.id!==null||e.button!==0)return;joy.id=e.pointerId;joy.ox=e.clientX;joy.oy=e.clientY;canvas.setPointerCapture(e.pointerId);let stick=$('stick');stick.style.left=(e.clientX-stick.offsetWidth/2)+'px';stick.style.top=(e.clientY-stick.offsetHeight/2)+'px';stick.style.bottom='auto';e.preventDefault()});
canvas.addEventListener('pointermove',e=>{if(e.pointerId!==joy.id)return;let dx=e.clientX-joy.ox,dy=e.clientY-joy.oy,h=Math.hypot(dx,dy),r=42;joy.x=dx/Math.max(r,h);joy.y=dy/Math.max(r,h);$('knob').style.transform='translate('+(joy.x*r)+'px,'+(joy.y*r)+'px)';e.preventDefault()});
for(let evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{if(e.pointerId===joy.id)clearJoy()});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('.dialog'))e.preventDefault()});document.addEventListener('dragstart',e=>e.preventDefault());document.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(mini.active){if(k==='escape'){mini.finish(false,true);e.preventDefault();return}if(!e.repeat&&mini.keyDown(k))e.preventDefault();else if([' ','arrowleft','arrowright','arrowup','arrowdown'].includes(k))e.preventDefault();return}if([' ','tab','arrowup','arrowdown','arrowleft','arrowright'].includes(k)&&!paused)e.preventDefault();if(e.repeat)return;if(k==='escape'){if(!state)return;if(paused&&menuView!=='result')resumePlay();else if(!paused)showMenu();return}if(paused)return;keys.add(k);if(k==='e')interact();if(k===' ')ability();if(k==='c')cameraCycle();if(k==='tab')showSwitch()});
document.addEventListener('keyup',e=>{let k=e.key.toLowerCase();keys.delete(k);mini.keyUp(k)});window.addEventListener('blur',()=>{keys.clear();clearJoy();sneak=false;save()});document.addEventListener('visibilitychange',()=>{if(document.hidden){save();keys.clear();clearJoy();if(state&&!paused&&!mini.active)showMenu()}});
$('camera').onclick=cameraCycle;$('menu').onclick=()=>state?showMenu():showStart();$('interact').onclick=interact;$('ability').onclick=ability;$('sneak').onclick=()=>{sneak=!sneak;sneakVisual(sneak)};
function tick(now){let realDt=Math.min(.3,(now-last)/1000),dt=Math.min(.075,realDt);last=now;time+=dt;pollPad();if(state&&!paused&&!mini.active&&!state.finished){state.clock+=realDt;abilityCooldown=Math.max(0,abilityCooldown-dt);abilityTime=Math.max(0,abilityTime-dt);movement(dt);updateSecurity(dt);if(!paused&&state.mode!=='sandbox'&&state.clock>=(state.phase==='day'?DAY:NIGHT)){if(state.phase==='day')phase('night');else endNight(false,state.mode==='keeper'?'Your shift ended.':'Dawn arrived before the escape.')}if(!paused){saveTimer+=dt;if(saveTimer>5){saveTimer=0;save()}}}
 updateWorld(dt);updateCamera(dt);if(++frame%5===0){hud();drawMap()}renderer.render(scene,camera);
 // Responsive pixel-density reduction on sustained slow hardware (never lowers model detail).
 if(!paused){perfTime+=realDt;perfFrames++;if(perfTime>3){let fps=perfFrames/perfTime;if(fps<30&&renderer.getPixelRatio()>1)renderer.setPixelRatio(Math.max(1,renderer.getPixelRatio()-.2));perfTime=perfFrames=0}}
 requestAnimationFrame(tick)}
if(init()){showStart();drawMap();requestAnimationFrame(tick)}
