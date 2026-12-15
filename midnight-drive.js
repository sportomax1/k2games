// Fixed-step arcade/sim hybrid. All distances in meters, time in seconds.
export const PHYSICS_HZ=120;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const approach=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
export function resetDynamics(s){s.steering=0;s.throttle=0;s.braking=0;s.yawRate=0;s.slipAngle=0;s.longAccel=0;s.latAccel=0;s.driftChain=0;s.driftTime=0;s.driftGrace=0;s.driftMultiplier=1;s.reverseDelay=0;s.impact=0;s.gear=1}
export function stepDrive(s,p,input,dt,surface,hit){
 const gas=!!input.gas,brake=!!input.brake,hand=!!input.hand,gripScale=(1-.24*clamp(typeof surface.wet==='number'?surface.wet:Number(!!surface.wet),0,1))*(surface.paved?1:.48);
 let sx=Math.sin(s.yaw),cz=Math.cos(s.yaw),f=s.vx*sx+s.vz*cz,l=s.vx*cz-s.vz*sx,oldF=f,oldL=l;
 const speed=Math.hypot(s.vx,s.vz),speedRatio=clamp(speed/p.max,0,1);
 s.steering=approach(s.steering,clamp(input.steer||0,-1,1),input.steer?7:10,dt);
 s.throttle=approach(s.throttle,gas?1:0,gas?5.5:9,dt);
 s.braking=approach(s.braking,brake?1:0,brake?12:16,dt);
 // Stop before reverse engages, rather than abruptly changing direction.
 if(brake&&!gas&&Math.abs(f)<.45&&speed<1.3)s.reverseDelay+=dt;
 else if(!brake||gas||f>1.3)s.reverseDelay=0;
 const reverse=brake&&!gas&&(f<-.45||s.reverseDelay>.28);
 let drive=s.throttle*p.accel*.58*Math.max(.10,1-.77*speedRatio*speedRatio);
 if(gas&&f<-.4)drive=24*s.throttle;
 if(reverse)drive-=s.braking*6.5;
 else if(brake&&f>0)drive-=Math.min(f/dt,11.5*s.braking*gripScale);
 const drag=(.20+.0085*f*f/p.max)*Math.sign(f);
 f+= (drive-drag)*dt;
 if(!gas&&!reverse&&oldF>=0&&f<0)f=0;
 if(!brake&&oldF<=0&&!gas&&f>0)f=0;
 if(!gas&&!brake)f*=Math.exp(-.11*dt);
 if(!surface.paved)f*=Math.exp(-.36*dt);
 if(hand)f*=Math.exp(-.47*dt);
 f=clamp(f,-11,p.max);
 // Speed-sensitive steering, yaw inertia, rear grip saturation and countersteer.
 const speedSteer=Math.max(.23,1-speed*.011),rolling=clamp(Math.abs(f)/4,0,1);
 const turnDemand=Math.abs(s.steering)*speed*speed*.0019;
 const oversteer=clamp((turnDemand-gripScale*.95)*.65,0,.95);
 const driftBias=hand?1:oversteer;
 const desiredYaw=s.steering*p.steer*speedSteer*rolling*Math.sign(f||1)*(1+.60*driftBias);
 s.yawRate=approach(s.yawRate,desiredYaw,hand?3.5:5.8,dt);
 // Rotate velocity into new body coordinates, then limit lateral tire acceleration.
 const delta=s.yawRate*dt,co=Math.cos(delta),si=Math.sin(delta);
 const rotatedF=f*co+l*si;
 l=l*co-f*si; f=rotatedF;s.yaw=Math.atan2(Math.sin(s.yaw+delta),Math.cos(s.yaw+delta));
 const rearGrip=p.grip*gripScale*(hand?.19:1-.70*oversteer);
 const lateralLimit=9.81*gripScale*(hand?.32:1-.48*oversteer);
 const correction=clamp(-l*rearGrip,-lateralLimit,lateralLimit)*dt;
 if(Math.abs(correction)>Math.abs(l))l=0;else l+=correction;
 sx=Math.sin(s.yaw);cz=Math.cos(s.yaw);
 s.vx=sx*f+cz*l;s.vz=cz*f-sx*l;
 let mag=Math.hypot(s.vx,s.vz);if(mag>p.max){s.vx*=p.max/mag;s.vz*=p.max/mag;mag=p.max}
 let nx=s.x+s.vx*dt,nz=s.z+s.vz*dt;s.impact=0;
 if(hit(nx,nz)){
  s.impact=mag;
  if(!hit(nx,s.z)){s.x=nx;s.vz*=-.12;s.vx*=.72}
  else if(!hit(s.x,nz)){s.z=nz;s.vx*=-.12;s.vz*=.72}
  else{s.vx*=-.13;s.vz*=-.13}
  s.yawRate*=.28;
 }else{s.x=nx;s.z=nz}
 s.speed=Math.hypot(s.vx,s.vz);
 const forward=s.vx*sx+s.vz*cz,side=s.vx*cz-s.vz*sx;
 s.slipAngle=Math.atan2(side,Math.max(1,Math.abs(forward)));
 s.longAccel=approach(s.longAccel,(forward-oldF)/dt,8,dt);
 s.latAccel=approach(s.latAccel,(side-oldL)/dt+s.yawRate*forward,8,dt);
 const angle=Math.abs(s.slipAngle)*180/Math.PI;
 const drifting=forward>5&&s.speed>8&&angle>=10&&angle<75&&s.impact===0;
 if(drifting){s.driftTime+=dt;s.driftGrace=.65;s.driftMultiplier=1+Math.min(4,Math.floor(s.driftTime/1.5));s.driftChain+=dt*s.speed*angle*.065*s.driftMultiplier}
 else{s.driftGrace-=dt;if(s.driftGrace<=0&&s.driftChain>0){s.drift+=Math.round(s.driftChain);s.driftChain=0;s.driftTime=0;s.driftMultiplier=1}}
 if(s.impact>3){s.driftChain=0;s.driftTime=0;s.driftMultiplier=1;s.driftGrace=0}
 s.gear=forward<-.4?-1:s.speed<.4?0:Math.min(6,1+Math.floor(Math.abs(forward)/p.max*6));
 return {forward,side,drifting};
}
