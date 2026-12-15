const $=id=>document.getElementById(id);
const settingsKey='k2-midnight-settings-v1';
let saved={};try{saved=JSON.parse(localStorage.getItem(settingsKey)||'{}')||{}}catch{}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const profiles=[
 {name:'Velocity GT',type:'Supercar',color:0xb44e3b,max:68,accel:17,grip:7.2,steer:1.28,w:1.95,l:4.7,h:1.24},
 {name:'Apex R',type:'Sport coupe',color:0x496f92,max:58,accel:20,grip:9.1,steer:1.55,w:1.82,l:4.2,h:1.30},
 {name:'Drift RS',type:'Drift tuner',color:0xc3a068,max:56,accel:16,grip:5.0,steer:1.65,w:1.88,l:4.4,h:1.35},
 {name:'Titan X',type:'Performance SUV',color:0x8a9298,max:47,accel:14,grip:10.2,steer:1.15,w:2.10,l:4.9,h:1.80}
];
let THREE,velocityModel=null,velocityRecipe=null,cityModule=null,driveModel,lookModule=null,soundTour=null,core;
try{core=await import('./midnight-core.js?v=6.2');saved=core.normalizeSettings(saved,matchMedia('(pointer:coarse)').matches);$('loadText').textContent='Loading 3D engine…';try{THREE=await import('./vendor/three-r170.module.min.js')}catch(e){console.warn('Local engine unavailable; trying CDN',e);THREE=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js')}$('loadText').textContent='Loading vehicles, city and graphics…';try{const [m,r]=await Promise.all([import('./midnight-velocity-gt.js?v=6.2'),fetch('./velocity-gt-recipe.json')]);if(!r.ok)throw Error('Vehicle recipe '+r.status);velocityRecipe=await r.json();velocityModel=m}catch(e){console.warn('Detailed car unavailable; using basic model',e)}try{cityModule=await import('./midnight-city.js?v=6.2')}catch(e){console.warn('City expansion unavailable; using original city',e)}driveModel=await import('./midnight-drive.js?v=6.2');try{lookModule=await import('./midnight-look.js?v=6.2')}catch(e){console.warn('Atmosphere unavailable; using standard graphics',e)}try{soundTour=await import('./midnight-sound-tour.js?v=6.2')}catch(e){console.warn('Sound and tour unavailable',e)}$('loadText').textContent='Building world…';await boot()}catch(e){console.error(e);$('loadText').textContent='Could not start the 3D engine: '+(e.message||e)+'. Check WebGL support or reload the page.'; $('loading').hidden=false;$('start').hidden=false;$('start').textContent='Reload game';$('start').onclick=()=>location.reload()}

async function boot(){
const world=$('world'),scene=new THREE.Scene();scene.background=new THREE.Color(0x101722);scene.fog=new THREE.FogExp2(0x101722,.0034);const cityFog=scene.fog;
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;renderer.info.autoReset=false;renderer.debug.onShaderError=(gl,program,vs,fs)=>{throw Error('Shader compilation failed: '+gl.getProgramInfoLog(program)+' '+gl.getShaderInfoLog(vs)+' '+gl.getShaderInfoLog(fs))};world.appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;$('loading').hidden=false;$('loadText').textContent='Graphics context lost. Reload the page to restart.';$('start').hidden=false;$('start').textContent='Reload game';$('start').onclick=()=>location.reload();audio?.mute()});
const camera=new THREE.PerspectiveCamera(65,1,.15,750);
scene.add(new THREE.HemisphereLight(0xb7cce5,0x26252b,2.0));const moon=new THREE.DirectionalLight(0xc5d7eb,1.55);moon.position.set(-60,140,-70);scene.add(moon);
const materials={road:new THREE.MeshStandardMaterial({color:0x303940,roughness:.29,metalness:.28}),ground:new THREE.MeshStandardMaterial({color:0x202b2a,roughness:.92}),curb:new THREE.MeshStandardMaterial({color:0x4c535b}),line:new THREE.MeshBasicMaterial({color:0xa8a18d}),white:new THREE.MeshBasicMaterial({color:0xc4c8c7}),glass:new THREE.MeshStandardMaterial({color:0x293e50,roughness:.18,metalness:.3}),tire:new THREE.MeshStandardMaterial({color:0x15191d,roughness:1}),rim:new THREE.MeshStandardMaterial({color:0x9ca5aa,metalness:.8,roughness:.3}),head:new THREE.MeshBasicMaterial({color:0xf4e9cb}),tail:new THREE.MeshBasicMaterial({color:0xd64e3c})};
const boxGeo=new THREE.BoxGeometry(1,1,1), dummy=new THREE.Object3D(),colliders=[];
function box(parent,mat,x,y,z,w,h,d){let o=new THREE.Mesh(boxGeo,mat);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o}
let seed=43217;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const buckets=new Map();
function addBox(mat,x,y,z,w,h,d,ry=0){if(!buckets.has(mat))buckets.set(mat,[]);buckets.get(mat).push([x,y,z,w,h,d,ry])}
function finishBoxes(){for(const [mat,items] of buckets){const m=new THREE.InstancedMesh(boxGeo,mat,items.length);for(let i=0;i<items.length;i++){const [x,y,z,w,h,d,a]=items[i];dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,a,0);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix)}m.computeBoundingSphere();scene.add(m)}}
const buildingMats=[0x435164,0x343d4c,0x50545e,0x61605b,0x464c42,0x574b44].map(color=>new THREE.MeshStandardMaterial({color,roughness:.8}));
const windowMats=[0xe4c58f,0x829ab2,0xc4bb9f,0x374654].map(color=>new THREE.MeshBasicMaterial({color}));
const treeMat=new THREE.MeshStandardMaterial({color:0x344c43}),trunkMat=new THREE.MeshStandardMaterial({color:0x52463d}),poleMat=new THREE.MeshStandardMaterial({color:0x666f75}),lampMat=new THREE.MeshBasicMaterial({color:0xe9c38b}),containerMats=[0x875a44,0x4d6473,0x847c5b].map(color=>new THREE.MeshStandardMaterial({color,roughness:.83}));
box(scene,materials.ground,0,-.20,0,1260,.25,1260);
const step=120,limit=600,road=24;let cityPlan=null,cityRuntime=null;
if(cityModule){cityPlan=cityModule.makeCityPlan();cityRuntime=cityModule.installCity(THREE,scene,cityPlan);colliders.push(...cityPlan.colliders)}else{
for(let x=-limit;x<=limit;x+=step){addBox(materials.road,x,-.05,0,road,.1,1224);addBox(materials.road,0,-.04,x,1224,.1,road);
 for(let s=-limit+12;s<limit;s+=12){if(Math.abs(s-Math.round(s/step)*step)<18)continue;addBox(materials.line,x,.018,s,.13,.025,4.0);addBox(materials.line,s,.02,x,4.0,.025,.13)}
 for(let z=-limit+24;z<limit;z+=step){for(const off of [-1,1]){addBox(poleMat,x+off*14,3.8,z,.16,7.6,.16);addBox(lampMat,x+off*13,7.5,z,2.3,.24,.55)}}
}
function building(x,z,w,d,h,mat,windows=true){addBox(mat,x,h/2+.12,z,w,h,d);colliders.push({x,z,w:w/2,d:d/2});addBox(mat,x,h+.4,z,w*.82,.7,d*.82);
 if(!windows)return;
 const rows=Math.min(14,Math.floor(h/3.7)),cols=Math.max(2,Math.floor(w/5)),side=Math.max(2,Math.floor(d/5));
 for(let y=0;y<rows;y++){const yy=2.3+y*(h-3)/Math.max(1,rows);
 for(let k=0;k<cols;k++){const xx=x-w/2+(k+.5)*w/cols;for(const sideZ of [-1,1])addBox(windowMats[rand()<.25?3:Math.floor(rand()*3)],xx,yy,z+sideZ*(d/2+.03),1.6,1.45,.07)}
 for(let k=0;k<side;k++){const zz=z-d/2+(k+.5)*d/side;for(const sideX of [-1,1])addBox(windowMats[rand()<.28?3:Math.floor(rand()*3)],x+sideX*(w/2+.03),yy,zz,.07,1.45,1.6)}
 }
}
for(let gx=-limit;gx<limit;gx+=step)for(let gz=-limit;gz<limit;gz+=step){
 const x=gx+60,z=gz+60,area=districtAt(x,z);addBox(materials.curb,x,.05,z,94,.16,94);
 if(area==='Downtown'){for(const dx of [-22,22])for(const dz of [-22,22]){const w=25+rand()*10,d=25+rand()*9,h=24+rand()*75;building(x+dx,z+dz,w,d,h,buildingMats[Math.floor(rand()*4)])}}
 else if(area==='Industrial Harbor'){building(x-17,z,34,73,9+rand()*9,buildingMats[3],false);for(let k=0;k<5;k++){let zz=z-31+k*15;building(x+25,zz,11,5,3,containerMats[k%3],false)}}
 else{for(const dx of [-24,24])for(const dz of [-24,24]){building(x+dx,z+dz,18+rand()*9,18+rand()*9,7+rand()*8,buildingMats[4+Math.floor(rand()*2)]);addBox(trunkMat,x+dx+15,2,z+dz+12,.55,4,.55);addBox(treeMat,x+dx+15,5,z+dz+12,5,5,5)}}
}
finishBoxes();}
let lookRuntime=null;try{if(lookModule)lookRuntime=lookModule.createLook(THREE,scene,renderer,cityPlan,cityRuntime)}catch(e){console.warn('Wave 5 effects unavailable',e)}
function districtAt(x,z){return x<-120?'Westside':z>120?'Industrial Harbor':'Downtown'}
const puddleMat=new THREE.MeshStandardMaterial({color:0x53616c,transparent:true,opacity:.25,roughness:.05,metalness:.65,depthWrite:false});const puddles=new THREE.InstancedMesh(new THREE.CircleGeometry(1,12),puddleMat,180);for(let i=0;i<180;i++){const axis=rand()<.5,v=(Math.floor(rand()*10)-5)*120;dummy.position.set(axis?v+(rand()-.5)*16:(rand()-.5)*1170,.029,axis?(rand()-.5)*1170:v+(rand()-.5)*16);dummy.rotation.set(-Math.PI/2,0,rand()*Math.PI);dummy.scale.set(1+rand()*2,1+rand()*4,1);dummy.updateMatrix();puddles.setMatrixAt(i,dummy.matrix)}puddles.computeBoundingSphere();scene.add(puddles);
const state={x:0,z:-240,yaw:0,vx:0,vz:0,speed:0,drift:0,mode:0,car:saved.car};
let player=new THREE.Group(),wheelMeshes=[],carBody;scene.add(player);driveModel.resetDynamics(state);
function makeCar(profile){if(profiles.includes(profile)&&velocityModel&&velocityRecipe)return velocityModel.buildPlayerCar(THREE,velocityRecipe,profile,profiles.indexOf(profile));const group=new THREE.Group(),w=profile.w,l=profile.l,h=profile.h;const paint=new THREE.MeshStandardMaterial({color:profile.color,roughness:.28,metalness:.58});box(group,paint,0,.63,0,w,.60,l);box(group,paint,0,.94,l*.25,w*.91,.20,l*.34);box(group,materials.glass,0,h*.79,-l*.10,w*.78,h*.44,l*.44);box(group,paint,0,h,-l*.10,w*.78,.11,l*.38);box(group,materials.tire,0,.45,l*.5,w*.82,.17,.11);box(group,materials.tire,0,.45,-l*.5,w*.82,.17,.11);const wheels=[];
 for(const a of [-1,1])for(const b of [-1,1]){const pivot=new THREE.Group();pivot.position.set(a*w*.49,.40,b*l*.31);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.27,14),materials.tire);tire.rotation.z=Math.PI/2;pivot.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.282,10),materials.rim);rim.rotation.z=Math.PI/2;pivot.add(rim);group.add(pivot);wheels.push({pivot,tire,rim,front:b===1})}
 for(const a of [-1,1]){box(group,materials.head,a*w*.32,.79,l*.502,w*.25,.16,.07);box(group,materials.tail,a*w*.32,.78,-l*.502,w*.26,.13,.07)}
 return {group,wheels,paint}}
