import * as T from './three-r170.module.min.js';
export {T};
export const ANIMALS=[
 {id:'lion',name:'Lion',emoji:'🦁',zone:'Savanna',coat:'#c38c50',accent:'#80502e',form:'cat',ability:'Roar',skill:'distract',speed:5.9,size:1.15,game:'timing',title:'Roaring contest',tip:'Hit the golden zone to deliver the perfect roar.'},
 {id:'monkey',name:'Monkey',emoji:'🐒',zone:'Rainforest',coat:'#885638',accent:'#d6a67e',form:'primate',ability:'Climb',skill:'vault',speed:5.6,size:.8,game:'catch',title:'Banana catch',tip:'Move the basket to catch falling bananas.'},
 {id:'elephant',name:'Elephant',emoji:'🐘',zone:'Savanna',coat:'#929a98',accent:'#c1b1ae',form:'elephant',ability:'Charge',skill:'break',speed:4.5,size:1.65,game:'aim',title:'Water spray',tip:'Tap the spinning targets before they vanish.'},
 {id:'giraffe',name:'Giraffe',emoji:'🦒',zone:'Savanna',coat:'#dbb46e',accent:'#8b572f',form:'giraffe',ability:'Reach',skill:'reach',speed:5.3,size:1.6,game:'sequence',title:'Top-shelf leaves',tip:'Watch the leaf sequence and repeat it.'},
 {id:'penguin',name:'Penguin',emoji:'🐧',zone:'Ice Coast',coat:'#242c33',accent:'#f4ead9',form:'penguin',ability:'Slide',skill:'dash',speed:4.7,size:.65,game:'slalom',title:'Ice slide',tip:'Steer through the colored gates without missing them.'},
 {id:'zebra',name:'Zebra',emoji:'🦓',zone:'Grasslands',coat:'#ece4cf',accent:'#24282a',form:'horse',ability:'Sprint',skill:'dash',speed:7.2,size:1.2,game:'slalom',title:'Zebra obstacle run',tip:'Steer through the gates as the course speeds up.'},
 {id:'gorilla',name:'Gorilla',emoji:'🦍',zone:'Rainforest',coat:'#514e4b',accent:'#888a85',form:'gorilla',ability:'Lift',skill:'break',speed:4.8,size:1.25,game:'power',title:'Strength test',tip:'Tap repeatedly to charge the strength meter.'},
 {id:'bear',name:'Bear',emoji:'🐻',zone:'Woodland',coat:'#815639',accent:'#b18b62',form:'bear',ability:'Smash',skill:'break',speed:5.1,size:1.3,game:'catch',title:'Salmon splash',tip:'Catch the leaping salmon before they fall.'},
 {id:'snake',name:'Snake',emoji:'🐍',zone:'Reptile House',coat:'#6c8547',accent:'#c5be77',form:'snake',ability:'Squeeze',skill:'squeeze',speed:4.4,size:.8,game:'slalom',title:'Slither circuit',tip:'Slither between the rocks through each gate.'},
 {id:'parrot',name:'Parrot',emoji:'🦜',zone:'Aviary',coat:'#b84b36',accent:'#3b776f',form:'parrot',ability:'Fly',skill:'vault',speed:6.6,size:.7,game:'sequence',title:'Mimic calls',tip:'Repeat the sequence of colored call buttons.'},
 {id:'hippo',name:'Hippo',emoji:'🦛',zone:'Riverbank',coat:'#928086',accent:'#c49d9f',form:'hippo',ability:'Dive',skill:'swim',speed:4.7,size:1.45,game:'aim',title:'Underwater bubbles',tip:'Pop the air bubbles before they disappear.'},
 {id:'kangaroo',name:'Kangaroo',emoji:'🦘',zone:'Outback',coat:'#ab7952',accent:'#e0be92',form:'roo',ability:'Leap',skill:'vault',speed:6.1,size:1.15,game:'timing',title:'Long jump',tip:'Time your launch when the marker is in the gold zone.'},
 {id:'otter',name:'Otter',emoji:'🦦',zone:'Aquatic Center',coat:'#77543c',accent:'#d1b38a',form:'otter',ability:'Swim',skill:'swim',speed:5.5,size:.65,game:'aim',title:'Underwater treasure',tip:'Tap the shells as they appear.'},
 {id:'raccoon',name:'Raccoon',emoji:'🦝',zone:'Woodland',coat:'#9c9486',accent:'#3e3b37',form:'raccoon',ability:'Pick lock',skill:'lock',speed:5.6,size:.75,game:'sort',title:'Snack sorting',tip:'Choose the matching food from the three options.'},
 {id:'sloth',name:'Sloth',emoji:'🦥',zone:'Rainforest',coat:'#88735a',accent:'#c8bca2',form:'sloth',ability:'Blend in',skill:'hide',speed:3.6,size:.85,game:'balance',title:'Branch balance',tip:'Hold directional controls to keep the marker centered.'},
 {id:'flamingo',name:'Flamingo',emoji:'🦩',zone:'Wetlands',coat:'#df8d86',accent:'#efb7a6',form:'flamingo',ability:'Wade',skill:'swim',speed:4.9,size:1.05,game:'balance',title:'One-leg balance',tip:'Keep the balance marker in the center as the wind changes.'}
];
ANIMALS.forEach((a,i)=>{a.x=(i%4-1.5)*20;a.z=(Math.floor(i/4)-1.5)*20});
export const HAB={hx:7.5,hz:7.0,gate:2.25}, LIMIT=43;
export const ROUTES=[
 {id:'main',name:'Main gate',x:0,z:42,need:'badge',desc:'Find the keeper badge at Security, then use the main gate.'},
 {id:'delivery',name:'Delivery truck',x:42,z:0,need:'tool',desc:'Collect a cart tag at Maintenance, then reach the delivery bay.'},
 {id:'water',name:'Waterway',x:-42,z:0,need:'water',desc:'Get the canal access token at the pump house, or use a swimming animal.'}
];
export const ITEMS=[
 {id:'badge',name:'Keeper badge',x:0,z:-40,info:'Security office'},
 {id:'tool',name:'Delivery tag',x:40,z:-20,info:'Maintenance depot'},
 {id:'water',name:'Canal token',x:-40,z:-20,info:'Pump house'}
];
const palette={grass:0x6b8152,path:0xbca88b,gravel:0xcbba9b,stone:0x8c9183,wood:0x6e4f37,fence:0x536059,metal:0x79867c};
const noise=(x,y)=>{let f=Math.sin(x*127.1+y*311.7)*43758.5453123;return f-Math.floor(f)};
const rng=(s)=>()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
const texCache=new Map(),matCache=new Map(),geoCache=new Map();
function texture(key,base,accent,kind='grain'){
 let cacheKey=[key,base,accent,kind].join('|');if(texCache.has(cacheKey))return texCache.get(cacheKey);
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,256,256);const r=rng(193+key.length*97);
 if(kind==='horse'){ctx.strokeStyle=accent;ctx.lineWidth=12;for(let i=-35;i<300;i+=32){ctx.beginPath();ctx.moveTo(i,0);ctx.bezierCurveTo(i+38,78,i-35,170,i+17,256);ctx.stroke()}}
 if(kind==='giraffe'||kind==='snake'){for(let y=-1;y<9;y++)for(let x=-1;x<9;x++){let px=x*34+(y%2)*17,py=y*34;ctx.fillStyle=accent;ctx.beginPath();for(let j=0;j<6;j++){let a=j*Math.PI/3,l=kind==='snake'?10:13+r()*3;ctx.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l)}ctx.closePath();ctx.fill()}}
 if(kind==='raccoon'){ctx.fillStyle=accent;for(let y=0;y<256;y+=48){ctx.fillRect(0,y,256,19)}}
 if(key.startsWith('animal')||key.startsWith('accent')){for(let i=0;i<5500;i++){let x=r()*256,y=r()*256;ctx.strokeStyle=r()>.5?'rgba(255,255,255,.065)':'rgba(0,0,0,.065)';ctx.lineWidth=.45+r()*.6;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+1+r()*2,y+2+r()*4);ctx.stroke()}}
 for(let i=0;i<(kind==='stone'?13000:9000);i++){let x=r()*256,y=r()*256;ctx.fillStyle=r()>.47?'rgba(255,255,255,.08)':'rgba(0,0,0,.10)';ctx.fillRect(x,y,kind==='grain'?1+r()*2:1+r()*3,1+r()*3)}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;texCache.set(cacheKey,t);return t;
}
function relief(kind){if(texCache.has('relief'+kind))return texCache.get('relief'+kind);let c=document.createElement('canvas');c.width=c.height=128;let ctx=c.getContext('2d'),d=ctx.createImageData(128,128);for(let y=0;y<128;y++)for(let x=0;x<128;x++){let i=(y*128+x)*4,v=Math.floor(127+noise(x,y)*53+Math.sin(x*.62+y*.4)*13);d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}ctx.putImageData(d,0,0);let t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;texCache.set('relief'+kind,t);return t}
function surfaceMaps(kind){
 const key='surface'+kind;if(texCache.has(key))return texCache.get(key);
 const n=128,normal=document.createElement('canvas'),rough=document.createElement('canvas');normal.width=normal.height=rough.width=rough.height=n;
 const nc=normal.getContext('2d'),rc=rough.getContext('2d'),nd=nc.createImageData(n,n),rd=rc.createImageData(n,n);
 const height=(x,y)=>noise((x+n)%n,(y+n)%n)*.22+Math.sin(x*.63+y*.42)*.055;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let i=(y*n+x)*4,dx=(height(x+1,y)-height(x-1,y))*.95,dy=(height(x,y+1)-height(x,y-1))*.95,l=Math.hypot(dx,dy,1);nd.data[i]=128-dx/l*127;nd.data[i+1]=128-dy/l*127;nd.data[i+2]=128+127/l;nd.data[i+3]=255;let r=208+Math.round(noise(x,y)*47);rd.data[i]=rd.data[i+1]=rd.data[i+2]=r;rd.data[i+3]=255}
 nc.putImageData(nd,0,0);rc.putImageData(rd,0,0);let nm=new T.CanvasTexture(normal),rm=new T.CanvasTexture(rough);for(let t of [nm,rm]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4}let result={nm,rm};texCache.set(key,result);return result
}
export function mat(color,rough=.8,metal=0,key='',accent='',kind='grain'){
 const id=[color,rough,metal,key,accent,kind].join('|');if(matCache.has(id))return matCache.get(id);
 const c=new T.Color(color),m=new T.MeshStandardMaterial({color:key?0xffffff:c,roughness:rough,metalness:metal});
 if(key){m.map=texture(key,'#'+c.getHexString(),accent||'#'+c.getHexString(),kind);let maps=surfaceMaps(kind);m.normalMap=maps.nm;m.roughnessMap=maps.rm;m.normalScale.setScalar(key.startsWith('animal')?.22:key.startsWith('leaves')?.32:.48);let repeat=key==='grass'?8:key==='outerGrass'?32:key==='dirt'?8:key==='path'?12:key==='sandwater'?6:1;if(repeat>1){m.map.repeat.set(repeat,repeat);m.normalMap=m.normalMap.clone();m.roughnessMap=m.roughnessMap.clone();m.normalMap.repeat.set(repeat,repeat);m.roughnessMap.repeat.set(repeat,repeat)}}
 matCache.set(id,m);return m;
}
const geom=(name,fn)=>{if(!geoCache.has(name))geoCache.set(name,fn());return geoCache.get(name)};
const sgeo=(detail)=>geom('sphere'+detail,()=>new T.SphereGeometry(1,detail,Math.max(10,detail/2)));
function mesh(g,geo,m,x=0,y=0,z=0,shadow=true){let o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=shadow;o.receiveShadow=true;g.add(o);return o}
function ell(g,m,x,y,z,sx,sy,sz,d=32,rz=0,rx=0){let o=mesh(g,sgeo(d),m,x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,0,rz);return o}
function box(g,m,x,y,z,w,h,d,cast=true){let o=mesh(g,geom('box',()=>new T.BoxGeometry(1,1,1)),m,x,y,z,cast);o.scale.set(w,h,d);return o}
function tube(g,m,points,r,d=32,rad=12){let curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));return mesh(g,new T.TubeGeometry(curve,d,r,rad,false),m)}
function cone(g,m,x,y,z,r1,r2,h,d=16){return mesh(g,geom('cyl'+r1+','+r2+','+h+','+d,()=>new T.CylinderGeometry(r1,r2,h,d)),m,x,y,z)}
const eyeWhite=()=>mat('#f2dfaf',.38), pupil=()=>mat('#161b16',.23), dark=()=>mat('#272823',.38);
export function makeAnimal(a,quality='high'){
 const d=quality==='high'?64:quality==='medium'?32:16, g=new T.Group(),rig=new T.Group();g.add(rig);
 const patterned=['horse','giraffe','snake'].includes(a.form)?a.form:'grain';
 const body=mat(a.coat,.82,0,'animal'+a.id,a.accent,patterned), accent=mat(a.accent,.86,0,'accent'+a.id), plain=mat(a.coat,.76), belly=mat(a.form==='horse'?'#d2cdbc':a.accent,.91);
 const parts={legs:[],wings:[],tail:null,head:null,body:rig};
 const E=(m,x,y,z,sx,sy,sz,rz=0,rx=0,p=rig)=>ell(p,m,x,y,z,sx,sy,sz,d,rz,rx);
 function head(x,y,z,sx,sy,sz){let h=new T.Group();h.position.set(x,y,z);rig.add(h);parts.head=h;E(body,0,0,0,sx,sy,sz,0,0,h);return h}
 function ears(h,sx,sy,sz,x,y,z,pink=false){for(let sign of [-1,1]){E(body,sign*x,y,z,sx,sy,sz,sign*-.18,0,h);if(pink)E(accent,sign*x,y,z+sz*.64,sx*.7,sy*.7,sz*.48,sign*-.18,0,h)}}
 function eyes(h,x,y,z,s=.065){for(let sign of [-1,1]){E(eyeWhite(),sign*x,y,z,s*1.18,s*1.05,s*.72,0,0,h);E(pupil(),sign*x,y,z+s*.55,s*.63,s*.74,s*.42,0,0,h);E(mat('#fcf8e8',.15),sign*x-s*.18,y+s*.25,z+s*.89,s*.18,s*.18,s*.1,0,0,h)}}
 function leg(x,y,z,len,th,hoof=dark(),arm=false){let l=new T.Group();l.position.set(x,y,z);rig.add(l);E(body,0,-len*.37,0,th,len*.55,th*.93,0,arm?.19:0,l);E(plain,0,-len*.76,.04,th*.72,len*.27,th*.73,0,0,l);E(hoof,0,-len+.07,.09,th*.89,.09,th*1.3,0,0,l);parts.legs.push({o:l,base:0,sign:(x>0?1:-1)*(z>0?1:-1)});return l}
 function tail(pts,r=.07,m=body){let t=new T.Group();rig.add(t);tube(t,m,pts,r,quality==='high'?44:18,quality==='high'?20:9);parts.tail=t;return t}
 function muzzle(h,m,x,y,z,sx,sy,sz){E(m,x,y,z,sx,sy,sz,0,0,h);E(dark(),x,y+sy*.4,z+sz*.78,sx*.42,sy*.38,sz*.25,0,0,h)}
 function quad({bY=.78,bx=.38,by=.36,bz=.74,legLen=.57,th=.12,hY=1.08,hZ=.72,hs=[.32,.32,.35],ear=[.1,.13,.075],hoof=dark()}={}){
 E(body,0,bY,-.08,bx,by,bz);E(belly,0,bY-.15,.12,bx*.91,by*.64,bz*.76);for(let x of [-bx*.72,bx*.72])for(let z of [-bz*.65,bz*.57])leg(x,legLen,z,legLen,th,hoof);
 E(body,0,hY-.2,hZ-.30,hs[0]*.85,.39,.35,0,-.4);let h=head(0,hY,hZ,...hs);ears(h,...ear,hs[0]*.72,hs[1]*.76,-.02,true);eyes(h,hs[0]*.55,hs[1]*.15,hs[2]*.86,Math.min(.09,hs[0]*.23));return h}
 switch(a.form){
 case'cat':{let h=quad({bx:.4,by:.37,bz:.76,bY:.82,hY:1.12,hZ:.74,hs:[.35,.34,.35],ear:[.11,.11,.07]});for(let i=0;i<14;i++){let t=i*Math.PI/7;E(accent,Math.cos(t)*.31,Math.sin(t)*.33,-.17,.2,.26,.28,t,0,h)}muzzle(h,mat('#d8af78',.92),0,-.13,.32,.24,.14,.2);for(let s of [-1,1])for(let i=0;i<3;i++)tube(h,dark(),[[s*.15,-.12+i*.03,.47],[s*.33,-.15+i*.035,.47]],.006,5,4);let ta=tail([[0,.83,-.68],[0,.61,-1.03],[.16,.75,-1.48],[.24,.99,-1.59]],.065);E(accent,.24,.99,-1.59,.12,.15,.13,0,0,ta);break}
 case'horse':{let h=quad({bx:.37,by:.37,bz:.72,bY:.97,legLen:.78,th:.09,hY:1.48,hZ:.67,hs:[.22,.35,.31],ear:[.065,.2,.05]});muzzle(h,accent,0,-.16,.29,.19,.14,.21);E(accent,0,1.18,.28,.13,.50,.24,0,-.45);tail([[0,1,-.73],[.03,.82,-1.07],[.04,.42,-1.23]],.075,accent);break}
 case'giraffe':{E(body,0,.97,-.12,.40,.4,.77);for(let x of [-.27,.27])for(let z of [-.55,.49])leg(x,.79,z,.79,.09);E(body,0,1.64,.48,.22,.91,.25,0,.22);let h=head(0,2.46,.70,.23,.24,.39);ears(h,.12,.075,.16,.18,.13,-.13);eyes(h,.16,.07,.28,.07);muzzle(h,mat('#ceb080',.8),0,-.06,.32,.21,.13,.20);for(let k of [-1,1]){E(body,k*.105,.35,-.04,.055,.20,.055,0,0,h);E(accent,k*.105,.51,-.04,.08,.075,.075,0,0,h)}tail([[0,1,-.7],[.03,.8,-1.09],[.05,.46,-1.2]],.048,accent);break}
 case'elephant':{let h=quad({bY:.94,bx:.55,by:.58,bz:.88,legLen:.55,th:.2,hY:1.21,hZ:.71,hs:[.44,.45,.38],ear:[.25,.43,.09],hoof:plain});for(let s of [-1,1]){E(body,s*.45,.03,-.03,.34,.48,.12,s*-.33,0,h);E(accent,s*.45,.03,.067,.25,.36,.06,s*-.33,0,h);tube(h,mat('#e9d7aa',.42),[[s*.24,-.22,.27],[s*.29,-.35,.48],[s*.30,-.27,.72]],.055,22,14)}tube(h,body,[[0,-.13,.29],[0,-.42,.47],[0,-.75,.61],[0,-.73,.81],[0,-.6,.85]],.13,55,24);E(dark(),0,-.60,.86,.087,.045,.07,0,0,h);tail([[0,1,-.91],[0,.6,-1.12],[.08,.39,-1.17]],.045);break}
 case'hippo':{let h=quad({bY:.76,bx:.60,by:.49,bz:.83,legLen:.37,th:.19,hY:.93,hZ:.72,hs:[.48,.38,.48],ear:[.09,.09,.075],hoof:plain});E(belly,0,-.14,.36,.47,.27,.39,0,0,h);for(let s of [-1,1])E(dark(),s*.22,.026,.62,.09,.045,.05,0,0,h);tail([[0,.88,-.83],[.06,.76,-1.03],[.16,.8,-1.08]],.055);break}
 case'bear':{let h=quad({bY:.82,bx:.49,by:.47,bz:.78,legLen:.5,th:.18,hY:1.11,hZ:.75,hs:[.35,.32,.40],ear:[.115,.12,.085],hoof:body});muzzle(h,accent,0,-.10,.33,.23,.17,.23);E(body,0,.8,-.83,.13,.14,.14);break}
 case'otter':case'raccoon':{let rac=a.form==='raccoon',h=quad({bY:.5,bx:.27,by:.25,bz:.65,legLen:.36,th:.09,hY:.69,hZ:.60,hs:[.25,.24,.25],ear:[.085,.082,.05],hoof:body});if(rac){for(let s of [-1,1])E(accent,s*.115,.02,.20,.13,.11,.07,s*-.2,0,h);eyes(h,.13,.035,.26,.052)}muzzle(h,mat('#d9c8a9',.85),0,-.07,.23,.15,.10,.13);let ta=tail([[0,.56,-.60],[0,.37,-.99],[.15,.36,-1.30],[.25,.41,-1.57]],rac?.13:.10,rac?mat(a.coat,.9,0,'raccoonTail',a.accent,'raccoon'):body);if(!rac)E(body,.25,.41,-1.52,.08,.09,.13,0,0,ta);break}
 case'primate':case'gorilla':case'sloth':{let big=a.form==='gorilla',sl=a.form==='sloth';E(body,0,.79,0,big?.48:.32,.54,.32);E(belly,0,.83,.19,big?.34:.22,.40,.15);let h=head(0,1.39,.10,.29,.32,.30);E(accent,0,-.015,.23,.235,.24,.105,0,0,h);ears(h,.11,.14,.065,.28,.03,0);eyes(h,.123,.07,.31,.063);muzzle(h,accent,0,-.12,.29,.15,.10,.08);for(let s of [-1,1]){let l=leg(s*.18,.42,-.05,.42,.13,plain);l.rotation.x=-.15;let arm=leg(s*(big?.44:.32),1.03,.03,sl?.8:.76,big?.16:.11,plain,true);arm.rotation.z=s*.22;arm.rotation.x=-.15;}if(!big&&!sl)tail([[0,.7,-.28],[0,.64,-.65],[.16,.95,-.86],[.28,1.15,-.71]],.06);break}
 case'roo':{E(body,0,.87,0,.34,.62,.4,0,.3);E(belly,0,.90,.23,.28,.45,.24,0,.2);let h=head(0,1.55,.18,.21,.24,.30);ears(h,.07,.29,.06,.14,.32,-.05,true);eyes(h,.13,.04,.24,.065);muzzle(h,accent,0,-.08,.27,.14,.11,.15);for(let s of [-1,1]){let l=leg(s*.23,.58,-.11,.58,.18,body);E(body,0,-.49,.18,.13,.09,.26,0,0,l);let ar=leg(s*.21,1.10,.20,.38,.075,body,true);ar.rotation.x=-.65}tail([[0,.7,-.24],[0,.33,-.72],[0,.20,-1.25],[.03,.14,-1.58]],.12);break}
 case'snake':{let ps=[[0,.15,-1.39],[-.3,.16,-.99],[.30,.18,-.52],[-.25,.2,0],[.05,.27,.42],[0,.38,.77]];parts.tail=tube(rig,body,ps,.13,quality==='high'?112:32,quality==='high'?24:10);let h=head(0,.39,.90,.21,.16,.30);eyes(h,.15,.055,.16,.062);E(belly,0,-.066,.08,.18,.08,.24,0,0,h);tube(h,mat('#ba6266'),[[0,-.06,.3],[0,-.06,.43],[.06,-.06,.48]],.012,10,6);break}
 case'penguin':case'parrot':case'flamingo':{let peng=a.form==='penguin',flam=a.form==='flamingo';let y=flam?1.16:peng?.65:.82;E(body,0,y,0,peng?.34:.28,peng?.52:.30,.31,0,peng?0:-.25);E(peng?mat('#f3ebd5',.85):accent,0,y,.20,peng?.27:.23,peng?.43:.23,.155);let hy=flam?1.91:peng?1.14:1.2;if(flam)tube(rig,body,[[0,1.22,.13],[0,1.45,.30],[0,1.65,.10],[0,1.83,.22]],.088,48,20);let h=head(0,hy,flam?.25:.09,peng?.23:.18,peng?.24:.19,.22);eyes(h,.12,.03,.17,.055);let beakMat=mat(peng?'#ca8a38':flam?'#bf765e':'#d5aa5d',.45);let beak=E(beakMat,0,-.045,.25,.095,.075,.19,0,0,h);if(flam)E(dark(),0,-.105,.37,.083,.075,.10,0,0,h);if(!peng&&!flam)E(pupil(),0,-.12,.31,.07,.08,.08,0,0,h);for(let s of [-1,1]){let wing=new T.Group();wing.position.set(s*.23,y+.10,0);rig.add(wing);E(peng?body:accent,s*.07,-.16,-.02,.10,peng?.34:.27,.20,s*-.20,0,wing);for(let i=0;i<4;i++)E(peng?body:accent,s*(.07+i*.014),-.25-i*.025,-.08+i*.045,.06,.16,.06,s*-.1,0,wing);parts.wings.push({o:wing,sign:s});leg(s*.14,flam?.91:.19,0,flam?.91:.19,flam?.042:.071,beakMat)}if(!peng)tail([[0,y,-.25],[0,y-.13,-.46],[0,y-.25,-.76]],.09,accent);break}
 }
 g.scale.setScalar(a.size);
 g.userData={a,parts,step:0};
 return g;
}
export function animateAnimal(g,dt,amount,ability=0,sneak=false){
 let p=g.userData.parts,a=g.userData.a;g.userData.step+=dt*(2+amount*10);let t=g.userData.step,walk=amount>.05?Math.min(1,amount):0;
 p.body.position.y=Math.sin(t*2)*walk*.035+(a.form==='roo'?Math.abs(Math.sin(t))*walk*.12:0);
 if(a.form==='snake'){p.body.rotation.y=Math.sin(t*1.4)*.18*walk;p.body.position.y=.02}
 for(let k of p.legs)k.o.rotation.x=Math.sin(t)*k.sign*.47*walk;
 for(let k of p.wings)k.o.rotation.z=k.sign*(.12+Math.sin(t*1.8)*(.12+ability*.25));
 if(p.head)p.head.rotation.x=Math.sin(t*.55)*.035+(ability>0?-.15:0);
 if(p.tail)p.tail.rotation.y=Math.sin(t*.66)*(.08+walk*.1);
 if(sneak)p.body.position.y-=.065;
}
function sign(g,txt,x,y,z,w=4,angle=0,sub=''){
 const c=document.createElement('canvas');c.width=512;c.height=160;const ctx=c.getContext('2d');ctx.fillStyle='#263f33';ctx.fillRect(0,0,512,160);ctx.strokeStyle='#d7b77d';ctx.lineWidth=9;ctx.strokeRect(8,8,496,144);ctx.fillStyle='#f8e5be';ctx.font='800 38px system-ui';ctx.textAlign='center';ctx.fillText(txt,256,sub?65:95,470);if(sub){ctx.font='23px system-ui';ctx.fillStyle='#c4d2bd';ctx.fillText(sub,256,112,470)}let tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;let o=mesh(g,geom('plane',()=>new T.PlaneGeometry(1,1)),new T.MeshBasicMaterial({map:tx,side:T.DoubleSide}),x,y,z,false);o.scale.set(w,w*.3125,1);o.rotation.y=angle;return o}
