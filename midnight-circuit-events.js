// Midnight Circuit — Wave 3: time trials, AI traffic, records.
export function install(api){
 const {THREE,scene,state,profiles,makeCar,toast,frameHooks,mapHooks,resetHooks}=api;
 const $=id=>document.getElementById(id),limit=600;
 const routeDefs=[
  {name:'Downtown Dash',route:[[0,-120],[120,-120],[120,120],[0,120],[0,-240]]},
  {name:'Harbor Run',route:[[0,120],[0,360],[240,360],[240,120],[120,120],[120,-240],[0,-240]]},
  {name:'Westside Loop',route:[[-120,-240],[-360,-240],[-360,0],[-240,0],[-240,-120],[0,-120],[0,-240]]}
 ];
 const key='k2-midnight-records-v1';let records={};try{records=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
 let routeIndex=0,mode='idle',target=0,elapsed=0,countdown=0,finish=0,place=0;
 const rivals=[];for(let i=0;i<2;i++){const p={...profiles[i+1],color:[0x777e8c,0x9b795c][i]};const car=makeCar(p).group;car.visible=false;scene.add(car);rivals.push({car,index:0,x:0,z:0,speed:0,yaw:0,finished:false})}
 const group=new THREE.Group(),gateMat=new THREE.MeshBasicMaterial({color:0xd8bc86,transparent:true,opacity:.92}),ring=new THREE.Mesh(new THREE.TorusGeometry(5.6,.25,8,36),gateMat);
 ring.position.y=5.65;group.add(ring);const base=new THREE.Mesh(new THREE.CylinderGeometry(5.6,5.6,.05,36,1,true),new THREE.MeshBasicMaterial({color:0xd8bc86,transparent:true,opacity:.32,side:THREE.DoubleSide}));base.position.y=.08;group.add(base);group.visible=false;scene.add(group);
 const select=document.createElement('select');select.id='raceRoute';select.setAttribute('aria-label','Race route');for(let i=0;i<routeDefs.length;i++){const o=document.createElement('option');o.value=String(i);o.textContent=routeDefs[i].name;select.append(o)}$('race').insertBefore(select,$('raceStatus'));select.style.maxWidth='100%';select.style.marginTop='5px';
 const rivalLabel=document.createElement('label');rivalLabel.style.cssText='display:flex;align-items:center;gap:5px;margin:5px 0;font-size:11px';const rivalCheck=document.createElement('input');rivalCheck.type='checkbox';rivalLabel.append(rivalCheck,document.createTextNode('Pace rivals (non-contact)'));$('race').append(rivalLabel);
 const stop=document.createElement('button');stop.textContent='Cancel / free drive';stop.style.fontSize='11px';$('race').append(stop);
 const fmt=api.formatRaceTime|| (s=>s.toFixed(2)+'s');
 const recordKey=()=>routeIndex+':'+state.car;
 function distance(def){let x=0,z=-240,n=0;for(const [a,b] of def.route){n+=Math.hypot(a-x,b-z);x=a;z=b}return n}
 function medal(t,def){const d=distance(def);return t<=d/25?'Gold':t<=d/18?'Silver':t<=d/12?'Bronze':'Completed'}
 function resetRivals(){for(let i=0;i<rivals.length;i++){const r=rivals[i];r.index=0;r.x=routeIndex===2?0:(i===0?-4:4);r.z=routeIndex===2?(i===0?-244:-236):-240;r.speed=0;r.yaw=routeIndex===2?-Math.PI/2:0;r.finished=false;r.car.visible=rivalCheck.checked;r.car.position.set(r.x,0,r.z);r.car.rotation.y=r.yaw}}
 function hideRivals(){for(const r of rivals)r.car.visible=false}
 function advanceRivals(dt){if(!rivalCheck.checked)return;const route=routeDefs[routeIndex].route;for(let i=0;i<rivals.length;i++){const r=rivals[i];if(r.finished)continue;const [x,z]=route[r.index],dx=x-r.x,dz=z-r.z,d=Math.hypot(dx,dz),max=23+i*5;r.speed=Math.min(max,r.speed+7*dt);let dist=Math.min(d,r.speed*dt);if(d>.001){r.x+=dx/d*dist;r.z+=dz/d*dist;r.yaw=Math.atan2(dx,dz)}if(d-dist<.01){r.index++;if(r.index>=route.length){r.finished=true;r.car.visible=false}else r.speed=Math.min(r.speed,9)}r.car.position.set(r.x,0,r.z);r.car.rotation.y=r.yaw}}
 function showGate(){if(mode!=='racing'){group.visible=false;return}const route=routeDefs[routeIndex].route,[x,z]=route[target];group.position.set(x,0,z);const prev=target===0?[0,-240]:route[target-1];group.rotation.y=Math.atan2(x-prev[0],z-prev[1]);group.visible=true}
 function update(){const def=routeDefs[routeIndex],best=records[recordKey()];$('raceTitle').textContent=def.name;$('raceBest').textContent='Best ('+profiles[state.car].name+'): '+(Number.isFinite(best)?fmt(best)+' · '+medal(best,def):'—');
 $('raceStatus').textContent=mode==='countdown'?'Start in '+Math.ceil(countdown):mode==='racing'?'Checkpoint '+(target+1)+' / '+def.route.length+' · '+fmt(elapsed):mode==='finished'?'Finished · '+fmt(finish)+' · '+medal(finish,def)+(place?' · Place '+place+'/3':''):'Choose an event, then press Start trial.';
 $('raceButton').textContent=mode==='racing'||mode==='countdown'?'Restart race':mode==='idle'&&!$('race').style.display.includes('block')?'Race':'Start trial';select.disabled=mode==='racing'||mode==='countdown';rivalCheck.disabled=select.disabled}
 function cancel(){mode='idle';group.visible=false;hideRivals();$('race').style.display='none';update()}
 function start(){api.resumeDrive?.();target=0;elapsed=0;countdown=3;place=0;mode='countdown';resetRivals();state.x=0;state.z=-240;state.yaw=routeIndex===2?-Math.PI/2:0;state.vx=state.vz=state.speed=0;state.drift=0;api.resetDynamics?.();group.visible=false;update();toast('Get ready')}
 $('raceButton').disabled=false;$('raceButton').onclick=()=>{if($('race').style.display!=='block'){$('race').style.display='block';update()}else start()};select.onchange=()=>{routeIndex=Number(select.value);mode='idle';group.visible=false;hideRivals();update()};stop.onclick=cancel;
 resetHooks.push(cancel);
 let uiTime=0;
 frameHooks.push(dt=>{
  if(mode==='countdown'){state.x=0;state.z=-240;state.yaw=routeIndex===2?-Math.PI/2:0;state.vx=state.vz=state.speed=0;api.resetDynamics?.();countdown-=dt;if(countdown<=0){mode='racing';showGate();toast('GO!')}}
  else if(mode==='racing'){elapsed+=dt;advanceRivals(dt);const [x,z]=routeDefs[routeIndex].route[target];if(Math.hypot(state.x-x,state.z-z)<10){target++;if(target>=routeDefs[routeIndex].route.length){finish=elapsed;place=rivalCheck.checked?1+rivals.filter(r=>r.finished).length:0;mode='finished';group.visible=false;hideRivals();const k=recordKey();if(!Number.isFinite(records[k])||finish<records[k]){records[k]=finish;try{localStorage.setItem(key,JSON.stringify(records))}catch{}toast('New personal best! '+fmt(finish))}else toast('Trial complete! '+fmt(finish));update()}else{showGate();toast('Checkpoint '+target+' cleared')}}}
  if((uiTime+=dt)>.10){uiTime=0;if($('race').style.display==='block')update()}
 });
 mapHooks.push((ctx,point)=>{if(mode!=='racing'&&mode!=='countdown')return;const r=routeDefs[routeIndex].route;ctx.strokeStyle='#d3b783';ctx.lineWidth=1.3;ctx.beginPath();const origin=point(0,-240);ctx.moveTo(...origin);for(const [x,z] of r)ctx.lineTo(...point(x,z));ctx.stroke();r.forEach(([x,z],i)=>{const [a,b]=point(x,z);ctx.fillStyle=i<target?'#8b9b87':i===target?'#ffdf9e':'#93816c';ctx.beginPath();ctx.arc(a,b,i===target?4:2.4,0,Math.PI*2);ctx.fill()})});
 // Traffic follows road rectangles in the right-hand lane; no external models.
 const roads=[[-480,-360,-120,0],[-240,240,120,480],[0,-480,480,-120],[240,0,480,480],[-360,-120,-120,240],[-120,-240,240,120]];
 // Clockwise routes offset to the actual right-hand travel lane, with rounded intersections.
 function laneLoop([l,t,r,b]){const corners=[[l+4,t+4],[r-4,t+4],[r-4,b-4],[l+4,b-4]],path=[];
 for(let i=0;i<4;i++){const p=corners[(i+3)%4],c=corners[i],n=corners[(i+1)%4],d1=Math.hypot(c[0]-p[0],c[1]-p[1]),d2=Math.hypot(n[0]-c[0],n[1]-c[1]),a=[c[0]+(p[0]-c[0])*6/d1,c[1]+(p[1]-c[1])*6/d1],b=[c[0]+(n[0]-c[0])*6/d2,c[1]+(n[1]-c[1])*6/d2];for(let j=0;j<=4;j++){const u=j/4,v=1-u;path.push([v*v*a[0]+2*v*u*c[0]+u*u*b[0],v*v*a[1]+2*v*u*c[1]+u*u*b[1]])}}return path}
 const routes=roads.map(laneLoop);
 const traffic=[];
 for(let i=0;i<12;i++){const path=routes[i%routes.length],seg=(Math.floor(i/2)%4)*5+4,a=path[seg],b=path[(seg+1)%path.length],t=.25+(i%2)*.48,p={...profiles[i%4],color:[0x788897,0x5c6159,0x92715a,0x9e9b90,0x684c4d][i%5]};const car=makeCar(p).group;scene.add(car);traffic.push({car,path,seg,x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,speed:11+i%5*2,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])});car.position.set(traffic[i].x,0,traffic[i].z);car.rotation.y=traffic[i].yaw}
 api.getTraffic=()=>traffic.map(v=>({x:v.x,z:v.z,vx:Math.sin(v.yaw)*v.speed,vz:Math.cos(v.yaw)*v.speed}));
 let last=0;
 function stepTraffic(dt,collide=true){last=Math.max(0,last-dt);for(const v of traffic){let travel=v.speed*dt;for(let i=0;i<20&&travel>1e-6;i++){const b=v.path[(v.seg+1)%v.path.length],dx=b[0]-v.x,dz=b[1]-v.z,d=Math.hypot(dx,dz);if(d>1e-6)v.yaw=Math.atan2(dx,dz);if(d<=travel){v.x=b[0];v.z=b[1];v.seg=(v.seg+1)%v.path.length;travel-=d}else{v.x+=dx/d*travel;v.z+=dz/d*travel;travel=0}}v.car.position.set(v.x,0,v.z);v.car.rotation.y=v.yaw;
 const px=state.x-v.x,pz=state.z-v.z,pd=Math.hypot(px,pz);if(collide&&pd<3&&pd>.01&&mode!=='countdown'){const nx=v.x+px/pd*3.1,nz=v.z+pz/pd*3.1;if(!api.hit(nx,nz)){state.x=nx;state.z=nz}state.vx*=.45;state.vz*=.45;state.speed=Math.hypot(state.vx,state.vz);state.driftChain=0;state.driftTime=0;state.driftMultiplier=1;state.driftGrace=0;if(last===0){toast('Traffic collision');last=1.5}}}} 
 api.stepTourTraffic=dt=>stepTraffic(dt,false);
 frameHooks.push(dt=>stepTraffic(dt,true));
 mapHooks.push((ctx,point)=>{ctx.fillStyle='#b3bec8';for(const v of traffic){const [x,y]=point(v.x,v.z);ctx.fillRect(x-1,y-1,2,2)}});
 update();
}