function setCar(i){if(carBody&&state.car===i)return;state.car=i;const old=carBody;if(old){for(const fn of resetHooks)fn();player.remove(old.group);if(old.dispose)old.dispose();else{old.paint.dispose();old.group.traverse(o=>{if(o.isMesh&&o.geometry!==boxGeo)o.geometry.dispose()})}}carBody=makeCar(profiles[i]);player.add(carBody.group);wheelMeshes=carBody.wheels;state.vx=state.vz=state.speed=0;driveModel.resetDynamics(state);$('carName').textContent=profiles[i].name;save();renderGarage()}
let inspection=-1,inspectionWasPaused=false;let paused=true,started=false,quality=['low','medium','high'].includes(saved.quality)?saved.quality:(matchMedia('(pointer:coarse)').matches?'low':'medium'),raining=saved.raining!==false,weatherMode=['auto','off','light','heavy'].includes(saved.weatherMode)?saved.weatherMode:(saved.raining===false?'off':'auto'),rainIntensity=saved.weatherMode==='off'?0:saved.weatherMode==='light'?.28:saved.weatherMode==='heavy'?1:.5,wetness=saved.weatherMode==='off'?0:.45,enhanced=saved.enhanced!==false,autoQuality=saved.autoQuality!==false,soundOn=saved.soundOn!==false,volume=Number.isFinite(saved.volume)?clamp(saved.volume,0,1):.65,toastTimer=0,audio=null;let tour=null;
function save(){try{localStorage.setItem(settingsKey,JSON.stringify({car:state.car,quality,raining,weatherMode,enhanced,autoQuality,soundOn,volume}))}catch{}}
function toast(s){$('toast').textContent=s;$('toast').classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('on'),2300)}
const keys=new Set(),touches=new Map();
function clearInput(){keys.clear();touches.clear();document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'))}
function active(...codes){return codes.some(k=>keys.has(k)||[...touches.values()].includes(k))}
function cameraCycle(){if(inspection>=0){showInspection((inspection+1)%4);return}state.mode=(state.mode+1)%4;camReady=false;toast(['Chase camera','Hood camera','Driver seat','Cinematic camera'][state.mode]);$('camera').textContent=['Chase','Hood','Cockpit','Movie'][state.mode]}
function setPause(v){paused=v;clearInput();$('pause').textContent=v?'Resume':'Pause';if(audio&&v)audio.mute()}
function reset(){if(tour)exitTour();if(inspection>=0)exitInspection();state.x=0;state.z=-240;state.yaw=0;state.vx=state.vz=state.speed=0;state.drift=0;driveModel.resetDynamics(state);player.position.set(state.x,0,state.z);camReady=false;for(const fn of resetHooks)fn();toast('Returned to starting point')}
const resetHooks=[],frameHooks=[],mapHooks=[];
const controls=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','KeyC','KeyR','KeyP','KeyT','Escape']);
window.addEventListener('keydown',e=>{
 if(tour){if(e.code==='KeyT'||e.code==='Escape'){e.preventDefault();if(!e.repeat)exitTour()}return}
 if(core.blocksGameKey(e.target,e.code)&&!(e.code==='Space'&&e.target.tagName==='BUTTON'&&started&&$('menu').hidden&&$('comparison').hidden))return;
 if(controls.has(e.code))e.preventDefault();
 if(!$('comparison').hidden){if(e.code==='Escape'&&!e.repeat)closeBenchmark();return}
 if(!e.repeat&&e.code==='KeyT'){startTour();return}
 if(!started){if(e.code==='Escape'&&!e.repeat&&$('menu').hidden)openGarage();return}
 if(!e.repeat){if(e.code==='KeyC'&&$('menu').hidden)cameraCycle();if(e.code==='KeyR'&&$('menu').hidden)reset();if(e.code==='KeyP'&&inspection<0&&$('menu').hidden){if(paused)ensureAudio();setPause(!paused)}if(e.code==='Escape'){if(inspection>=0)exitInspection();else $('menu').hidden?openGarage():closeGarage()}}
 if(!paused)keys.add(e.code)
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{clearInput();if(started&&!tour)setPause(true);audio?.mute()});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(started)setPause(true);audio?.mute()}});
for(const b of document.querySelectorAll('[data-key]')){const end=e=>{touches.delete(e.pointerId);if(![...touches.values()].includes(b.dataset.key))b.classList.remove('held')};b.addEventListener('pointerdown',e=>{e.preventDefault();if(paused)return;b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.key);b.classList.add('held')});for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,end);b.addEventListener('contextmenu',e=>e.preventDefault())}
function renderGarage(){$('menuTitle').textContent=started?'Garage & settings':'MIDNIGHT CIRCUIT';$('menuIntro').textContent=started?'Choose a vehicle, weather and graphics. Each car has a different engine voice and handling profile.':'Choose your car and weather. Explore three districts, race or take a cinematic tour.';$('resume').textContent=started?'Resume driving':'Start driving';$('respawn').hidden=!started;const target=$('cars');target.replaceChildren();profiles.forEach((p,i)=>{const b=document.createElement('button');b.className='car'+(state.car===i?' selected':'');b.setAttribute('aria-pressed',String(state.car===i));const color='#'+p.color.toString(16).padStart(6,'0');const roof=i===3?'M28 29L39 12H89L106 29':'M30 29L50 16H79L103 29';b.innerHTML='<svg viewBox="0 0 140 50" aria-hidden="true"><path d="'+roof+'Z" fill="'+color+'"/><path d="M9 32L23 27H112L132 33V41H9Z" fill="'+color+'"/><path d="'+roof+'" fill="none" stroke="#bac8d3" stroke-width="1.5"/><circle cx="34" cy="40" r="9" fill="#12171c" stroke="#83919d" stroke-width="3"/><circle cx="109" cy="40" r="9" fill="#12171c" stroke="#83919d" stroke-width="3"/></svg>'+'<b><span class="swatch" style="background:#'+p.color.toString(16).padStart(6,'0')+'"></span>'+p.name+'</b><small>'+p.type+'</small><small>'+Math.round(p.max*2.237)+' mph · grip '+p.grip.toFixed(1)+'</small>';b.onclick=()=>setCar(i);target.append(b)})}
function openGarage(){if(tour)exitTour();if(inspection>=0)exitInspection();setPause(true);$('menu').hidden=false;renderGarage()}function closeGarage(){document.activeElement?.blur?.();if(tour)exitTour();const first=!started;started=true;$('loading').hidden=true;$('menu').hidden=true;ensureAudio();setPause(false);if(first)toast('WASD or touch to drive · T for city tour')}
$('garage').onclick=openGarage;$('resume').onclick=closeGarage;$('respawn').onclick=()=>{reset();closeGarage()};$('camera').onclick=cameraCycle;$('reset').onclick=reset;$('pause').onclick=()=>{if($('menu').hidden){if(paused)ensureAudio();setPause(!paused)}};
function basePixelRatio(){return quality==='low'?1:quality==='high'?Math.min(devicePixelRatio,2):Math.min(devicePixelRatio,1.4)}
function resize(){if(lookRuntime)lookRuntime.resize();renderer.setPixelRatio(basePixelRatio());renderer.setSize(world.clientWidth,world.clientHeight,false);camera.aspect=world.clientWidth/Math.max(1,world.clientHeight);camera.updateProjectionMatrix()}window.addEventListener('resize',resize);$('quality').value=quality;$('quality').onchange=e=>{quality=e.target.value;resize();save()};resize();
const drops=1400,rainGeo=new THREE.BufferGeometry(),rainPos=new Float32Array(drops*6),rainData=[];
for(let i=0;i<drops;i++)rainData.push([(rand()-.5)*130,rand()*42,(rand()-.5)*130]);
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0x9eafc1,transparent:true,opacity:.37}));rain.frustumCulled=false;scene.add(rain);
function setRain(){raining=weatherMode!=='off';$('weather').value=weatherMode;rain.visible=raining;puddles.visible=raining;save()}
$('weather').onchange=e=>{weatherMode=e.target.value;setRain()};setRain();
$('lookEnabled').checked=enhanced&&!!lookRuntime;$('lookEnabled').disabled=!lookRuntime;$('autoQuality').checked=autoQuality;$('autoQuality').disabled=!lookRuntime;$('compare').disabled=!lookRuntime;
if(lookRuntime){lookRuntime.setEnabled(enhanced);lookRuntime.setAuto(autoQuality)}
$('lookEnabled').onchange=e=>{enhanced=e.target.checked;lookRuntime?.setEnabled(enhanced);save()};
$('autoQuality').onchange=e=>{autoQuality=e.target.checked;lookRuntime?.setAuto(autoQuality);save()};
function rainStep(dt){const amount=rainIntensity;rain.visible=amount>.015&&inspection!==0;puddles.visible=wetness>.05;puddleMat.opacity=.25*Math.max(0,wetness);if(!rain.visible)return;
 const n=Math.max(1,Math.floor((quality==='low'?550:quality==='medium'?950:drops)*amount)),fall=19+amount*15;rain.material.opacity=.22+amount*.27;
 for(let i=0;i<n;i++){const p=rainData[i];p[1]-=fall*dt;p[0]+=(1.3+amount)*dt;if(p[1]<0||p[0]>65){p[1]=42;p[0]=(rand()-.5)*130;p[2]=(rand()-.5)*130}const j=i*6,x=((tour||inspection>0)?camera.position.x:state.x)+p[0],z=((tour||inspection>0)?camera.position.z:state.z)+p[2],len=.48+amount*.85+state.speed*.011;rainPos[j]=x;rainPos[j+1]=p[1];rainPos[j+2]=z;rainPos[j+3]=x-.12;rainPos[j+4]=p[1]+len;rainPos[j+5]=z-.05}rainGeo.setDrawRange(0,n*2);rainGeo.attributes.position.needsUpdate=true}