const staticBatch=new Map();
function instance(scene,key,geo,m,x,y,z,sx,sy,sz,ry=0,rx=0,rz=0){
 if(!staticBatch.has(key))staticBatch.set(key,{geo,m,trans:[]});let d=new T.Object3D();d.position.set(x,y,z);d.scale.set(sx,sy,sz);d.rotation.set(rx,ry,rz);d.updateMatrix();staticBatch.get(key).trans.push(d.matrix.clone())}
function finishInstances(scene){
 for(let {geo,m,trans} of staticBatch.values()){let ins=new T.InstancedMesh(geo,m,trans.length);trans.forEach((m,i)=>ins.setMatrixAt(i,m));ins.castShadow=true;ins.receiveShadow=true;scene.add(ins)}staticBatch.clear()
}
function building(scene,x,z,w,h,d,title,col=0x8b7558){
 let g=new T.Group();scene.add(g);box(g,mat(col,.85,0,'wall'+title),x,h/2,z,w,h,d);box(g,mat('#354c40',.62,0,'roof'),x,h+.2,z,w+.7,.4,d+.7);box(g,mat('#243933',.55),x,1.25,z+d/2+.03,1.25,2.4,.16);for(let s of [-1,1]){let win=box(g,mat('#9db6a8',.2,.25),x+s*w*.30,h*.55,z+d/2+.04,w*.22,1,.09);win.material.envMapIntensity=1.3}sign(g,title,x,h+.32,z+d/2+.22,Math.min(w,6));return g}
