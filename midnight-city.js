// Midnight Circuit: deterministic 12-kit city, shared by game and inspection tools.
export const CITY_KITS=[
 {id:'glass-tower',district:'Downtown',w:30,d:32,h:79,wall:0x40576b,window:0xb7c9d5,style:'glass'},
 {id:'art-deco',district:'Downtown',w:31,d:28,h:61,wall:0x77716a,window:0xe1bf8e,style:'deco'},
 {id:'office-slab',district:'Downtown',w:30,d:33,h:45,wall:0x56616d,window:0xaac0d0,style:'office'},
 {id:'hotel',district:'Downtown',w:31,d:30,h:33,wall:0x665c55,window:0xe7c79e,style:'hotel'},
 {id:'retail',district:'Downtown',w:29,d:30,h:12,wall:0x76685b,window:0xe7d0ac,style:'retail'},
 {id:'warehouse',district:'Industrial Harbor',w:34,d:65,h:12,wall:0x62686c,window:0xa6b3b9,style:'warehouse'},
 {id:'factory',district:'Industrial Harbor',w:32,d:36,h:20,wall:0x65584d,window:0xe1b68b,style:'factory'},
 {id:'container-depot',district:'Industrial Harbor',w:31,d:29,h:6,wall:0x8b6652,window:0x8f9ca5,style:'depot'},
 {id:'loft',district:'Industrial Harbor',w:28,d:30,h:29,wall:0x766052,window:0xd5b79b,style:'loft'},
 {id:'townhouse',district:'Westside',w:23,d:26,h:10,wall:0x736a61,window:0xe7c7a0,style:'house'},
 {id:'apartment',district:'Westside',w:30,d:28,h:18,wall:0x69716c,window:0xcac8ac,style:'apartment'},
 {id:'corner-market',district:'Westside',w:27,d:25,h:8,wall:0x847668,window:0xe8cbaa,style:'market'}
];
export const CITY_COLORS={road:0x343d45,sideRoad:0x3b4349,sidewalk:0x676e73,white:0xc4c9c9,center:0xb7a689,curb:0x899096,metal:0x555e66,lamp:0xffdba5,grass:0x35473f,tree:0x3c5645,trunk:0x59493c,water:0x385665,foam:0xc0dce0,concrete:0x777e83,rail:0x9da8ad,sign:0xe4cfaa,door:0x354550,roof:0x3a4249,containerA:0x855b48,containerB:0x526d7a,containerC:0x837f60,signalRed:0xc15b4a,signalGreen:0x8ab49b};
export const CITY_VIEWS=[
 {name:'Downtown',eye:[-5,3,-278],target:[6,12,-190]},
 {name:'Industrial Harbor',eye:[480,4.3,300],target:[574,7,300]},
 {name:'Westside',eye:[-361,3,-144],target:[-346,7,-75]}
];
export const DISTRICT=(x,z)=>x<-120?'Westside':z>120?'Industrial Harbor':'Downtown';
export function makeCityPlan(){
 const boxes=[],buildings=[],colliders=[],trees=[],signs=[],walkers=[],water=[],bridges=[],sideStreets=[];
 let seed=17319;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const put=(m,x,y,z,w,h,d,a=0)=>boxes.push({m,x,y,z,w,h,d,a});
 const solid=(m,x,y,z,w,h,d,a=0)=>{put(m,x,y,z,w,h,d,a);colliders.push({x,z,w:w/2,d:d/2})};
 const names=['Morrow Market','Sable Motors','Juniper Books','Harbor & Finch','Northline Hotel','Cinder Works','Atlas Supply','Alder Bakery','Cobalt Records','Bramble Goods','Westgate Deli','Meridian Exchange'];
 function building(kit,x,z,w=kit.w,d=kit.d,h=kit.h){
   buildings.push({kit:kit.id,x,z,w,d,h});colliders.push({x,z,w:w/2,d:d/2});
   put('facade:'+kit.id,x,h/2+.16,z,w,h,d);
   put('roof',x,h+.35,z,w*.97,.4,d*.97);
   if(kit.style==='deco'){put('facade:'+kit.id,x,h+3.8,z,w*.63,7,d*.68);put('metal',x,h+8.5,z,.45,3,.45)}
   if(kit.style==='glass'){put('facade:'+kit.id,x,h+2.4,z,w*.65,4,d*.65);put('metal',x,h+5,z,4,.6,5)}
   if(kit.style==='factory'){put('concrete',x+w*.3,h+4,z-d*.25,2.8,8,2.8)}
   if(kit.style==='house'){put('roof',x,h+.9,z,w*.88,1.4,d*.96)}
   if(kit.style==='warehouse'){for(let i=-1;i<=1;i++)put('door',x+i*8,2.3,z-d/2-.035,6.3,4.4,.07)}
   if(kit.style==='depot'){for(let i=-1;i<=1;i++)put(['containerA','containerB','containerC'][i+1],x+i*9,h+1.5,z,8,2.8,d*.75)}
   if(['retail','hotel','market','loft','warehouse','factory'].includes(kit.style)){
     const sgn={text:names[Math.floor(rnd()*names.length)],x,y:4.6,z:z-d/2-.12,w:Math.min(11,w*.7),h:1.6,ry:Math.PI};
     signs.push(sgn);put('door',x,1.5,z-d/2-.07,3.0,2.8,.10);
     if(kit.style!=='warehouse'&&kit.style!=='factory')put('metal',x,3.65,z-d/2-.85,Math.min(w*.84,15),.17,1.7);
   }
 }
 const steps=120,limit=600;
 for(let x=-limit;x<=limit;x+=steps){
   put('road',x,-.04,0,24,.08,1224);put('road',0,-.035,x,1224,.07,24);
   for(let z=-limit;z<limit;z+=steps){
    for(const offset of [-10.5,10.5]){put('white',x+offset,.021,z+60,.11,.012,90);put('white',z+60,.022,x+offset,90,.012,.11)}
    for(let j=22;j<102;j+=12){put('center',x,.023,z+j,.14,.012,5);put('center',z+j,.024,x,5,.012,.14)}
   }
 }
 for(let x=-480;x<=480;x+=120)for(let z=-480;z<=480;z+=120){
   for(const side of [-1,1]){
     for(let i=-9;i<=9;i+=3){put('white',x+i,.027,z+side*15,1.5,.016,3.2);put('white',x+side*15,.028,z+i,3.2,.016,1.5)}
     put('white',x+side*4.6,.029,z+side*19,9.1,.016,.19);put('white',x+side*19,.030,z-side*4.6,.19,.016,9.1)
     put('metal',x+side*15.2,2.1,z+side*15.2,.15,4.2,.15);
     put('metal',x+side*15.2,4.35,z+side*15.2,.52,.9,.35);
     put('signalRed',x+side*15.2,4.58,z+side*15.2-.19,.20,.17,.045);
     put('signalGreen',x+side*15.2,4.13,z+side*15.2+.19,.20,.17,.045)
   }
 }
 for(let gx=-600;gx<600;gx+=120)for(let gz=-600;gz<600;gz+=120){
   let x=gx+60,z=gz+60,area=DISTRICT(x,z),canal=gz===240&&gx>=120;
   if(canal){
     for(const s of [-1,1]){put('sidewalk',x,.06,z+s*29,94,.12,36);building(CITY_KITS[s<0?7:8],x,z+s*32,32,22,s<0?6:18);solid('rail',x,.62,z+s*12,94,1.24,.23)}
     const w={x,z,w:96,d:24};water.push(w);put('water',x,.018,z,96,.025,24);colliders.push({x,z,w:48,d:12});
     continue;
   }
   put('sidewalk',x,.045,z,94,.09,94);
   // Local north/south street through every other block, joined to the main grid.
   const local=area!=='Industrial Harbor'&&((gx/120+gz/120)%2===0);
   if(local){put('sideRoad',x,.102,z,9,.025,96);sideStreets.push({x,z,w:9,d:120});for(let i=-42;i<=42;i+=14)put('center',x,.124,z+i,.10,.012,4);for(const s of [-1,1])put('curb',x+s*4.65,.13,z,.23,.15,94)}
   const pool=area==='Downtown'?[0,1,2,3,4]:area==='Westside'?[9,10,11]:[5,6,7,8];
   if(area==='Industrial Harbor'&&rnd()<.40){building(CITY_KITS[5],x-20,z,34,65,12);for(let i=-2;i<=2;i++)put(['containerA','containerB','containerC'][(i+3)%3],x+22,1.4,z+i*14,15,2.8,5);colliders.push({x:x+22,z,w:8,d:31})}
   else for(const dx of [-25,25])for(const dz of [-25,25]){let kit=CITY_KITS[pool[Math.floor(rnd()*pool.length)]],w=Math.min(33,kit.w),d=Math.min(34,kit.d),h=kit.h*(.84+rnd()*.31);building(kit,x+dx,z+dz,w,d,h)}
   for(const sx of [-1,1])for(const sz of [-1,1]){
     const tx=x+sx*43,tz=z+sz*43;trees.push({x:tx,z:tz,h:4.1+rnd()*2.1});put('grass',tx,.11,tz,3.2,.12,3.2);
   }
   for(const s of [-1,1]){const lx=x+s*45;put('metal',lx,3.7,z,.16,7.4,.16);put('metal',lx-s*.9,7.35,z,1.9,.16,.18);put('lamp',lx-s*1.7,7.25,z,.65,.18,.45);put('metal',x,3.7,z+s*45,.16,7.4,.16);put('lamp',x,7.35,z+s*44, .55,.18,1.1)}
   if((gx/120+gz/120)%2===0){walkers.push({x:x-45,z:z-35,axis:'z',length:70,phase:rnd()*2,dir:rnd()<.5?-1:1});walkers.push({x:x-35,z:z+45,axis:'x',length:70,phase:rnd()*2,dir:rnd()<.5?-1:1})}
 }
 // Flat, driveable bridge decks preserve the original race elevation and road network.
 for(const x of [120,240,360,480,600]){bridges.push({x,z:300});put('road',x,.008,300,24,.016,24);for(const s of [-1,1]){const xx=x+s*12.1;solid('rail',xx,.69,300,.25,1.38,24);for(let j=-10;j<=10;j+=5)put('concrete',xx,.8,300+j,.5,1.6,.5);put('metal',xx,1.42,300,.45,.14,25)}}
 // A landscaped spillway at the eastern waterfront, entirely outside driving lanes.
 const waterfall={x:574,z:300,h:13,w:12};put('concrete',581,6.5,300,8,13,18);colliders.push({x:581,z:300,w:4,d:9});put('water',576.7,6.55,300,.12,13,12);put('foam',573,.05,300,6,.09,12);
 return {boxes,buildings,colliders,trees,signs,walkers,water,bridges,sideStreets,waterfall};
}
export function installCity(THREE,scene,plan){
 const mats={},geo=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D(),batches=new Map(),signCache=new Map();
 const material=(key)=>{
  if(mats[key])return mats[key];
  if(key.startsWith('facade:')){
   const kit=CITY_KITS.find(k=>k.id===key.slice(7)),can=document.createElement('canvas');can.width=256;can.height=512;const ctx=can.getContext('2d');
   const hex=c=>'#'+c.toString(16).padStart(6,'0');ctx.fillStyle=hex(kit.wall);ctx.fillRect(0,0,256,512);
   let rows=Math.max(2,Math.round(kit.h/3.8)),cols=kit.style==='glass'?8:5,ww=256/cols,hh=512/rows;
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const lit=((x*31+y*17+kit.h)%11)<7;ctx.fillStyle=lit?hex(kit.window):'#303c49';ctx.fillRect(x*ww+ww*.15,y*hh+hh*.16,ww*.70,hh*.58);ctx.fillStyle='#151f2a88';ctx.fillRect(x*ww+ww*.48,y*hh+hh*.16,ww*.055,hh*.58)}
   const tex=new THREE.CanvasTexture(can);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;const m=new THREE.MeshStandardMaterial({color:0xffffff,map:tex,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:kit.style==='glass'?.35:.21,roughness:.76});return mats[key]=m;
  }
  const color=CITY_COLORS[key]??0x999999,glow=['lamp','signalRed','signalGreen','foam'].includes(key);
  return mats[key]=glow?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:key==='water'?.20:key==='road'?.35:.82,metalness:key==='water'?.38:key==='road'?.16:0});
 };
 function queue(g,key,x,y,z,w,h,d,a=0){const tile=Math.floor((x+600)/360)+':'+Math.floor((z+600)/360),id=g.uuid+':'+key+':'+tile;if(!batches.has(id))batches.set(id,{g,key,items:[]});batches.get(id).items.push([x,y,z,w,h,d,a])}
 for(const b of plan.boxes)queue(geo,b.m,b.x,b.y,b.z,b.w,b.h,b.d,b.a);
 const trunk=new THREE.CylinderGeometry(.5,.65,1,6),leaf=new THREE.IcosahedronGeometry(1,0);
 for(const t of plan.trees){queue(trunk,'trunk',t.x,t.h*.38,t.z,.36,t.h*.76,.36);queue(leaf,'tree',t.x,t.h*.82,t.z,1.55,1.85,1.55);queue(leaf,'tree',t.x+.65,t.h*.7,t.z+.35,1.05,1.25,1.05)}
 let instances=0;
 for(const b of batches.values()){const obj=new THREE.InstancedMesh(b.g,material(b.key),b.items.length);for(let i=0;i<b.items.length;i++){const [x,y,z,w,h,d,a]=b.items[i];dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,a,0);dummy.updateMatrix();obj.setMatrixAt(i,dummy.matrix)}obj.computeBoundingSphere();scene.add(obj);instances+=b.items.length}
 for(const s of plan.signs){if(!signCache.has(s.text)){const c=document.createElement('canvas');c.width=512;c.height=96;let ctx=c.getContext('2d');ctx.fillStyle='#26313c';ctx.fillRect(0,0,512,96);ctx.strokeStyle='#ab9272';ctx.lineWidth=5;ctx.strokeRect(5,5,502,86);let hash=0;for(const ch of s.text)hash=(hash*31+ch.charCodeAt(0))>>>0;ctx.fillStyle=['#e7c39a','#9db8d0','#cfa59b','#b7c5ac'][hash%4];ctx.font='bold 34px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.text,256,48,478);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;signCache.set(s.text,new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}))}const m=new THREE.Mesh(new THREE.PlaneGeometry(s.w,s.h),signCache.get(s.text));m.position.set(s.x,s.y,s.z);m.rotation.y=s.ry;scene.add(m)}
 const walkers=plan.walkers.map((p,i)=>({...p,i,speed:.85+(i%5)*.16}));
 const colors=[0x6a778a,0x806b5d,0x596b60,0x8c8170].map(color=>new THREE.MeshStandardMaterial({color,roughness:.95})),skin=new THREE.MeshStandardMaterial({color:0xb6a08b,roughness:.9}),pants=new THREE.MeshStandardMaterial({color:0x303b47});
 const people=colors.map((mat,i)=>{let ids=walkers.filter(w=>w.i%4===i),torso=new THREE.InstancedMesh(geo,mat,ids.length),head=new THREE.InstancedMesh(new THREE.SphereGeometry(.13,8,6),skin,ids.length),legs=new THREE.InstancedMesh(geo,pants,ids.length*2);for(const m of [torso,head,legs]){m.frustumCulled=false;scene.add(m)}return{ids,torso,head,legs}});
 const wf=plan.waterfall,stream=new THREE.BufferGeometry(),pos=new Float32Array(80*6);stream.setAttribute('position',new THREE.BufferAttribute(pos,3));const waterfall=new THREE.LineSegments(stream,new THREE.LineBasicMaterial({color:0xc1e1e7,transparent:true,opacity:.75}));waterfall.frustumCulled=false;scene.add(waterfall);
 let t=0;
 function step(dt,state,quality){t+=dt;const max=quality==='low'?110:quality==='medium'?200:320;
  for(const group of people){let n=0;for(const p of group.ids){const u=((t*p.speed/ p.length+p.phase)%2+2)%2,dist=(u<=1?u:2-u)*p.length,dir=(u<=1?1:-1),x=p.x+(p.axis==='x'?dist:0),z=p.z+(p.axis==='z'?dist:0);if(Math.hypot(x-state.x,z-state.z)>max)continue;const a=p.axis==='x'?Math.PI/2:0;
   function set(m,i,x,y,z,w,h,d,rot=0){dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rot,a+(dir<0?Math.PI:0),0);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix)}
   set(group.torso,n,x,1.18,z,.38,.57,.23);set(group.head,n,x,1.65,z,1,1,1);
   let swing=Math.sin(t*6+p.phase*8)*.29;for(let s=0;s<2;s++){let offset=(s-.5)*.19;set(group.legs,n*2+s,x+Math.cos(a)*offset,.45,z-Math.sin(a)*offset,.15,.78,.16,s?swing:-swing)}n++}
   group.torso.count=group.head.count=n;group.legs.count=n*2;for(const m of [group.torso,group.head,group.legs])m.instanceMatrix.needsUpdate=true;
  }
  waterfall.visible=Math.hypot(wf.x-state.x,wf.z-state.z)<300;
  if(waterfall.visible){for(let i=0;i<80;i++){const y=wf.h-((t*10+i*.71)%wf.h),z=wf.z-wf.w/2+(i%17)/16*wf.w,j=i*6;pos[j]=576.5-y*.012;pos[j+1]=y;pos[j+2]=z;pos[j+3]=pos[j]-.12;pos[j+4]=Math.max(.05,y-.8);pos[j+5]=z+.08}stream.attributes.position.needsUpdate=true}
 }
 const surfaceBase=new Map();for(const key of ['road','sideRoad','water'])if(mats[key])surfaceBase.set(key,{color:mats[key].color.clone(),roughness:mats[key].roughness,metalness:mats[key].metalness});
 function setLook(enabled,wet){for(const [key,base] of surfaceBase){const m=mats[key];m.color.copy(base.color);m.roughness=base.roughness;m.metalness=base.metalness;if(enabled){m.color.multiplyScalar(1-wet*.36);m.roughness=Math.max(.09,base.roughness*(1-wet*.68));m.metalness=Math.min(.8,base.metalness+wet*.26)}}}
 return {step,instances,drawBatches:batches.size,setLook};
}
export function drawCityMap(ctx,plan,w,h){
 const p=(x,z)=>[(x+630)/1260*w,(z+630)/1260*h],rw=w/1260,rh=h/1260;
 ctx.fillStyle='#19252e';ctx.fillRect(0,0,w,h);ctx.fillStyle='#34463e';ctx.fillRect(0,0,(510/1260)*w,h);ctx.fillStyle='#493e36';ctx.fillRect(510/1260*w,750/1260*h,750/1260*w,510/1260*h);
 for(const b of plan.buildings){const [x,y]=p(b.x-b.w/2,b.z-b.d/2);ctx.fillStyle='#66717b';ctx.fillRect(x,y,b.w*rw,b.d*rh)}
 for(const b of plan.water){const [x,y]=p(b.x-b.w/2,b.z-b.d/2);ctx.fillStyle='#4d879b';ctx.fillRect(x,y,b.w*rw,b.d*rh)}
 ctx.strokeStyle='#a3abb2';ctx.lineWidth=Math.max(1,24*rw);for(let v=-600;v<=600;v+=120){let [x,y]=p(v,v);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
 ctx.strokeStyle='#8b969e';ctx.lineWidth=Math.max(.65,9*rw);for(const b of plan.sideStreets){const [x,y]=p(b.x,b.z-b.d/2);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+b.d*rh);ctx.stroke()}
 return p;
}
