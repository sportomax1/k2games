// Bowling rules and deterministic fixed-step pin physics. Coordinates are metres.
export const LANE = { half: .533, head: 18.29, end: 20.1, ballR: .108, pinR: .059 };
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const MODES = {
  classic: { name: 'Classic', frames: 10 }, blitz: { name: 'Blitz', frames: 5 },
  challenge: { name: 'Daily Shot', frames: 0 }, endless: { name: 'Endless', frames: 0 }
};
export function makeFrames(n) { return Array.from({length:n}, () => []); }
export function frameComplete(rolls, final) {
  if (!rolls.length) return false;
  if (!final) return rolls[0] === 10 || rolls.length >= 2;
  if (rolls.length < 2) return false;
  return rolls[0] === 10 || rolls[0]+rolls[1] === 10 ? rolls.length >= 3 : true;
}
export function nextRack(rolls, final) {
  if (!final) return false;
  return (rolls.length === 1 && rolls[0] === 10) ||
    (rolls.length === 2 && (rolls[1] === 10 || (rolls[0] !== 10 && rolls[0]+rolls[1]===10)));
}
export function scoreFrames(frames) {
  let sum=0, pending=false;
  return frames.map((r,i) => {
    let value=null;
    const final=i===frames.length-1;
    if (final) { if(frameComplete(r,true)) value=r.reduce((a,b)=>a+b,0); }
    else if(r.length) {
      const following=frames.slice(i+1).flat();
      if(r[0]===10) { if(following.length>=2) value=10+following[0]+following[1]; }
      else if(r.length>=2 && r[0]+r[1]===10) { if(following.length) value=10+following[0]; }
      else if(r.length>=2) value=r[0]+r[1];
    }
    if(value===null) pending=true;
    if(pending) return null;
    sum+=value; return sum;
  });
}
export function rollSymbols(r, final) {
  return r.map((n,j)=>{
    if(j===1 && r[0]!==10 && r[0]+n===10) return '/';
    if(final && j===2 && r[0]===10 && r[1]!==10 && r[1]+n===10) return '/';
    return n===10?'X':n===0?'–':String(n);
  });
}
export function freshCareer(raw={}) {
  const number=(v)=>Number.isFinite(Number(v))?Math.max(0,Math.floor(Number(v))):0;
  const best=number(raw.best);
  return {best, games:number(raw.games), strikes:number(raw.strikes), shots:number(raw.shots),
    spares:number(raw.spares), xp:number(raw.xp), sound:raw.sound!==false,
    ball:['ocean','ruby','gold','midnight'].includes(raw.ball)?raw.ball:'ocean',
    camera:['lane','follow','deck'].includes(raw.camera)?raw.camera:'follow',
    records: {classic:Math.max(best,number(raw.records?.classic)),blitz:number(raw.records?.blitz),
      challenge:number(raw.records?.challenge),endless:number(raw.records?.endless)},
    daily:raw.daily && typeof raw.daily==='object'?raw.daily:{} };
}
export function makeRack(pattern='full') {
  let pins=[];
  for(let row=0,id=1;row<4;row++) for(let i=0;i<=row;i++,id++){
    if(pattern==='split' && id!==7 && id!==10) continue;
    const x=(i-row/2)*.305, z=LANE.head+row*.264;
    pins.push({id,x,z,vx:0,vz:0,down:false,active:true,tip:0,dx:0,dz:1});
  }
  return pins;
}
export class Bowling {
  constructor(career, emit=()=>{}) {
    this.career=career; this.emit=emit; this.mode='classic'; this.phase='menu'; this.paused=false;
    this.frames=makeFrames(10); this.controls={position:0,aim:.08,hook:0}; this.pins=makeRack();
    this.power=.35; this.dir=1; this.ball={x:0,z:-.32,y:LANE.ballR,angle:0,side:0,gutter:false};
    this.accum=0; this.replay=[]; this.lastReplay=[]; this.replayClock=0;
    this.frame=0;this.streak=0;this.lives=3;this.attempts=3;this.shots=0;this.strikes=0;this.spares=0;this.points=0;
  }
  start(mode=this.mode) {
    this.mode=MODES[mode]?mode:'classic';this.phase='aim';this.paused=false;this.frame=0;
    this.frames=makeFrames(MODES[this.mode].frames);this.streak=0;this.lives=3;this.attempts=3;this.points=0;
    this.shots=0;this.strikes=0;this.spares=0;this.xpStart=this.career.xp;this.lastReplay=[];this.accum=0;
    this.rack(this.mode==='challenge'?'split':'full');this.emit('change');
  }
  rack(pattern) {
    this.pins=makeRack(pattern);this.ready();
  }
  ready() {
    this.phase='aim';this.power=.30;this.dir=1;this.ball={x:this.controls.position*.42,z:-.32,y:LANE.ballR,angle:0,side:0,gutter:false};
    this.startPins=this.standing(); this.emit('change');
  }
  set(name,value) {
    if(!Object.hasOwn(this.controls,name) || !Number.isFinite(value)) return;
    this.controls[name]=clamp(value,-1,1);if(this.phase==='aim')this.ball.x=this.controls.position*.42;
  }
  launch(power=this.power,hook=this.controls.hook,aim=this.controls.aim) {
    if(this.phase!=='aim'||this.paused) return false;
    power=clamp(Number.isFinite(power)?power:.65,.18,1);hook=clamp(Number.isFinite(hook)?hook:0,-1,1);
    aim=clamp(Number.isFinite(aim)?aim:0,-1,1);
    const x=this.controls.position*.42, target=aim*.49, vz=5.2+power*4.8;
    this.ball={x,z:-.32,y:LANE.ballR,vx:(target-x)/18.6*vz,vz,angle:0,side:0,gutter:false,hook,hit:false};
    this.lastPower=power;this.lastSpeed=vz;this.phase='rolling';this.elapsed=0;this.settleTime=0;this.replay=[];this.replayClock=0;this.snapshot();this.emit('launch',{power,speed:vz,hook});
    return true;
  }
  standing() {return this.pins.filter(p=>p.active&&!p.down).length;}
  get score() {
    if(this.phase==='over' && this.mode==='challenge')return this.finalScore;
    if(this.mode==='challenge')return this.points;
    if(this.mode==='endless')return this.career.xp-(this.xpStart??this.career.xp);
    return scoreFrames(this.frames).filter(n=>n!==null).at(-1)??0;
  }
  get rawPins(){return this.frames.flat().reduce((a,b)=>a+b,0);}
  snapshot() {
    this.replay.push({ball:{...this.ball},pins:this.pins.map(p=>({...p}))});
  }
  tick(dt) {
    if(this.paused||!Number.isFinite(dt))return;
    dt=clamp(dt,0,.1);
    if(this.phase==='aim'){
      this.power+=this.dir*dt*.85;
      if(this.power>=1){this.power=1;this.dir=-1;}else if(this.power<=.18){this.power=.18;this.dir=1;}
      return;
    }
    if(this.phase==='between'){
      this.delay-=dt;if(this.delay<=0){const action=this.afterRoll;this.afterRoll=null;action?.();}return;
    }
    if(!['rolling','settling'].includes(this.phase))return;
    this.accum+=dt;
    const h=1/240;
    while(this.accum>=h && ['rolling','settling'].includes(this.phase)){this.accum-=h;this.physics(h);}
  }
  knock(p,dx,dz) {
    if(p.down)return;
    p.down=true;const len=Math.hypot(dx,dz)||1;p.dx=dx/len;p.dz=dz/len;
  }
  physics(h) {
    const b=this.ball;this.elapsed+=h;
    let impact=0;
    if(this.phase==='rolling'){
      const accel=b.hook*clamp((b.z-7)/10,0,1)*.55;
      if(!b.gutter){b.vx+=accel*h;b.x+=b.vx*h;}
      b.z+=b.vz*h;b.angle+=Math.hypot(b.vx,b.vz)*h/LANE.ballR;b.side+=b.hook*h*4;
      if(!b.gutter && Math.abs(b.x)>LANE.half+.018){
        b.gutter=true;b.gutterSide=Math.sign(b.x);this.emit('gutter');
      }
      if(b.gutter){b.x+=(b.gutterSide*.66-b.x)*Math.min(1,h*13);b.y+=(.03-b.y)*Math.min(1,h*7);b.vx=0;}
      b.vz*=Math.exp(-.046*h);
      if(!b.gutter) for(const p of this.pins){
        if(!p.active)continue;
        const dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz),min=LANE.ballR+LANE.pinR;
        if(d>1e-7&&d<min){
          const nx=dx/d,nz=dz/d,closing=(b.vx-p.vx)*nx+(b.vz-p.vz)*nz;
          const overlap=min-d;p.x+=nx*overlap*.87;p.z+=nz*overlap*.87;b.x-=nx*overlap*.13;b.z-=nz*overlap*.13;
          if(closing>0){
            // 6.5kg ball, 1.55kg pins; a spring-like restitution impulse.
            const impulse=closing*1.39/(1/6.5+1/1.55);
            p.vx+=nx*impulse/1.55;p.vz+=nz*impulse/1.55;b.vx-=nx*impulse/6.5;b.vz-=nz*impulse/6.5;
            if(closing>.42)this.knock(p,nx,nz);impact=Math.max(impact,closing);b.hit=true;
          }
        }
      }
      if(b.z>LANE.end+.22||b.vz<.7||this.elapsed>7){
        this.phase='settling';this.settleTime=0;
      }
    }else this.settleTime+=h;
    for(const p of this.pins){
      if(!p.active)continue;
      p.x+=p.vx*h;p.z+=p.vz*h;
      const friction=p.down?1.85:3.5;
      p.vx*=Math.exp(-friction*h);p.vz*=Math.exp(-friction*h);
      if(p.down)p.tip=Math.min(1.48,p.tip+h*6.7);
      if(Math.abs(p.x)>LANE.half+.08||p.z>LANE.end+.08||p.z<LANE.head-.75)this.knock(p,p.vx||p.x,p.vz||1);
      // Deck kickbacks: a felled pin may ricochet off a sideboard or backstop.
      // This makes corner-to-corner splits physically achievable rather than a scripted win.
      if(p.down&&p.z>LANE.head-.34&&p.z<LANE.end+.14&&Math.abs(p.x)>.675&&p.x*p.vx>0){
        p.x=Math.sign(p.x)*.675;p.vx*=-.78;p.vz*=.82;
      }
      if(p.down&&p.z>LANE.end+.08&&p.vz>0){p.z=LANE.end+.08;p.vz*=-.62;p.vx*=.85;}
      if(Math.abs(p.x)>.98||p.z>LANE.end+1.05){p.active=false;p.down=true;}
    }
    for(let i=0;i<this.pins.length;i++)for(let j=i+1;j<this.pins.length;j++){
      const a=this.pins[i],p=this.pins[j];if(!a.active||!p.active)continue;
      // Tipping pins sweep out additional space along the fall direction.
      const ax=a.x+a.dx*.095*Math.sin(a.tip),az=a.z+a.dz*.095*Math.sin(a.tip);
      const px=p.x+p.dx*.095*Math.sin(p.tip),pz=p.z+p.dz*.095*Math.sin(p.tip);
      const dx=px-ax,dz=pz-az,d=Math.hypot(dx,dz),min=.118+(Math.sin(a.tip)+Math.sin(p.tip))*.040;
      if(d<1e-7||d>=min)continue;
      const nx=dx/d,nz=dz/d,sep=(min-d)*.38;
      a.x-=nx*sep;a.z-=nz*sep;p.x+=nx*sep;p.z+=nz*sep;
      const closing=(a.vx-p.vx)*nx+(a.vz-p.vz)*nz;
      if(closing>.015){
        const imp=closing*.77;
        a.vx-=nx*imp;a.vz-=nz*imp;p.vx+=nx*imp;p.vz+=nz*imp;
        if(closing>.39){this.knock(a,-nx,-nz);this.knock(p,nx,nz);impact=Math.max(impact,closing);}
      }else if(a.down!==p.down&&min-d>.016){
        // A pin's falling body can knock over a neighboring standing pin.
        const moving=a.down?a:p,target=a.down?p:a;
        if(moving.tip>.18&&moving.tip<1.35){
          this.knock(target,a.down?nx:-nx,a.down?nz:-nz);
          target.vx+=(a.down?nx:-nx)*.32;target.vz+=(a.down?nz:-nz)*.32;impact=Math.max(impact,.45);
        }
      }
    }
    if(impact>.35)this.emit('impact',impact);
    this.replayClock+=h;if(this.replayClock>=1/30){this.replayClock-=1/30;this.snapshot();}
    if(this.phase==='settling'&&this.settleTime>1.05){this.snapshot();this.lastReplay=this.replay;this.completeRoll();}
  }
  completeRoll() {
    const n=clamp(this.startPins-this.standing(),0,this.startPins), strike=this.startPins===10&&n===10;
    this.shots++;this.career.shots++;let spare=false;
    if(strike){this.streak++;this.strikes++;this.career.strikes++;this.career.xp+=this.mode==='blitz'?30:15;}
    else{this.streak=0;this.career.xp+=n*(this.mode==='blitz'?2:1);}
    this.phase='between';this.delay=1.12;let done=false,title='GAME COMPLETE';
    if(this.mode==='challenge'){
      this.attempts--;this.points=Math.max(this.points,n*50);
      done=n===2||this.attempts===0;title=n===2?'SPLIT CONVERTED!':'CHALLENGE OVER';
      this.afterRoll=done?()=>this.finish(title):()=>this.rack('split');
    }else if(this.mode==='endless'){
      if(!strike)this.lives--;done=this.lives===0;
      this.afterRoll=done?()=>this.finish('RUN ENDED'):()=>this.rack('full');
    }else{
      const r=this.frames[this.frame],final=this.frame===this.frames.length-1;r.push(n);
      spare=(r.length===2&&r[0]!==10&&r[0]+r[1]===10)||
        (final&&r.length===3&&r[0]===10&&r[1]!==10&&r[1]+r[2]===10);
      if(spare){this.spares++;this.career.spares++;this.career.xp+=this.mode==='blitz'?20:10;}
      if(frameComplete(r,final)){
        if(final){this.afterRoll=()=>this.finish(title);done=true;}
        else this.afterRoll=()=>{this.frame++;this.rack('full');};
      }else if(nextRack(r,final))this.afterRoll=()=>this.rack('full');
      else this.afterRoll=()=>{this.pins.forEach(p=>{if(p.down)p.active=false;else {p.vx=0;p.vz=0;}});this.ready();};
    }
    this.emit('roll',{n,strike,spare,streak:this.streak,gutter:this.ball.gutter,done});
    this.emit('change');
  }
  finish(title){
    this.finalScore=this.score;this.phase='over';
    const previous=this.career.records[this.mode]||0, record=this.finalScore>previous;
    if(record)this.career.records[this.mode]=this.finalScore;
    if(this.mode==='classic')this.career.best=Math.max(this.career.best,this.finalScore);
    if(this.mode==='challenge'){
      const day=new Date().toLocaleDateString('en-CA');this.career.daily={date:day,score:this.finalScore};
    }
    this.career.games++;this.career.level=Math.floor(this.career.xp/250)+1;
    this.emit('finish',{title,record,score:this.finalScore,shots:this.shots,strikes:this.strikes,spares:this.spares,xp:this.career.xp-this.xpStart});
    this.emit('change');
  }
}