function naturalGeo(key,detail){
 return geom(key+detail,()=>{let g=new T.IcosahedronGeometry(1,detail),p=g.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=1+.11*Math.sin(x*9+y*4)*Math.cos(z*7-y*3)+.06*Math.sin(z*13+x*6);p.setXYZ(i,x*w,y*w,z*w)}g.computeVertexNormals();return g})
}
function tree(scene,x,z,scale,r){
 let y=scale,treeType=r(),bark=mat('#69543b',.95,0,'bark'), trunk=geom('cylTree',()=>new T.CylinderGeometry(.26,.5,1,12));
 instance(scene,'trunk',trunk,bark,x,y*.50,z,.46*y,y,.46*y,r()*6,.03,.06);
 for(let i=0;i<4;i++){let k=i*Math.PI/2+r()*.4;let root=naturalGeo('root',1);instance(scene,'root',root,bark,x+Math.cos(k)*y*.22,.12,z+Math.sin(k)*y*.22,y*.3,.12,y*.07,-k)}
 for(let i=0;i<6;i++){let k=i*Math.PI*2/6+r()*.34,offset=y*(.17+r()*.19),height=y*(.96+(i%3)*.10);let col=['#4e7045','#5f8050','#78945e'][i%3];let w=y*(.29+r()*.13),h=y*(treeType<.35?.22:.32);instance(scene,'canopy'+col,naturalGeo('canopy',2),mat(col,.94,0,'leaves'+col),x+Math.cos(k)*offset,height,z+Math.sin(k)*offset,w,h,w,r()*6,.08,.05);
 let bx=Math.cos(k)*offset*.47,bz=Math.sin(k)*offset*.47;instance(scene,'branch',trunk,bark,x+bx,y*.79,z+bz,.13*y,y*.44,.13*y,-k,Math.sin(k)*.65,Math.cos(k)*.65);
 }
}