function syncSound(){$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));$('volume').value=Math.round(volume*100)}
function ensureAudio(){if(!soundOn||!soundTour)return;try{if(!audio){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio unavailable');audio=soundTour.createAudio(C);audio.setVolume(volume)}audio.setEnabled(true)}catch(e){soundOn=false;syncSound();toast('Audio unavailable on this browser')}}
function toggleSound(){soundOn=!soundOn;if(soundOn)ensureAudio();else audio?.setEnabled(false);syncSound();save()}
$('sound').onclick=toggleSound;$('sound').disabled=!soundTour;$('volume').oninput=e=>{volume=clamp(Number(e.target.value)/100,0,1);audio?.setVolume(volume);save()};syncSound();
function startTour(){if(!soundTour||tour||!$('comparison').hidden)return;if(inspection>=0)exitInspection();tour={seconds:0,wasPaused:paused,wasMenu:!$('menu').hidden,wasStarted:started};setPause(true);$('menu').hidden=true;$('loading').hidden=true;document.body.classList.add('touring');$('tourOverlay').hidden=false;$('tourReveal').hidden=true;ensureAudio();camReady=false}
function exitTour(){if(!tour)return;const old=tour;tour=null;document.body.classList.remove('touring');$('tourOverlay').hidden=true;$('tourReveal').hidden=true;camReady=false;camera.far=750;camera.updateProjectionMatrix();$('menu').hidden=!(old.wasMenu||!old.wasStarted);setPause(old.wasPaused||!$('menu').hidden||!old.wasStarted);if(!$('menu').hidden)renderGarage()}
function updateTour(dt){tour.seconds+=document.hidden?0:dt;const view=soundTour.tourSample(tour.seconds);camera.position.set(...view.pos);camera.lookAt(...view.target);if(camera.fov!==62){camera.fov=62;camera.updateProjectionMatrix()}headlight.visible=false;cockpit.visible=false;carBody.group.visible=true;const time=Math.floor(tour.seconds%soundTour.TOUR_DURATION);$('tourTime').textContent=Math.floor(time/60)+':'+String(time%60).padStart(2,'0');$('tourProgress').firstElementChild.style.width=(view.progress*100)+'%'}
$('tourButton').onclick=startTour;$('menuTour').onclick=startTour;$('tourButton').disabled=$('menuTour').disabled=!soundTour;$('tourExit').onclick=exitTour;$('tourHide').onclick=()=>{$('tourOverlay').hidden=true;$('tourReveal').hidden=false};$('tourRevealButton').onclick=()=>{$('tourReveal').hidden=true;$('tourOverlay').hidden=false};
const hit=core.makeCollisionIndex(colliders);
let lastHit=0;
function physics(dt){
 const p=profiles[state.car],gas=active('ArrowUp','KeyW'),brake=active('ArrowDown','KeyS'),hand=active('Space'),steer=Number(active('ArrowLeft','KeyA'))-Number(active('ArrowRight','KeyD'));
 const streetDist=Math.min(Math.abs(state.x-Math.round(state.x/step)*step),Math.abs(state.z-Math.round(state.z/step)*step));
 const onLocal=cityPlan&&cityPlan.sideStreets.some(b=>Math.abs(state.x-b.x)<=b.w/2&&Math.abs(state.z-b.z)<=b.d/2);
 const vehicleHit=(x,z)=>{if(hit(x,z))return true;const reach=Math.max(0,p.l/2-1.1),dx=Math.sin(state.yaw)*reach,dz=Math.cos(state.yaw)*reach;return hit(x+dx,z+dz)||hit(x-dx,z-dz)};
 const result=driveModel.stepDrive(state,p,{gas,brake,hand,steer},dt,{wet:wetness,paved:streetDist<=road/2+1||!!onLocal},vehicleHit);
 if(state.impact>3&&performance.now()-lastHit>850){toast('Impact · drift combo lost');lastHit=performance.now()}
 player.position.set(state.x,0,state.z);player.rotation.y=state.yaw;
 const roll=clamp(-state.latAccel*.006,-.07,.07),pitch=clamp(-state.longAccel*.004,-.055,.055);carBody.group.rotation.z=roll;carBody.group.rotation.x=pitch;
 for(const w of wheelMeshes){if(w.front)w.pivot.rotation.y=state.steering*.35;w.tire.rotation.x+=result.forward*dt/.39;if(w.rim!==w.tire)w.rim.rotation.x=w.tire.rotation.x}
 if(carBody.steeringWheel)carBody.steeringWheel.rotation.z=state.steering*1.25;
}
const desired=new THREE.Vector3(),look=new THREE.Vector3();
function showInspection(i){if(!cityPlan){toast('City inspection unavailable');return}if(inspection<0){inspectionWasPaused=paused;setPause(true)}inspection=i;document.body.classList.add('inspect');$('inspection').hidden=false;$('inspectionName').textContent=i===0?'Top-down city map':cityModule.CITY_VIEWS[i-1].name+' — street view';camReady=false}
function exitInspection(){inspection=-1;document.body.classList.remove('inspect');$('inspection').hidden=true;scene.fog=cityFog;camera.far=750;camera.fov=65;camera.updateProjectionMatrix();camReady=false;setPause(inspectionWasPaused)}
$('cityView').onclick=()=>showInspection(0);$('nextView').onclick=()=>showInspection((inspection+1)%4);$('exitView').onclick=exitInspection;$('saveView').onclick=()=>{if(inspection===0){const c=document.createElement('canvas');c.width=c.height=1200;cityModule.drawCityMap(c.getContext('2d'),cityPlan,1200,1200);const a=document.createElement('a');a.download='midnight-city-map.png';a.href=c.toDataURL('image/png');a.click()}else{renderGame(true);const a=document.createElement('a');a.download='midnight-'+cityModule.CITY_VIEWS[inspection-1].name.toLowerCase().replaceAll(' ','-')+'.png';a.href=renderer.domElement.toDataURL('image/png');a.click()}};
const headlight=new THREE.SpotLight(0xf9e4bf,110,65,.52,.65,1.3);headlight.position.set(0,.9,2.2);headlight.target.position.set(0,.1,24);player.add(headlight,headlight.target);let camReady=false;
// The cockpit rig is player-local. GT uses the actual modeled wheel and dash;
// other vehicles use a compact generic cockpit until their interiors are upgraded.
const cockpit=new THREE.Group(),genericDash=new THREE.Group(),hands=new THREE.Group();player.add(cockpit);cockpit.add(genericDash,hands);
const gloveMat=new THREE.MeshStandardMaterial({color:0x34383e,roughness:.9}),sleeveMat=new THREE.MeshStandardMaterial({color:0x28303a,roughness:.95}),dashMat=new THREE.MeshStandardMaterial({color:0x292f36,roughness:.8}),instrumentMat=new THREE.MeshBasicMaterial({color:0x9fbac9});
const fallbackWheel=new THREE.Group();fallbackWheel.position.set(-.42,1.02,.24);genericDash.add(fallbackWheel);
const wheelRing=new THREE.Mesh(new THREE.TorusGeometry(.16,.027,10,28),gloveMat);fallbackWheel.add(wheelRing);
box(fallbackWheel,dashMat,0,0,0,.26,.05,.045);box(fallbackWheel,dashMat,0,-.075,0,.045,.15,.04);
box(genericDash,dashMat,0,.86,.59,1.42,.22,.45);box(genericDash,instrumentMat,-.42,.98,.34,.24,.065,.025);
box(genericDash,dashMat,0,.63,-.1,.20,.22,.9);
const armGeo=new THREE.CylinderGeometry(.043,.065,1,8),handGeo=new THREE.SphereGeometry(.057,10,8),armAxis=new THREE.Vector3(0,1,0);
const armPairs=[-1,1].map(sign=>{const glove=new THREE.Mesh(handGeo,gloveMat),arm=new THREE.Mesh(armGeo,sleeveMat),cuff=new THREE.Mesh(new THREE.CylinderGeometry(.048,.048,.06,8),gloveMat);hands.add(glove,arm,cuff);return{sign,glove,arm,cuff}});
function animateCockpit(){
 if(inspection>=0||state.mode!==2){cockpit.visible=false;return}
 const detailed=!!carBody.steeringWheel;cockpit.scale.set(...(carBody.cabinScale||[1,1,1]));cockpit.rotation.x=carBody.group.rotation.x;cockpit.rotation.z=carBody.group.rotation.z;genericDash.visible=!detailed;cockpit.visible=inspection<0&&state.mode===2;const angle=state.steering*1.25;
 fallbackWheel.rotation.z=angle;
 for(const o of armPairs){const a=(o.sign<0?Math.PI*.91:Math.PI*.09)+angle;const target=new THREE.Vector3(-.42+Math.cos(a)*.158,1.02+Math.sin(a)*.158,.212),elbow=new THREE.Vector3(-.42+o.sign*.22,.79,-.24);
 o.glove.position.copy(target);o.glove.scale.set(1.05,.87,1.26);o.glove.rotation.z=a;const delta=target.clone().sub(elbow);o.arm.position.copy(elbow).addScaledVector(delta,.5);o.arm.scale.set(1,delta.length(),1);o.arm.quaternion.setFromUnitVectors(armAxis,delta.clone().normalize());o.cuff.position.copy(target).addScaledVector(delta,-.10);o.cuff.quaternion.copy(o.arm.quaternion)}
}
let moviePhase=0,lookSmooth=new THREE.Vector3(),lastCameraMode=-1;
function updateCamera(dt){
 animateCockpit();
 if(inspection>=0){headlight.visible=false;scene.fog=inspection===0?null:cityFog;camera.far=inspection===0?3200:750;camera.fov=inspection===0?53:65;camera.updateProjectionMatrix();if(inspection===0){camera.position.set(0,Math.max(1450,1450/camera.aspect),.01);camera.lookAt(0,0,0)}else{const v=cityModule.CITY_VIEWS[inspection-1];camera.position.set(...v.eye);camera.lookAt(...v.target)}carBody.group.visible=true;return}
 headlight.visible=quality!=='low';const sx=Math.sin(state.yaw),cz=Math.cos(state.yaw),ratio=clamp(state.speed/profiles[state.car].max,0,1);let fov=65,instant=false;
 if(state.mode===0){let back=7.7+ratio*3;desired.set(state.x-sx*back,3.25+ratio*.85,state.z-cz*back);look.set(state.x+sx*(4+ratio*9),1.3,state.z+cz*(4+ratio*9));fov=64+ratio*12}
 else if(state.mode===1){desired.set(state.x+sx*1.35,profiles[state.car].h*.78+.25,state.z+cz*1.35);look.set(state.x+sx*35,1.15,state.z+cz*35);fov=70+ratio*8;instant=true}
 else if(state.mode===2){const [cx,cy,czz]=carBody.cabinScale||[1,1,1];desired.set(state.x-sx*.35*czz-cz*.42*cx,1.19*cy,state.z-cz*.35*czz+sx*.42*cx);look.set(state.x+sx*18-cz*.42*cx,1.10*cy,state.z+cz*18+sx*.42*cx);fov=79;instant=true}
 else{moviePhase+=dt*.30;const side=7.5+Math.sin(moviePhase)*3.5,back=12+ratio*5;desired.set(state.x-sx*back+cz*side,5.0+Math.sin(moviePhase*.8)*1.1,state.z-cz*back-sx*side);look.set(state.x+sx*4,1.2,state.z+cz*4);fov=58+ratio*8}
 if(state.mode===0||state.mode===3){for(let i=1;i<=16;i++){const t=i/16;if(hit(state.x+(desired.x-state.x)*t,state.z+(desired.z-state.z)*t)){const safe=Math.max(.10,(i-1)/16);desired.x=state.x+(desired.x-state.x)*safe;desired.z=state.z+(desired.z-state.z)*safe;break}}}
 if(!camReady||instant||lastCameraMode!==state.mode){camera.position.copy(desired);lookSmooth.copy(look);camReady=true}else{const k=1-Math.exp(-(state.mode===3?3.2:8)*dt);camera.position.lerp(desired,k);lookSmooth.lerp(look,k)}
 camera.lookAt(lookSmooth);if(Math.abs(camera.fov-fov)>.05){camera.fov=instant?fov:camera.fov+(fov-camera.fov)*(1-Math.exp(-7*dt));camera.updateProjectionMatrix()}lastCameraMode=state.mode;
 carBody.group.visible=state.mode!==2||!!carBody.steeringWheel;
}
const mc=$('map'),ctx=mc.getContext('2d'),mapBase=document.createElement('canvas');mapBase.width=mapBase.height=180;if(cityPlan)cityModule.drawCityMap(mapBase.getContext('2d'),cityPlan,180,180);function mapPoint(x,z){return [(x+630)/1260*180,(z+630)/1260*180]}
function drawMap(){if(cityPlan){ctx.drawImage(mapBase,0,0)}else{ctx.fillStyle='#15202a';ctx.fillRect(0,0,180,180);ctx.fillStyle='#34483d';ctx.fillRect(0,0,73,180);ctx.fillStyle='#4b3f38';ctx.fillRect(73,107,107,73);ctx.strokeStyle='#79828b';ctx.lineWidth=2.5;for(let p=-600;p<=600;p+=120){let [x,y]=mapPoint(p,p);ctx.beginPath();ctx.moveTo(x,2);ctx.lineTo(x,178);ctx.moveTo(2,y);ctx.lineTo(178,y);ctx.stroke()}}for(const fn of mapHooks)fn(ctx,mapPoint);const [x,y]=mapPoint(state.x,state.z);ctx.save();ctx.translate(x,y);ctx.rotate(-state.yaw);ctx.fillStyle='#f5d59c';ctx.beginPath();ctx.moveTo(0,6);ctx.lineTo(-4,-4);ctx.lineTo(4,-4);ctx.closePath();ctx.fill();ctx.restore();ctx.strokeStyle='#aebbc7';ctx.strokeRect(.5,.5,179,179)}
function updateHud(){$('weatherRead').textContent=rainIntensity<.05?'Dry / '+Math.round(wetness*100)+'% wet road':(rainIntensity>.75?'Heavy rain':rainIntensity>.4?'Moderate rain':'Light rain')+' · '+Math.round(wetness*100)+'% wet';const p=profiles[state.car];$('mph').textContent=Math.round(state.speed*2.237);$('meter').firstElementChild.style.width=clamp(state.speed/p.max*100,0,100)+'%';const f=state.vx*Math.sin(state.yaw)+state.vz*Math.cos(state.yaw);$('gear').textContent=Math.abs(f)<.6?'N':f<0?'R':'D'+clamp(Math.floor(f/p.max*6)+1,1,6);$('district').textContent=districtAt(state.x,state.z);$('drift').textContent='DRIFT '+Math.floor(state.drift);const pct=clamp(state.speed/p.max,0,1);$('dialArc').setAttribute('stroke-dasharray',(pct*100)+' 100');$('needle').setAttribute('transform','rotate('+pct*180+' 75 78)');$('combo').textContent=state.driftChain>0?'+'+Math.floor(state.driftChain)+' ×'+state.driftMultiplier+' · '+Math.round(Math.abs(state.slipAngle)*180/Math.PI)+'°':'';if(audio){const listener=tour?{...state,x:camera.position.x,z:camera.position.z,yaw:Math.atan2(-Math.sin(camera.rotation.y),-Math.cos(camera.rotation.y)),speed:0,vx:0,vz:0}:state;audio.tick(listener,p,rainIntensity,api.getTraffic?.()||[],soundOn&&!document.hidden&&!!(tour||started&&!paused&&!benchmark),!!tour)}}
setCar(state.car);player.position.set(state.x,0,state.z);updateCamera(.016);
const api={THREE,scene,state,profiles,makeCar,toast,frameHooks,mapHooks,resetHooks,paused:()=>paused,resumeDrive:()=>{document.activeElement?.blur?.();ensureAudio();setPause(false);camReady=false},formatRaceTime:core.formatRaceTime,resetDynamics:()=>driveModel.resetDynamics(state),hit,box,materials,limit};
import('./midnight-circuit-events.js?v=6.2').then(m=>m.install(api)).catch(e=>console.warn('Event module unavailable; free drive still works',e));
let benchmark=null,benchImages=null,benchOriginal=null;
function renderGame(full=false){const desiredRatio=basePixelRatio()*(quality==='low'&&enhanced&&lookRuntime?.enabled&&!full?lookRuntime.scale:1);if(Math.abs(renderer.getPixelRatio()-desiredRatio)>.001)renderer.setPixelRatio(desiredRatio);renderer.info.reset();if(lookRuntime){try{lookRuntime.render(camera,full);return}catch(e){console.warn('Enhanced render failed; reverting to standard graphics',e);lookRuntime.setEnabled(false);lookRuntime=null;enhanced=false;$('lookEnabled').checked=false;$('lookEnabled').disabled=$('autoQuality').disabled=$('compare').disabled=true;if(benchmark){benchmark=null;benchOriginal=null;$('benchStatus').textContent='Enhanced rendering unavailable on this device.'}renderer.setRenderTarget(null);save()}}try{renderer.render(scene,camera)}catch(e){console.error(e);setPause(true);$('loading').hidden=false;$('loadText').textContent='Rendering failed. Reload the game to retry.';$('start').hidden=false;$('start').textContent='Reload game';$('start').onclick=()=>location.reload();fatalRender=true}}
function beginBenchmark(){
 if(!lookRuntime)return;benchOriginal={enabled:enhanced,auto:autoQuality,weather:weatherMode,quality,paused};setPause(true);$('menu').hidden=true;$('comparison').hidden=false;$('saveComparison').disabled=true;
 $('beforeImage').removeAttribute('src');$('afterImage').removeAttribute('src');$('beforeFps').textContent=$('afterFps').textContent='—';$('benchDetail').textContent='Same camera, weather, geometry and resolution. Before disables new atmosphere and postprocessing; after enables them.';
 // Freeze the player and city simulation; take both images at the identical viewpoint.
 updateCamera(.016);benchmark={stage:0,start:performance.now(),frames:0,sampleStart:0,position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov,width:world.clientWidth,height:world.clientHeight,results:[],rain:rainIntensity,wet:wetness};
 benchImages=null;lookRuntime.setAuto(false);lookRuntime.setEnabled(false);$('benchStatus').textContent='Before: warming up…';
}
function restoreBenchmark(){if(!benchOriginal)return;lookRuntime.setEnabled(benchOriginal.enabled);lookRuntime.setAuto(benchOriginal.auto);benchOriginal=null;camReady=false}
function closeBenchmark(){benchmark=null;restoreBenchmark();$('comparison').hidden=true;$('menu').hidden=false;setPause(true)}
function captureBench(now){
 const b=benchmark;if(!b)return;
 if(document.hidden||world.clientWidth!==b.width||world.clientHeight!==b.height){benchmark=null;restoreBenchmark();$('benchStatus').textContent='Measurement interrupted. Close and retry without resizing or switching apps.';return}
 const elapsed=now-b.start;if(elapsed<1000)return;
 if(!b.sampleStart){b.sampleStart=now;b.frames=0;$('benchStatus').textContent=(b.stage?'After':'Before')+': measuring frame rate…';return}
 b.frames++;if(now-b.sampleStart<3000)return;
 const fps=b.frames*1000/(now-b.sampleStart),img=renderer.domElement.toDataURL('image/png'),name=b.stage?'after':'before';$(name+'Image').src=img;$(name+'Fps').textContent=fps.toFixed(1)+' FPS';b.results.push({fps,img});
 if(b.stage===0){b.stage=1;b.start=now;b.sampleStart=0;b.frames=0;lookRuntime.setEnabled(true);$('benchStatus').textContent='After: warming up…';return}
 benchImages=b.results;benchmark=null;restoreBenchmark();$('benchStatus').textContent='Comparison complete';$('benchDetail').textContent='Measured on this device · '+b.width+'×'+b.height+' CSS pixels · '+quality+' graphics · fixed render scale · 3-second sample per mode. '+(b.results[1].fps>=50?'50 FPS target met.':'Below 50 FPS at these settings; adaptive quality may improve performance.');$('saveComparison').disabled=false;
}
$('compare').onclick=beginBenchmark;$('closeCompare').onclick=closeBenchmark;
$('saveComparison').onclick=async()=>{if(!benchImages)return;const load=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});try{const [a,b]=await Promise.all(benchImages.map(x=>load(x.img))),c=document.createElement('canvas');c.width=a.width+b.width;c.height=Math.max(a.height,b.height)+60;const x=c.getContext('2d');x.fillStyle='#131c26';x.fillRect(0,0,c.width,c.height);x.drawImage(a,0,60);x.drawImage(b,a.width,60);x.font='24px system-ui';x.fillStyle='#f0e6d5';x.fillText('Before · '+benchImages[0].fps.toFixed(1)+' FPS',16,38);x.fillText('After · '+benchImages[1].fps.toFixed(1)+' FPS',a.width+16,38);const link=document.createElement('a');link.download='midnight-wave5-comparison.png';link.href=c.toDataURL('image/png');link.click()}catch(e){toast('Could not save comparison')}};
let fatalRender=false,prev=performance.now(),accum=0,hud=0,fpsFrames=0,fpsStart=prev;const fixed=1/driveModel.PHYSICS_HZ;
function frame(now){
 if(fatalRender)return;requestAnimationFrame(frame);const dt=document.hidden?0:Math.min(.12,Math.max(0,(now-prev)/1000));prev=now;
 if(++fpsFrames&&now-fpsStart>=1000){const fps=Math.round(fpsFrames*1000/(now-fpsStart));$('fps').textContent=fps+' FPS · '+renderer.info.render.calls+' draws'+(lookRuntime&&enhanced?' · '+Math.round(lookRuntime.scale*100)+'%':'');if(!benchmark&&(!paused||tour)&&!document.hidden)lookRuntime?.reportFps(fps);fpsFrames=0;fpsStart=now}
 if(started&&!paused&&!benchmark&&!tour){accum+=dt;while(accum>=fixed){physics(fixed);for(const fn of frameHooks)fn(fixed);player.position.set(state.x,0,state.z);player.rotation.y=state.yaw;accum-=fixed}}else accum=0;
 if(!benchmark){if(cityRuntime)cityRuntime.step(dt,tour?{x:camera.position.x,z:camera.position.z}:inspection>0?{x:cityModule.CITY_VIEWS[inspection-1].eye[0],z:cityModule.CITY_VIEWS[inspection-1].eye[2]}:state,quality);if(tour){if(!document.hidden)api.stepTourTraffic?.(dt);updateTour(dt)}else updateCamera(dt)}
 else{camera.position.copy(benchmark.position);camera.quaternion.copy(benchmark.quaternion);camera.fov=benchmark.fov;camera.updateProjectionMatrix()}
 if(lookRuntime){const w=lookRuntime.tick(dt,weatherMode,state,camera,profiles[state.car],quality,inspection===0,!!benchmark);rainIntensity=benchmark?benchmark.rain:w.rain;wetness=benchmark?benchmark.wet:w.wet}
 else{rainIntensity=weatherMode==='off'?0:weatherMode==='light'?.28:weatherMode==='heavy'?1:.55;wetness+=(rainIntensity-wetness)*(1-Math.exp(-dt*.1))}
 if(!benchmark)rainStep(dt);
 if((hud+=dt)>.08){hud=0;updateHud();drawMap()}renderGame(!!benchmark);if(benchmark)captureBench(now)
}
requestAnimationFrame(frame);$('loading').hidden=true;openGarage();
}
