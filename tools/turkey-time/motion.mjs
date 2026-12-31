import {clamp} from './engine.mjs';
const degDiff=(a,b)=>((a-b+540)%360)-180;
export class MotionInput {
  constructor(onUpdate=()=>{}){
    this.onUpdate=onUpdate;this.enabled=false;this.armed=false;this.seenMotion=false;
    this.orientation={alpha:0,beta:0,gamma:0};this.neutral={...this.orientation};
    this.mag=0;this.rot=0;this.peak=0;this.peakRot=0;this.signedRot=0;this.last=0;
    this.onMotion=e=>this.measure(e);this.onOrientation=e=>this.orient(e);
  }
  async enable(){
    if(!globalThis.isSecureContext)throw new Error('Motion sensors require HTTPS.');
    const D=globalThis.DeviceMotionEvent,O=globalThis.DeviceOrientationEvent;
    if(!D)throw new Error('Motion sensors are not available. Use manual controls.');
    // iOS requires the permission request to be called directly during a tap.
    const calls=[];
    if(typeof D.requestPermission==='function')calls.push(Promise.resolve(D.requestPermission()));
    if(typeof O?.requestPermission==='function')calls.push(Promise.resolve(O.requestPermission()));
    const results=await Promise.allSettled(calls);
    if(results.length&&(results[0].status!=='fulfilled'||results[0].value==='denied'))throw new Error('Motion permission was denied. Use manual bowling or try Safari settings.');
    if(!this.enabled){
      addEventListener('devicemotion',this.onMotion,{passive:true});
      addEventListener('deviceorientation',this.onOrientation,{passive:true});
    }
    this.enabled=true;this.calibrate();this.onUpdate(this);
  }
  disable(){removeEventListener('devicemotion',this.onMotion);removeEventListener('deviceorientation',this.onOrientation);this.enabled=false;this.cancel();}
  calibrate(){this.neutral={...this.orientation};this.peak=0;this.peakRot=0;this.signedRot=0;this.onUpdate(this);}
  orient(e){
    for(const k of ['alpha','beta','gamma'])if(typeof e[k]==='number'&&Number.isFinite(e[k]))this.orientation[k]=e[k];
    this.onUpdate(this);
  }
  measure(e){
    const a=e.acceleration;const ag=e.accelerationIncludingGravity;
    const xyz=v=>v&&['x','y','z'].some(k=>typeof v[k]==='number')?Math.hypot(Number(v.x)||0,Number(v.y)||0,Number(v.z)||0):null;
    const linear=xyz(a),gravity=xyz(ag);
    if(linear===null&&gravity===null)return;
    this.seenMotion=true;this.mag=linear??Math.abs(gravity-9.81);
    const r=e.rotationRate||{};const signed=Number(r.gamma)||0;
    this.rot=Math.hypot(Number(r.alpha)||0,Number(r.beta)||0,signed);
    if(this.armed){this.peak=Math.max(this.peak,this.mag);this.peakRot=Math.max(this.peakRot,this.rot);if(Math.abs(signed)>Math.abs(this.signedRot))this.signedRot=signed;}
    this.last=performance.now();this.onUpdate(this);
  }
  get tilt(){return clamp(degDiff(this.orientation.gamma,this.neutral.gamma)/33,-1,1);}
  arm(){
    if(!this.enabled||!this.seenMotion)return false;
    this.calibrate();this.armed=true;this.armAt=performance.now();this.onUpdate(this);return true;
  }
  cancel(){this.armed=false;this.onUpdate(this);}
  release(){
    if(!this.armed)return null;this.armed=false;
    const duration=performance.now()-this.armAt;
    const recent=performance.now()-this.last<500;
    const valid=recent&&duration>100&&(this.peak>1.8||this.peakRot>75);
    const power=clamp(.24+Math.max(this.peak/16,this.peakRot/550)*.78,.18,1);
    const hook=clamp(this.signedRot/440+this.tilt*.25,-1,1);
    this.onUpdate(this);
    return valid?{power,hook}:null;
  }
}
export function bindSwing(button,motion,onShot,onHint){
  let pointer=null;
  const stop=()=>{pointer=null;motion.cancel();button.classList.remove('armed');};
  button.addEventListener('pointerdown',e=>{
    if(button.disabled||pointer!==null)return;e.preventDefault();if(!motion.arm()){onHint('Enable motion and wait for sensor data, or use Manual Bowl.');return;}
    pointer=e.pointerId;button.setPointerCapture?.(pointer);button.classList.add('armed');onHint('Swing gently, then release your thumb.');
  });
  button.addEventListener('pointerup',e=>{
    if(pointer!==e.pointerId)return;e.preventDefault();pointer=null;button.classList.remove('armed');
    const shot=motion.release();if(shot)onShot(shot);else onHint('No swing detected. Try a gentle wrist swing or Manual Bowl.');
  });
  button.addEventListener('pointercancel',stop);button.addEventListener('lostpointercapture',()=>{if(pointer!==null)stop();});
  addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}
