// Run with Node 20+: node tools/test-midnight.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const load=async path=>import('data:text/javascript;base64,'+Buffer.from(await read(path)).toString('base64'));
const [core,city,drive,look,sound,car]=await Promise.all(['midnight-core.js','midnight-city.js','midnight-drive.js','midnight-look.js','midnight-sound-tour.js','midnight-velocity-gt.js'].map(load));
const html=await read('midnight-circuit.html'),app=await read('midnight-circuit-app.js');
assert.match(html,/midnight-circuit-app\.js\?v=6\.2/);assert.match(html,/midnight-circuit\.css\?v=6\.2/);
new Function('return (async()=>{'+app+'})');
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
const refs=[...app.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
for(const id of refs)assert.ok(ids.has(id),'Missing UI element: '+id);
assert.equal(core.normalizeSettings({car:99,quality:'bad',raining:false,volume:7},true).car,0);
assert.equal(core.normalizeSettings({raining:false},true).weatherMode,'off');
assert.equal(core.normalizeSettings({quality:'bad'},true).quality,'low');
assert.equal(core.normalizeSettings({volume:7}).volume,1);
assert.equal(core.blocksGameKey({tagName:'BUTTON'},'KeyW'),false);
assert.equal(core.blocksGameKey({tagName:'SELECT'},'ArrowDown'),true);
assert.equal(core.formatRaceTime(59.999),'1:00.00');
const plan=city.makeCityPlan();assert.equal(plan.buildings.length,362);assert.equal(new Set(plan.buildings.map(b=>b.kit)).size,12);
const hit=core.makeCollisionIndex(plan.colliders),naive=(x,z)=>Math.abs(x)>605||Math.abs(z)>605||plan.colliders.some(b=>Math.abs(x-b.x)<b.w+1.2&&Math.abs(z-b.z)<b.d+1.2);
let count=0;for(let x=-620;x<=620;x+=4)for(let z=-620;z<=620;z+=4){assert.equal(hit(x,z),naive(x,z));count++}
let tourCount=0;for(let t=0;t<sound.TOUR_DURATION;t+=.05){const v=sound.tourSample(t);assert.ok(!hit(v.pos[0],v.pos[2]));assert.ok([...v.pos,...v.target].every(Number.isFinite));tourCount++}
for(const r of [[[0,-240],[0,-120],[120,-120],[120,120],[0,120],[0,-240]],[[0,-240],[0,120],[0,360],[240,360],[240,120],[120,120],[120,-240],[0,-240]],[[0,-240],[-120,-240],[-360,-240],[-360,0],[-240,0],[-240,-120],[0,-120],[0,-240]]])for(let i=1;i<r.length;i++){const [a,b]=r[i-1],[c,d]=r[i],n=Math.ceil(Math.hypot(c-a,d-b));for(let k=0;k<=n;k++)assert.ok(!hit(a+(c-a)*k/n,b+(d-b)*k/n))}
const recipe=JSON.parse(await read('velocity-gt-recipe.json')),parts=car.generateVelocity(recipe);assert.ok(parts.length>100);
for(const p of parts){assert.ok(p.verts.flat().every(Number.isFinite));assert.ok(p.idx.every(i=>Number.isInteger(i)&&i>=0&&i<p.verts.length));assert.equal(p.idx.length%3,0)}
assert.equal(look.weatherSample('off',5),0);assert.equal(look.weatherSample('heavy',5),1);
let scale=1;for(let i=0;i<10;i++)scale=look.adaptiveScale(scale,35);assert.equal(scale,.65);for(let i=0;i<10;i++)scale=look.adaptiveScale(scale,62);assert.equal(scale,1);
const profiles=[{max:68,accel:17,grip:7.2,steer:1.28},{max:58,accel:20,grip:9.1,steer:1.55},{max:56,accel:16,grip:5,steer:1.65},{max:47,accel:14,grip:10.2,steer:1.15}],dt=1/drive.PHYSICS_HZ;
const runs=[];
for(let car=0;car<profiles.length;car++){const p=profiles[car],s={x:0,z:-240,yaw:0,vx:0,vz:0,speed:0,drift:0,car};drive.resetDynamics(s);let distance=0,impacts=0,goal=0;const route=[[0,0],[120,0],[120,-240],[0,-240]];for(let i=0;i<120*drive.PHYSICS_HZ;i++){
const [x,z]=route[goal],dx=x-s.x,dz=z-s.z,d=Math.hypot(dx,dz);if(d<8)goal=(goal+1)%route.length;const error=Math.atan2(Math.sin(Math.atan2(dx,dz)-s.yaw),Math.cos(Math.atan2(dx,dz)-s.yaw)),target=d<28||Math.abs(error)>.3?7:13,oldx=s.x,oldz=s.z;
drive.stepDrive(s,p,{gas:s.speed<target,brake:s.speed>target+1,steer:Math.max(-1,Math.min(1,error*2)),hand:false},dt,{wet:i/(120*drive.PHYSICS_HZ),paved:true},hit);distance+=Math.hypot(s.x-oldx,s.z-oldz);if(s.impact>3)impacts++;
assert.ok(Object.values(s).every(Number.isFinite));assert.ok(s.speed<=p.max+.001);if(i%12===0)assert.ok(Object.values(sound.audioParameters(s,p,.7,[{x:s.x+10,z:s.z+10,vx:4,vz:10}])).every(Number.isFinite))}
assert.ok(distance>1000);assert.equal(impacts,0);runs.push({car,distance:Math.round(distance),impacts,steps:120*drive.PHYSICS_HZ})}
console.log(JSON.stringify({status:'PASS',collisionSamples:count,tourSamples:tourCount,geometryParts:parts.length,runs},null,2));
