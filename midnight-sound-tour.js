// Wave 6: original synthesized audio, no downloaded audio assets.
export const ENGINES=[
 {idle:850,red:8200,cyl:8,shape:'sawtooth',tone:520},
 {idle:950,red:9000,cyl:6,shape:'triangle',tone:700},
 {idle:800,red:7200,cyl:4,shape:'sawtooth',tone:620},
 {idle:650,red:5800,cyl:8,shape:'triangle',tone:390}
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function audioParameters(s,profile,rain,traffic=[]){
 const e=ENGINES[s.car]||ENGINES[0],speed=Math.abs(s.speed||0),gear=Math.max(1,s.gear||1),ratio=clamp(speed/profile.max,0,1),throttle=clamp(s.throttle||0,0,1);
 const rpm=clamp(e.idle+(e.red-e.idle)*clamp(ratio*6/gear*.75+throttle*.18,0,1),e.idle,e.red);
 const slip=clamp((Math.abs(s.slipAngle||0)-.08)*1.45,0,1)*clamp(speed/12,0,1);
 let passing=0,pan=0,doppler=0;
 for(const t of traffic){const dx=t.x-s.x,dz=t.z-s.z,d=Math.hypot(dx,dz);if(d>45||d<.01)continue;const strength=(1-d/45)**2;if(strength>passing){passing=strength;pan=clamp((dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw))/Math.max(5,d),-1,1);doppler=clamp(((t.vx||0)-(s.vx||0))*dx/d+((t.vz||0)-(s.vz||0))*dz/d,-30,30)}}
 return {rpm,engineHz:rpm*e.cyl/120,engineGain:.035+throttle*.065+ratio*.035,engineFilter:e.tone+rpm*.20,tireGain:slip*.13,roadGain:ratio*.032,rainGain:clamp(rain,0,1)*.09,cityGain:.027,trafficGain:passing*.065,trafficHz:clamp(105-doppler*2,45,190),pan};
}
export function createAudio(AudioContext){
 const ctx=new AudioContext(),master=ctx.createGain(),compressor=ctx.createDynamicsCompressor();master.gain.value=0;compressor.threshold.value=-16;compressor.ratio.value=5;master.connect(compressor);compressor.connect(ctx.destination);
 const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=noise.getChannelData(0);let seed=166;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1}
 const nodes=[];
 function voice(type,filterType,frequency,noiseVoice=false,stereo=false){const source=noiseVoice?ctx.createBufferSource():ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();filter.type=filterType;filter.frequency.value=frequency;gain.gain.value=0;if(noiseVoice){source.buffer=noise;source.loop=true}else{source.type=type;source.frequency.value=80}source.connect(filter);filter.connect(gain);let pan=null;if(stereo&&ctx.createStereoPanner){pan=ctx.createStereoPanner();gain.connect(pan);pan.connect(master)}else gain.connect(master);source.start();nodes.push(source);return{source,filter,gain,pan}}
 const engine=voice('sawtooth','lowpass',900),sub=voice('triangle','lowpass',320),tires=voice(null,'bandpass',1050,true),road=voice(null,'lowpass',370,true),rain=voice(null,'highpass',1900,true),hum=voice('sine','lowpass',130),passing=voice('triangle','lowpass',500,false,true);
 tires.filter.Q.value=.75;rain.filter.Q.value=.25;hum.source.frequency.value=47;
 let enabled=false,volume=.65,lastCar=-1;
 const set=(param,v,tau=.075)=>param.setTargetAtTime(v,ctx.currentTime,tau);
 function mute(){set(master.gain,0,.05)}
 function setEnabled(v){enabled=!!v;if(enabled)ctx.resume().catch(()=>{});else mute()}
 function setVolume(v){volume=clamp(Number(v)||0,0,1)}
 function tick(s,p,weather,traffic,active,tour=false){
  if(!enabled||!active||ctx.state!=='running'){mute();return}
  const a=audioParameters(s,p,weather,traffic);if(lastCar!==s.car){lastCar=s.car;engine.source.type=(ENGINES[s.car]||ENGINES[0]).shape}
  set(master.gain,volume);set(engine.source.frequency,a.engineHz);set(engine.filter.frequency,a.engineFilter);set(engine.gain.gain,tour?0:a.engineGain);
  set(sub.source.frequency,a.engineHz*.5);set(sub.gain.gain,tour?0:a.engineGain*.42);set(tires.gain.gain,tour?0:a.tireGain);set(road.gain.gain,tour?0:a.roadGain);set(rain.gain.gain,a.rainGain);set(hum.gain.gain,a.cityGain);
  set(passing.source.frequency,a.trafficHz);set(passing.gain.gain,a.trafficGain);if(passing.pan)set(passing.pan.pan,a.pan);
 }
 function dispose(){for(const n of nodes){try{n.stop()}catch{}}ctx.close().catch(()=>{})}
 return {ctx,setEnabled,setVolume,tick,mute,dispose};
}
// Continuous, looping city fly-through. Coordinates match the existing road grid.
// Catmull-Rom interpolation produces smooth camera position and aim without touching the player's car.
export const TOUR_POINTS=[
 [0,8,-360],[0,7,0],[240,8,0],[240,8,240],[480,8,240],[480,9,360],[0,10,360],[-360,8,360],[-360,7,-360],[0,8,-360]
];
export const TOUR_DURATION=150;
// Round each road intersection inside a 7m radius; interpolate by arc length.
const path=[];
const points=TOUR_POINTS.slice(0,-1),n=points.length;
function lerp(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t)}
function corner(a,b,r){return lerp(b,a,Math.min(.45,r/Math.hypot(a[0]-b[0],a[2]-b[2])))}
for(let i=0;i<n;i++){const b=points[i],a=corner(points[(i+n-1)%n],b,7),c=corner(points[(i+1)%n],b,7);
 for(let j=0;j<=16;j++){const t=j/16;path.push(lerp(lerp(a,b,t),lerp(b,c,t),t))}}
path.push(path[0]);const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(...path[i].map((v,k)=>v-path[i-1][k])));
const length=lengths[lengths.length-1];
function sample(distance){let d=((distance%length)+length)%length,i=1;while(i<lengths.length-1&&lengths[i]<d)i++;return lerp(path[i-1],path[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1))}
export function tourSample(seconds){const progress=((seconds%TOUR_DURATION)+TOUR_DURATION)%TOUR_DURATION/TOUR_DURATION,d=progress*length,pos=sample(d),target=sample(d+27);target[1]=Math.max(2,target[1]-4);return {pos,target,progress}}