function reed(scene,x,z,s,r){for(let i=0;i<5;i++)instance(scene,'reed',geom('reed',()=>new T.ConeGeometry(1,1,5)),mat('#84945b',.91),x+(r()-.5)*.45,.3*s,z+(r()-.5)*.45,.055*s,.6*s,.055*s,r()*6,.12*(r()-.5),.3*(r()-.5))}
export function buildWorld(scene,quality='high'){
 const rnd=rng(8324),g=new T.Group();scene.add(g);
 const grass=mat(palette.grass,.96,0,'grass'),path=mat(palette.path,.88,0,'path'),fence=mat(palette.fence,.62,.25),post=mat('#556353',.76,.08),dirt=mat('#9f936e',.98,0,'dirt');
 box(g,mat(palette.grass,.96,0,'outerGrass'),0,-.27,0,105,.5,105,false);
 // Repetitive paths, paving seams and four rows of habitats.
 for(let i=-2;i<=2;i++){box(g,path,i*20,0,0,4.7,.07,86,false);box(g,path,0,.008,i*20,86,.07,5.7,false)}
 for(let i=0;i<4;i++)for(let j=0;j<18;j++){let x=(i-1.5)*20,z=-42+j*4.8;instance(scene,'seam',geom('box',()=>new T.BoxGeometry(1,1,1)),mat('#a69377',.9),x+10,.05,z,4.45,.012,.045)}
 let habitats=[],npcAnimals=[],markers=[];
 const postGeo=geom('fencePost',()=>new T.CylinderGeometry(1,1,1,9)),cube=geom('box',()=>new T.BoxGeometry(1,1,1));
 function rail(x1,z1,x2,z2){let len=Math.hypot(x2-x1,z2-z1),a=Math.atan2(x2-x1,z2-z1);for(let h of [.43,1.05,1.62])instance(scene,'rail',cube,fence,(x1+x2)/2,h,(z1+z2)/2,.055,.065,len,a);
 for(let i=0;i<=Math.ceil(len/.84);i++){let t=i/Math.ceil(len/.84),x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;instance(scene,'posts',postGeo,post,x,.85,z,.057,1.7,.057)}
 for(let i=0;i<=Math.ceil(len/4);i++){let t=i/Math.ceil(len/4);instance(scene,'thickPost',cube,post,x1+(x2-x1)*t,.91,z1+(z2-z1)*t,.17,1.82,.17)}}
 for(let a of ANIMALS){
  const {x,z}=a,wet=['penguin','hippo','otter','flamingo'].includes(a.id),sand=['elephant','giraffe','lion','kangaroo','zebra'].includes(a.id);
  let ground=wet?mat('#899d97',.91,0,'sandwater'):sand?dirt:grass;box(g,ground,x,.013,z,15,.075,14,false);
  rail(x-7.5,z-7,x+7.5,z-7);rail(x-7.5,z-7,x-7.5,z+7);rail(x+7.5,z-7,x+7.5,z+7);rail(x-7.5,z+7,x-2.25,z+7);rail(x+2.25,z+7,x+7.5,z+7);
  let gate=new T.Group();gate.position.set(x-2.25,0,z+7);g.add(gate);box(gate,post,2.25,.25,0,4.5,.12,.12);box(gate,post,2.25,1.61,0,4.5,.12,.12);for(let n=0;n<10;n++)box(gate,fence,n*.49,.93,0,.075,1.4,.075);
  box(g,mat('#6c5942',.8),x,.7,z+7.35,3.5,.25,.22);sign(g,a.name,x,1.11,z+7.39,3.4,0,a.zone);
  if(wet){let pool=ell(g,new T.MeshPhysicalMaterial({color:a.id==='penguin'?0x87bbc1:0x508a90,roughness:.18,metalness:.2,clearcoat:1,clearcoatRoughness:.12,envMapIntensity:1.4}),x+3.2,.095,z-1.2,3.25,.085,4.45,48);pool.castShadow=false;for(let i=0;i<12;i++){let t=i*Math.PI/6;reed(scene,x+3.2+Math.cos(t)*3.4,z-1.2+Math.sin(t)*4.3,.8+rnd(),rnd)}}
  let rocks=wet?'#b3c0ba':'#91897c';for(let n=0;n<8;n++){let rx=x+(rnd()-.5)*11,rz=z-2.5+rnd()*3;if(Math.abs(rx-x)<2)rx+=3;let sz=.35+rnd()*.65;instance(scene,'rock'+rocks,naturalGeo('rock',2),mat(rocks,.98,0,'rock'+rocks),rx,sz*.3,rz,sz,sz*.38,sz*.8,rnd()*6,.2,.1)}
  for(let n=0;n<3;n++){let tx=x-5.4+n*5.1,tz=z-4.9;tree(scene,tx,tz,1.7+rnd()*1.5,rnd)}
  // Raised keeper shelter and enrichment log.
  box(g,mat('#8d7354',.85,0,'shelter'),x-4.8,.95,z-2.1,2.6,1.9,2.6);let roof=mat('#485a45',.87,0,'roof');for(let s of [-1,1]){let slab=box(g,roof,x-4.8+s*.76,2.18,z-2.1,1.76,.18,3.1);slab.rotation.z=-s*.28}box(g,mat('#303d31',.95),x-4.8,.65,z-.78,.9,1.3,.07);
  let beam=mat('#624b36',.95,0,'bark');for(let s of [-1,1])instance(scene,'cabinTrim',cube,beam,x-4.8+s*1.25,1.0,z-.76,.11,1.96,.1);for(let j=0;j<6;j++)instance(scene,'cabinSlats',cube,beam,x-4.8, .25+j*.27,z-.755,2.5,.028,.025);
  // Enrichment logs, tufts and small native ground plants.
  let log=instance(scene,'enrichmentLog',geom('log',()=>new T.CylinderGeometry(.17,.22,1.8,12)),beam,x+1.9,.24,z-3.8,1,1,1,.3,Math.PI/2,0);
  for(let j=0;j<30;j++){let px=x+(rnd()-.5)*13.6,pz=z+(rnd()-.5)*12.4;if(Math.abs(px-x)<1.5&&pz>z+1)continue;if(wet&&px>x)continue;let sz=.15+rnd()*.18;for(let k=0;k<3;k++)instance(scene,'grassTuft',geom('grassBlade',()=>new T.ConeGeometry(1,1,4)),mat(sand?'#8b8658':'#81965d',.96),px+(rnd()-.5)*.14,sz*.5,pz+(rnd()-.5)*.14,.025,sz,.025,rnd()*6,(rnd()-.5)*.5,(rnd()-.5)*.5)}
  let marker=new T.Group();marker.position.set(x,0,z+3);g.add(marker);let ring=mesh(marker,new T.TorusGeometry(.72,.07,12,48),new T.MeshStandardMaterial({color:0xe7b56c,emissive:0xb0782c,emissiveIntensity:.65}),0,.14,0,false);ring.rotation.x=-Math.PI/2;let jewel=mesh(marker,new T.OctahedronGeometry(.27),new T.MeshStandardMaterial({color:0xe7b56c,emissive:0xb0782c,emissiveIntensity:.5}),0,1.05,0,false);markers.push({g:marker,jewel,ring});
  let npc=makeAnimal(a,'low');npc.position.set(x+2.3,0,z-1.2);npc.rotation.y=.5;scene.add(npc);npcAnimals.push(npc);
  habitats.push({a,gate,open:false,marker});
 }
 // Perimeter and exterior structures.
 rail(-43,-43,43,-43);rail(-43,-43,-43,-3);rail(-43,3,-43,43);rail(43,-43,43,-3);rail(43,3,43,43);rail(-43,43,-3,43);rail(3,43,43,43);
 building(scene,0,-46,9,3,5,'SECURITY','#52675b');building(scene,46,-20,5,3.4,7,'MAINTENANCE','#8e765c');building(scene,-46,-20,5,3.2,7,'PUMP HOUSE','#748f86');
 building(scene,-11,46,8,3,5,'GIFT SHOP','#a18a66');building(scene,11,46,8,3,5,'ZOO CAFÉ','#9c7d55');
 sign(g,'ZOO BREAK',0,4,43,6,Math.PI,'MAIN ENTRANCE');
 for(let s of [-1,1])box(g,mat('#846f52',.9),s*3.2,2,43,.6,4,.6);
 sign(g,'DELIVERY BAY',43,2.9,0,5,-Math.PI/2);sign(g,'CANAL',-43,2.9,0,4,Math.PI/2);
 // Truck and water exit markers remain visually distinct.
 let truck=new T.Group();scene.add(truck);truck.position.set(47,.05,0);box(truck,mat('#b9a78a',.5,.1),0,1,-.9,2.7,1.8,4.4);box(truck,mat('#435b4a',.5,.15),0,.88,1.9,2.3,1.6,1.6);box(truck,mat('#95b5bb',.15,.2),0,1.24,2.72,1.8,.75,.08);for(let s of [-1,1])for(let z of [-1.8,1.9]){let w=cone(truck,dark(),s*1.25,.42,z,.43,.43,.22,24);w.rotation.z=Math.PI/2}
 box(g,new T.MeshPhysicalMaterial({color:0x537f87,metalness:.25,roughness:.2,clearcoat:1}),-47,0,0,7,.05,6,false);
 // Benches, plaza planters, lampposts, trees outside the fence.
 for(let z=-38;z<=38;z+=19)for(let x=-39;x<=39;x+=19){
  instance(scene,'lamp',postGeo,mat('#34453e',.7,.35),x,1.55,z,.09,3.1,.09);instance(scene,'lampHead',sgeo(12),new T.MeshStandardMaterial({color:0xe6d0a1,emissive:0xb98b42,emissiveIntensity:.4}),x,3.13,z,.22,.16,.22);
  if(Math.abs(x)>30||Math.abs(z)>30)tree(scene,x+(x<0?-7:7),z,3.2+rnd()*2,rnd);
 }
 for(let z=-20;z<=20;z+=20)for(let x of [-20,20]){box(g,mat('#8b6c47',.9),x+.8,.43,z-1.3,2.3,.16,.65);box(g,mat('#786143',.9),x+.8,.8,z-1.61,2.3,.44,.1);for(let d of [-1,1])box(g,post,x+.8+d*.9,.21,z-1.3,.12,.42,.48)}
 for(let i=0;i<16;i++){let t=-48+i*6.4;tree(scene,t,-49,2.5+rnd()*2.5,rnd);tree(scene,-49,t,2.3+rnd()*2,rnd)}
 finishInstances(scene);
 const itemMeshes=ITEMS.map(it=>{let m=new T.Group();m.position.set(it.x,.3,it.z);scene.add(m);let ico=mesh(m,new T.BoxGeometry(.65,.5,.22,2,2,1),mat('#f3c475',.35,.55),0,.6,0);ico.rotation.y=.3;let ring=mesh(m,new T.TorusGeometry(.82,.055,10,40),new T.MeshStandardMaterial({color:0xe7b56c,emissive:0xb0782c,emissiveIntensity:.9}),0,0,0,false);ring.rotation.x=-Math.PI/2;return m});
 const routeMeshes=ROUTES.map(rt=>{let m=new T.Group();m.position.set(rt.x,.08,rt.z);scene.add(m);let r=mesh(m,new T.TorusGeometry(1.25,.12,12,48),new T.MeshStandardMaterial({color:0xe7b56c,emissive:0xac7e37,emissiveIntensity:.9}),0,0,0,false);r.rotation.x=-Math.PI/2;return m});
 return {habitats,npcAnimals,markers,itemMeshes,routeMeshes};
}
export function makePerson(guard=true){
 const g=new T.Group(),body=mat(guard?'#334b51':'#b58c62',.85),skin=mat('#c49b76',.8),pants=mat('#3b443e',.86);
 ell(g,body,0,1.27,0,.24,.37,.14,20);ell(g,skin,0,1.77,0,.15,.19,.15,24);let cap=ell(g,mat(guard?'#26383b':'#776346'),0,1.9,.025,.17,.09,.18,20);if(guard)ell(g,mat('#e9d38e',.35,.2),.1,1.4,.14,.045,.055,.025,12);
 const limbs=[];for(let s of [-1,1]){let l=new T.Group();l.position.set(s*.12,.96,0);g.add(l);ell(l,pants,0,-.35,0,.095,.38,.10,16);ell(l,dark(),0,-.73,.08,.10,.10,.18,16);limbs.push(l);let arm=new T.Group();arm.position.set(s*.27,1.47,0);g.add(arm);ell(arm,body,0,-.23,0,.075,.24,.08,16);ell(arm,skin,0,-.45,0,.07,.08,.07,16);limbs.push(arm)}
 if(guard){let light=mesh(g,new T.ConeGeometry(2.0,6,24,1,true),new T.MeshBasicMaterial({color:0xffd994,transparent:true,opacity:.09,depthWrite:false,side:T.DoubleSide}),0,.75,3,false);light.rotation.x=-Math.PI/2;g.userData.cone=light}
 g.userData.limbs=limbs;return g
}
export function animatePerson(g,t,moving=true){g.userData.limbs.forEach((l,i)=>l.rotation.x=moving?Math.sin(t*7)*(i%3===0?1:-1)*.48:0)}
