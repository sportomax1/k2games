// Animal-specific arcade challenges. No remote assets or game libraries.
export class MiniGames{
 constructor(done){
  this.done=done;this.el=id=>document.getElementById(id);this.canvas=this.el('miniCanvas');this.ctx=this.canvas.getContext('2d');this.content=this.el('miniContent');this.board=this.el('miniBoard');this.action=this.el('miniAction');
  this.action.addEventListener('click',()=>this.press());this.el('miniQuit').addEventListener('click',()=>this.finish(false,true));
  this.canvas.addEventListener('pointerdown',e=>{e.preventDefault();this.canvas.setPointerCapture(e.pointerId);this.pointer(e,true)});
  this.canvas.addEventListener('pointermove',e=>{if(e.buttons||e.pointerType==='touch')this.pointer(e,false)});
  this.canvas.addEventListener('pointerup',()=>this.hold=0);this.canvas.addEventListener('pointercancel',()=>this.hold=0);
  this.keys=new Set();this.active=false;this.last=0;this.frame=0;
 }
 start(a){
  this.a=a;this.kind=a.game;this.active=true;this.state='ready';this.hold=0;this.keys.clear();this.score=0;this.misses=0;this.t=0;this.round=0;this.x=230;this.target=230;this.aimX=230;this.aimY=115;this.objects=[];this.next=.5;this.pos=0;this.seq=[];this.input=[];this.shown=-1;this.charge=0;this.balance=0;this.safeTime=0;
  this.el('miniOverlay').classList.add('show');this.el('miniSpecies').textContent=a.name+' · Day activity';this.el('miniTitle').textContent=a.title;this.el('miniInstructions').textContent=a.tip;
  this.el('miniStatus').textContent='Ready?';this.content.innerHTML='';this.canvas.style.display='none';this.action.style.display='block';this.action.textContent='Start';this.last=performance.now();this.render();cancelAnimationFrame(this.frame);this.frame=requestAnimationFrame(t=>this.loop(t));
 }
 keyDown(k){if(!this.active)return false;if(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s'].includes(k)){this.keys.add(k);return true}if(k===' '||k==='enter'||k==='e'){this.press();return true}if(/^[1-6]$/.test(k)){this.choose(+k-1);return true}return false}
 keyUp(k){this.keys.delete(k)}
 press(){
  if(!this.active)return;
  if(this.state==='ready'){this.state='play';this.t=0;this.action.textContent='';this.content.innerHTML='';if(['catch','slalom','aim','balance'].includes(this.kind)){this.canvas.style.display='block';this.action.style.display='none'}else if(this.kind==='timing'){this.action.textContent='Hit!';this.setupTiming()}else if(this.kind==='power'){this.action.textContent='Tap!'}else if(this.kind==='sequence'){this.action.style.display='none';this.sequence()}else if(this.kind==='sort'){this.action.style.display='none';this.sort()}return}
  if(this.state==='result'){this.finish(this.success);return}
  if(this.state!=='play')return;
  if(this.kind==='timing'){const p=(Math.sin(this.t*(3.9+this.round*.45))+1)*.5;if(Math.abs(p-this.center)<.13)this.score++;this.round++;if(this.round>=5)this.result(this.score>=3);else this.setupTiming()}
  if(this.kind==='aim'){this.hitAim(this.aimX,this.aimY);return}
  if(this.kind==='power'){this.charge=Math.min(100,this.charge+9.5);this.score=Math.max(this.score,this.charge);if(this.charge>=100)this.result(true)}
 }
 setupTiming(){this.center=.22+Math.random()*.56;this.content.innerHTML='<div class="track" style="width:100%;min-width:180px"><div class="zone"></div><div class="needle"></div></div>';this.content.style.width='100%';this.content.querySelector('.zone').style.left=((this.center-.13)*100)+'%';this.content.querySelector('.zone').style.width='26%'}
 choices(labels){this.content.innerHTML='<div class="miniChoices">'+labels.map((l,i)=>'<button class="miniChoice" data-i="'+i+'">'+l+'</button>').join('')+'</div>';this.content.style.width='100%';this.content.querySelectorAll('button').forEach(b=>b.onclick=()=>this.choose(+b.dataset.i))}
 sequence(){this.seq=Array.from({length:3+this.round},()=>Math.floor(Math.random()*4));this.input=[];this.showStart=this.t;this.state='show';this.choices(this.a.id==='parrot'?['♪','♫','♩','♬']:['🍃','🌿','🌱','🍀']);this.el('miniStatus').textContent='Watch the sequence'}
 sort(){let opts=['🍎','🍇','🥕','🍌','🥜','🍓'];let target=opts[Math.floor(Math.random()*opts.length)];let others=opts.filter(e=>e!==target).sort(()=>Math.random()-.5).slice(0,2);let labels=[target,...others].sort(()=>Math.random()-.5);this.answer=labels.indexOf(target);this.choices(labels);this.el('miniStatus').textContent='Match '+target+' · '+this.round+'/6'}
 choose(i){
  if(this.state!=='play')return;
  if(this.kind==='sequence'){if(i<0||i>3)return;if(i!==this.seq[this.input.length]){this.misses++;this.round++;if(this.round>=3)this.result(this.score>=2);else this.sequence();return}this.input.push(i);this.el('miniStatus').textContent='Repeat '+this.input.length+'/'+this.seq.length;if(this.input.length===this.seq.length){this.score++;this.round++;if(this.round>=3)this.result(this.score>=2);else this.sequence()}}
  if(this.kind==='sort'){if(i<0||i>2)return;if(i===this.answer)this.score++;this.round++;if(this.round===6)this.result(this.score>=4);else this.sort()}
 }
 pointer(e,down){if(this.state!=='play')return;let r=this.canvas.getBoundingClientRect(),x=(e.clientX-r.left)*460/r.width,y=(e.clientY-r.top)*230/r.height;
  if(this.kind==='aim'){this.aimX=x;this.aimY=y;if(down)this.hitAim(x,y)}
  if(this.kind==='balance'){this.hold=x<230?-1:1;return}
  if(this.kind==='catch'||this.kind==='slalom')this.target=Math.max(25,Math.min(435,x));
 }
 hitAim(x,y){let ob=this.objects.find(o=>Math.hypot(o.x-x,o.y-y)<o.r+10);if(ob){this.objects.splice(this.objects.indexOf(ob),1);this.score++;if(this.score>=8)this.result(true)}}
 loop(now){
  if(!this.active)return;let dt=Math.min(.05,(now-this.last)/1000);this.last=now;
  if(this.state==='play'||this.state==='show'){this.t+=dt;this.update(dt)}
  this.render();this.frame=requestAnimationFrame(t=>this.loop(t))
 }
 update(dt){
  let k=this.kind;if(this.state==='show'){let n=Math.floor((this.t-this.showStart)/.7),lit=this.content.querySelectorAll('button');lit.forEach((b,i)=>b.classList.toggle('lit',n<this.seq.length&&i===this.seq[n]&&((this.t-this.showStart)% .7)<.48));if(n>=this.seq.length){this.state='play';this.el('miniStatus').textContent='Your turn · repeat '+this.seq.length+' calls';lit.forEach(b=>b.classList.remove('lit'))}return}
  if(k==='timing'){let p=(Math.sin(this.t*(3.9+this.round*.45))+1)*.5;let n=this.content.querySelector('.needle');if(n)n.style.left=(p*100)+'%';this.el('miniStatus').textContent='Perfect '+this.score+' · Attempt '+(this.round+1)+'/5'}
  if(k==='power'){this.charge=Math.max(0,this.charge-dt*10);if(this.t>=8)this.result(false);this.content.innerHTML='<div style="width:100%"><div class="track"><div class="zone" style="left:0;width:'+this.charge+'%;background:#e0b96d"></div></div><p style="text-align:center">Strength '+Math.round(this.charge)+'% · '+Math.max(0,8-this.t).toFixed(1)+'s</p></div>';this.content.style.width='100%';this.el('miniStatus').textContent='Reach 100% before time runs out'}
  if(k==='catch'||k==='slalom'){
   let key=(this.keys.has('arrowright')||this.keys.has('d')?1:0)-(this.keys.has('arrowleft')||this.keys.has('a')?1:0);if(key)this.target=Math.max(25,Math.min(435,this.target+key*310*dt));this.x+=(this.target-this.x)*Math.min(1,dt*15);
   if(this.t>=this.next){this.next=this.t+(k==='catch'?.66:1.0);this.objects.push({x:45+Math.random()*370,y:-15,r:k==='catch'?13:34})}
   for(let o of this.objects)o.y+=dt*(k==='catch'?104+this.t*2:99+this.t*3);
   for(let o of [...this.objects])if(o.y>190){if(Math.abs(o.x-this.x)<(k==='catch'?41:54))this.score++;else this.misses++;this.objects.splice(this.objects.indexOf(o),1)}
   if(this.score>=8)this.result(true);else if(this.misses>=5||this.t>18)this.result(false);
   this.el('miniStatus').textContent='Score '+this.score+'/8 · Missed '+this.misses+'/5'
  }
  if(k==='aim'){let dx=(this.keys.has('arrowright')||this.keys.has('d')?1:0)-(this.keys.has('arrowleft')||this.keys.has('a')?1:0),dy=(this.keys.has('arrowdown')||this.keys.has('s')?1:0)-(this.keys.has('arrowup')||this.keys.has('w')?1:0);this.aimX=Math.max(0,Math.min(460,this.aimX+dx*220*dt));this.aimY=Math.max(0,Math.min(230,this.aimY+dy*220*dt));if(this.t>=this.next){this.next=this.t+.63;this.objects.push({x:40+Math.random()*380,y:35+Math.random()*155,r:17+Math.random()*8,born:this.t})}this.objects=this.objects.filter(o=>this.t-o.born<2.1);if(this.t>14)this.result(false);this.el('miniStatus').textContent='Targets '+this.score+'/8 · '+Math.max(0,14-this.t).toFixed(1)+'s'}
  if(k==='balance'){let key=(this.keys.has('arrowright')||this.keys.has('d')?1:0)-(this.keys.has('arrowleft')||this.keys.has('a')?1:0);this.balance+=dt*(Math.sin(this.t*2.5)*.42+Math.sin(this.t*.88)*.38+(key||this.hold)*.92);this.balance=Math.max(-1,Math.min(1,this.balance));if(Math.abs(this.balance)<.34)this.safeTime+=dt;this.el('miniStatus').textContent='Balanced '+this.safeTime.toFixed(1)+'/7s · '+Math.max(0,13-this.t).toFixed(1)+'s left';if(this.safeTime>=7)this.result(true);else if(this.t>13)this.result(false)}
 }
 render(){
  if(this.canvas.style.display==='none'||this.state!=='play')return;let c=this.ctx,k=this.kind;c.clearRect(0,0,460,230);let gr=c.createLinearGradient(0,0,0,230);gr.addColorStop(0,'#233e32');gr.addColorStop(1,'#0e251e');c.fillStyle=gr;c.fillRect(0,0,460,230);
  if(k==='catch'||k==='slalom'){c.fillStyle='#ffffff19';for(let i=1;i<5;i++)c.fillRect(i*92,0,1,230);c.fillStyle='#e8c58b';c.fillRect(0,199,460,2);for(let o of this.objects){if(k==='catch'){c.font='30px system-ui';c.textAlign='center';c.fillText(this.a.id==='bear'?'🐟':'🍌',o.x,o.y+9)}else{c.fillStyle='#c4c99f';c.fillRect(o.x-49,o.y-16,12,32);c.fillRect(o.x+37,o.y-16,12,32);c.strokeStyle='#c4c99f66';c.strokeRect(o.x-37,o.y-10,74,20)}}c.fillStyle='#dfb574';c.beginPath();c.roundRect(this.x-31,201,62,19,6);c.fill();c.font='22px system-ui';c.textAlign='center';c.fillText(k==='catch'?'🧺':this.a.emoji,this.x,198)}
  if(k==='aim'){for(let o of this.objects){let fade=Math.max(.25,1-(this.t-o.born)/2.1);c.globalAlpha=fade;c.beginPath();c.fillStyle='#a8c6ba';c.arc(o.x,o.y,o.r,0,Math.PI*2);c.fill();c.lineWidth=3;c.strokeStyle='#e6d3a3';c.stroke();c.fillStyle='#e7ba76';c.beginPath();c.arc(o.x,o.y,o.r*.45,0,Math.PI*2);c.fill()}c.globalAlpha=1;c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(this.aimX,this.aimY,9,0,Math.PI*2);c.moveTo(this.aimX-15,this.aimY);c.lineTo(this.aimX+15,this.aimY);c.moveTo(this.aimX,this.aimY-15);c.lineTo(this.aimX,this.aimY+15);c.stroke()}
  if(k==='balance'){c.fillStyle='#ffffff1f';c.beginPath();c.roundRect(30,91,400,48,10);c.fill();c.fillStyle='#a5bf8f';c.fillRect(162,91,136,48);c.fillStyle='#e6b96f';c.beginPath();c.arc(230+this.balance*180,115,13,0,Math.PI*2);c.fill();c.fillStyle='#f9edce';c.font='14px system-ui';c.textAlign='center';c.fillText('HOLD LEFT',80,185);c.fillText('HOLD RIGHT',380,185);c.font='38px system-ui';c.fillText(this.a.emoji,230,65)}
 }
 result(win){this.state='result';this.success=win;this.el('miniStatus').textContent=win?'Challenge complete!':'Keep practicing!';this.canvas.style.display='none';this.content.innerHTML='<div style="font-size:38px;text-align:center">'+(win?'★':'↻')+'</div><p style="text-align:center">'+(win?'You earned keeper trust and energy.':'You still earned a little trust for trying.')+'</p>';this.action.style.display='block';this.action.textContent='Continue'}
 finish(win,cancel=false){if(!this.active)return;this.active=false;cancelAnimationFrame(this.frame);this.el('miniOverlay').classList.remove('show');this.done(win,cancel,this.a)}
}
