import {Bowling, freshCareer, MODES, scoreFrames, rollSymbols, clamp} from './engine.mjs';
import {PhoneHost,controllerURL,drawQR} from './pair.mjs';
import {MotionInput,bindSwing} from './motion.mjs';

const $=id=>document.getElementById(id);
if(new URL(location.href).searchParams.has('controller')){
  const {initController}=await import('./controller.mjs');initController();
}else{
  const {Alley,FallbackAlley}=await import('./scene.mjs');
  initGame(Alley,FallbackAlley);
}
function initGame(Alley,FallbackAlley){
  $('gameApp').hidden=false;
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}};
  const career=freshCareer(read('k2TurkeyTime',{}));let quality=read('k2TurkeyTimeQuality',matchMedia('(max-width: 680px)').matches?'low':'high');
  if(!['low','high'].includes(quality))quality='high';
  const save=()=>{try{career.level=Math.floor(career.xp/250)+1;localStorage.setItem('k2TurkeyTime',JSON.stringify(career));localStorage.setItem('k2TurkeyTimeQuality',JSON.stringify(quality));}catch{}};
  const dialog=id=>$(id);
  let replay=null,selectedMode='classic',lastUi=0,lastBroadcast=0,lastFrame=performance.now(),lastImpact=0, audio=null, noise=null, scene=null,renderFailures=0,pointer=null;
  const live=new Bowling(career,handle);
  const fields=['position','aim','hook'];
  live.controls.aim=.12;
  try{scene=new Alley($('world'));scene.setQuality(quality==='high');}
  catch(e){console.warn('3D unavailable:',e);$('world').replaceChildren();scene=new FallbackAlley($('world'));$('renderNotice').hidden=false;}
  scene.setBall(career.ball);
  const motion=new MotionInput(m=>{
    $('localSensor').textContent=!m.enabled?'Sensors off':m.seenMotion?'Motion active':'Waiting for motion data';
    $('localMotionFill').style.width=(100*clamp(m.armed?Math.max(m.peak/16,m.peakRot/550):m.mag/16,0,1))+'%';
    $('localSwing').disabled=!m.enabled||!m.seenMotion||live.phase!=='aim';
    $('localCalibrate').disabled=!m.enabled;
  });
  const syncPause=()=>{
    live.paused=!!replay||['pairDialog','pauseDialog','settingsDialog','motionDialog'].some(id=>dialog(id).open);
    updateUI();broadcast();
  };
  function open(id){if(!dialog(id).open)dialog(id).showModal();syncPause();}
  function close(id){if(dialog(id).open)dialog(id).close();syncPause();}
  for(const d of document.querySelectorAll('dialog')){
    d.addEventListener('close',()=>{if(d.id==='motionDialog')motion.cancel();syncPause();});
    d.addEventListener('cancel',e=>{if(['menuDialog','resultsDialog'].includes(d.id))e.preventDefault();});
  }
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>close(b.dataset.close));
  function initAudio(){
    if(!career.sound)return;
    try{const Audio=window.AudioContext||window.webkitAudioContext;audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});
      if(!noise){noise=audio.createBuffer(1,audio.sampleRate*.24,audio.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,.7);}
    }catch{}
  }
  function sound(kind,level=1){
    if(!career.sound||!audio||audio.state==='suspended')return;
    try{
      const t=audio.currentTime,g=audio.createGain();g.connect(audio.destination);
      if(kind==='impact'||kind==='roll'||kind==='gutter'){
        const s=audio.createBufferSource();s.buffer=noise;const f=audio.createBiquadFilter();f.type='lowpass';f.frequency.value=kind==='impact'?2400:kind==='gutter'?300:180;s.connect(f);f.connect(g);
        const dur=kind==='impact'?.15:.23;g.gain.setValueAtTime((kind==='impact'?.14:.07)*clamp(level,.15,1.5),t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.start(t);s.stop(t+dur);
      }else{
        const o=audio.createOscillator();o.type='sine';o.frequency.setValueAtTime(kind==='strike'?530:390,t);o.frequency.exponentialRampToValueAtTime(kind==='strike'?930:580,t+.17);
        g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+.24);o.connect(g);o.start(t);o.stop(t+.24);
      }
    }catch{}
  }
  function celebrate(text,confetti=false){
    $('callout').textContent=text;$('callout').classList.remove('show');void $('callout').offsetWidth;$('callout').classList.add('show');
    if(confetti&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(let i=0;i<28;i++){const e=document.createElement('i');e.className='confetti';e.style.setProperty('--c',['#e9b773','#f7eed7','#85b2b4','#ae784e'][i%4]);e.style.setProperty('--x',Math.random()*430-215+'px');e.style.setProperty('--y',Math.random()*310+35+'px');$('particles').append(e);setTimeout(()=>e.remove(),1500);}
    }
  }
  function handle(type,data){
    if(type==='launch'){sound('roll');$('shotSpeed').textContent=(data.speed*2.23694).toFixed(1)+' mph';$('shotSpeed').hidden=false;}
    if(type==='impact'&&performance.now()-lastImpact>45){lastImpact=performance.now();sound('impact',data/4);}
    if(type==='gutter')sound('gutter');
    if(type==='roll'){
      const msg=data.strike?(data.streak===3?'TURKEY!':data.streak>3?data.streak+' STRIKES!':'STRIKE!'):data.spare?'SPARE!':data.n===0?(data.gutter?'GUTTER':'MISS'):data.n+' PIN'+(data.n===1?'':'S');
      celebrate(msg,data.strike||data.spare);if(data.strike||data.spare)sound(data.strike?'strike':'spare');
      save();host?.send({type:'roll',message:msg,strike:data.strike});
    }
    if(type==='finish'){
      save();$('resultTitle').textContent=data.title;$('resultRecord').textContent=data.record?'New personal best':'';
      $('finalScore').textContent=data.score;$('strikePct').textContent=data.strikes+' / '+data.shots;$('xpEarned').textContent='+'+data.xp;
      $('resultText').textContent=data.spares+' spare'+(data.spares===1?'':'s')+' · Career level '+career.level;
      open('resultsDialog');
    }
    if(type==='change'&&live.phase==='aim')$('shotSpeed').hidden=true;
    updateUI();broadcast();
  }
  function statusText(){
    if(replay)return 'Replay • last shot';
    if(live.phase==='menu')return 'Choose your game mode';
    if(live.phase==='over')return 'Game complete';
    if(live.paused)return 'Paused';
    if(live.phase==='aim')return 'Ready to bowl';
    if(live.phase==='rolling')return live.ball.gutter?'In the gutter':'Ball rolling';
    if(live.phase==='settling')return 'Pins settling';
    return 'Shot complete';
  }
  const host=new PhoneHost((kind,message)=>{
    $('pairStatus').textContent=message;$('phoneDot').classList.toggle('active',kind==='connected');$('phoneDot').classList.toggle('pending',['pending','waiting','opening'].includes(kind));
    $('pairApprove').hidden=kind!=='pending';
    if(kind==='pending'&&!dialog('pairDialog').open)open('pairDialog');
    if(kind==='connected')broadcast();
  },d=>{
    if(live.phase!=='aim'||live.paused||replay)return;
    if(d.type==='set'){setControl(d.name,d.value);return;}
    if(d.type==='bowl'){
      for(const k of fields)if(Number.isFinite(d[k]))setControl(k,d[k]);
      launch(d.power,d.hook,d.aim);
    }
  });
  function beginPair(fresh=false){
    open('pairDialog');
    if(fresh||!host.peer){
      const code=host.start();$('pairCode').textContent=code;
      drawQR($('qrCanvas'),controllerURL(code));
    }
  }
  $('pairBtn').onclick=$('menuPair').onclick=()=>beginPair();
  $('newCode').onclick=()=>beginPair(true);
  $('approveBtn').onclick=()=>{if(host.approve()){close('pairDialog');broadcast();}};
  $('rejectBtn').onclick=()=>host.reject();
  $('disconnectHost').onclick=()=>{host.stop();close('pairDialog');};
  $('copyLink').onclick=async()=>{
    try{await navigator.clipboard.writeText(controllerURL(host.code));$('pairStatus').textContent='Controller link copied.';}
    catch{$('pairStatus').textContent='Copy unavailable. Scan the QR code or enter the displayed code.';}
  };
  function broadcast(){
    if(!host?.conn?.open)return;
    host.send({type:'state',ready:live.phase==='aim'&&!live.paused&&!replay,score:live.score,frame:frameText(),mode:live.mode,pins:live.standing(),status:statusText(),controls:{...live.controls}});
  }
  function start(){
    initAudio();replay=null;$('stopReplay').hidden=true;for(const id of ['menuDialog','pauseDialog','resultsDialog'])if(dialog(id).open)dialog(id).close();
    live.start(selectedMode);syncPause();$('callout').classList.remove('show');updateUI();
  }
  function menu(){
    replay=null;live.phase='menu';live.paused=false;live.mode=selectedMode;
    for(const id of ['pauseDialog','resultsDialog'])if(dialog(id).open)dialog(id).close();
    live.rack();live.phase='menu';live.frames=Array.from({length:MODES[selectedMode].frames},()=>[]);live.frame=0;live.streak=0;
    open('menuDialog');
  }
  document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{
    selectedMode=b.dataset.mode;live.mode=selectedMode;
    live.frames=Array.from({length:MODES[selectedMode].frames},()=>[]);live.frame=0;live.streak=0;live.lives=3;live.attempts=3;live.points=0;live.strikes=0;live.shots=0;live.xpStart=career.xp;
    document.querySelectorAll('.mode').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});updateUI();
  });
  $('startBtn').onclick=$('againBtn').onclick=start;$('menuBtn').onclick=$('resultMenuBtn').onclick=menu;
  $('pauseBtn').onclick=()=>{if(replay){endReplay();return;}if(!['menu','over'].includes(live.phase))open('pauseDialog');};
  $('resumeBtn').onclick=()=>close('pauseDialog');$('restartBtn').onclick=start;
  function updateCareer(){
    const rows=[['Level',Math.floor(career.xp/250)+1],['XP',career.xp],['Games',career.games],['Strikes',career.strikes],['Shots',career.shots],['Spares',career.spares],['Classic best',career.records.classic],['Blitz best',career.records.blitz],['Endless best',career.records.endless],['Daily best',career.records.challenge]];
    $('careerStats').replaceChildren(...rows.map(([k,v])=>{const el=document.createElement('div'),label=document.createElement('span'),count=document.createElement('strong');label.textContent=k;count.textContent=String(v);el.append(label,count);return el;}));
    $('ballSkin').value=career.ball;$('cameraSetting').value=career.camera;$('soundSetting').checked=career.sound;$('qualitySetting').value=quality;
  }
  function settings(){updateCareer();open('settingsDialog');}
  $('settingsBtn').onclick=$('menuStats').onclick=settings;
  $('ballSkin').onchange=()=>{career.ball=$('ballSkin').value;scene.setBall(career.ball);save();};
  $('cameraSetting').onchange=()=>{career.camera=$('cameraSetting').value;updateCamera();save();};
  $('qualitySetting').onchange=()=>{quality=$('qualitySetting').value;scene.setQuality(quality==='high');save();};
  const updateSound=()=>{$('soundBtn').textContent=career.sound?'♪':'×';$('soundBtn').setAttribute('aria-label',career.sound?'Mute sound':'Enable sound');$('soundSetting').checked=career.sound;};
  function setSound(value){career.sound=value;updateSound();save();if(value)initAudio();}
  $('soundSetting').onchange=()=>setSound($('soundSetting').checked);$('soundBtn').onclick=()=>setSound(!career.sound);
  const cameras=['follow','lane','deck'],cameraNames={follow:'Follow cam',lane:'Bowler cam',deck:'Pin deck'};
  const updateCamera=()=>{$('cameraBtn').textContent=cameraNames[career.camera];$('cameraSetting').value=career.camera;};
  $('cameraBtn').onclick=()=>{career.camera=cameras[(cameras.indexOf(career.camera)+1)%cameras.length];updateCamera();save();};
  $('fullBtn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else $('stageStatus').textContent='Use browser fullscreen controls.';}catch{$('stageStatus').textContent='Fullscreen unavailable.';}};
  function valLabel(k,v){if(Math.abs(v)<.015)return k==='hook'?'Straight':'Center';return (v<0?'L ':'R ')+Math.round(Math.abs(v)*100);}
  function setControl(k,v){
    live.set(k,v);$(k).value=live.controls[k];$(k+'Val').textContent=valLabel(k,live.controls[k]);
  }
  for(const k of fields){setControl(k,live.controls[k]);$(k).oninput=()=>setControl(k,Number($(k).value));}
  $('resetAim').onclick=()=>{if(live.phase==='aim'){setControl('position',0);setControl('aim',.12);setControl('hook',0);}};
  function launch(power,hook,aim){
    initAudio();return live.launch(power,hook,aim);
  }
  $('bowlBtn').onclick=()=>launch();
  $('world').addEventListener('pointerdown',e=>{
    if(live.phase!=='aim'||live.paused||e.button!==0)return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()};$('world').setPointerCapture?.(e.pointerId);
  });
  $('world').addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>7){
      const r=$('world').getBoundingClientRect();setControl('aim',clamp((e.clientX-r.left-r.width/2)/(r.width*.23),-1,1));
    }
  });
  $('world').addEventListener('pointerup',e=>{
    if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=pointer.y-e.clientY,sec=Math.max(.08,(performance.now()-pointer.t)/1000);pointer=null;
    if(dy>45&&dy>Math.abs(dx)*1.2){const power=clamp(.24+dy/sec/850,.18,1);launch(power);}
    else if(Math.abs(dx)<7&&Math.abs(dy)<7){const r=$('world').getBoundingClientRect();setControl('aim',clamp((e.clientX-r.left-r.width/2)/(r.width*.23),-1,1));}
  });
  $('world').addEventListener('pointercancel',()=>pointer=null);
  addEventListener('keydown',e=>{
    if(e.target?.closest('input,select,textarea,button')||live.paused||replay||live.phase!=='aim')return;
    const k=e.key.toLowerCase();
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)launch();}
    else if(['a','d','arrowleft','arrowright','arrowup','arrowdown','q','e'].includes(k)){
      e.preventDefault();const name=['a','d','arrowleft','arrowright'].includes(k)?'position':['q','e'].includes(k)?'hook':'aim';
      setControl(name,live.controls[name]+(['a','arrowleft','arrowdown','q'].includes(k)?-.06:.06));
    }
  });
  let gpPrev=false;
  function gamepad(dt){
    const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
    if(!pad){gpPrev=false;return;}const pressed=!!(pad.buttons[0]?.pressed||pad.buttons[7]?.pressed);
    if(live.phase==='aim'&&!live.paused&&!replay){
      const axis=v=>Math.abs(v||0)>.17?v:0;
      if(axis(pad.axes[0]))setControl('position',live.controls.position+axis(pad.axes[0])*dt*1.4);
      if(axis(pad.axes[2]))setControl('aim',live.controls.aim+axis(pad.axes[2])*dt*1.4);
      if(pad.buttons[4]?.pressed)setControl('hook',live.controls.hook-dt*1.2);if(pad.buttons[5]?.pressed)setControl('hook',live.controls.hook+dt*1.2);
      if(pressed&&!gpPrev)launch();
    }gpPrev=pressed;
  }
  $('motionBtn').onclick=()=>{if(live.phase==='aim')open('motionDialog');};
  $('localEnable').onclick=async()=>{try{await motion.enable();$('localEnable').disabled=true;$('localEnable').textContent='Motion enabled';setTimeout(()=>{if(!motion.seenMotion)$('localMotionHint').textContent='No sensor data yet. Try Safari on a supported phone or use the regular Bowl button.';},1500);}catch(e){$('localMotionHint').textContent=e.message||'Motion unavailable.';}};
  $('localCalibrate').onclick=()=>{motion.calibrate();$('localMotionHint').textContent='Calibrated. Hold the phone in your comfortable neutral position.';};
  bindSwing($('localSwing'),motion,d=>{
    close('motionDialog');launch(d.power,clamp(d.hook+live.controls.hook,-1,1),live.controls.aim);
  },t=>$('localMotionHint').textContent=t);
  function startReplay(fromResults=false){
    if(!live.lastReplay.length||replay)return;
    if(fromResults)close('resultsDialog');
    replay={time:0,frames:live.lastReplay,fromResults};$('stopReplay').hidden=false;$('callout').classList.remove('show');syncPause();
  }
  function endReplay(){
    const result=replay?.fromResults;replay=null;$('stopReplay').hidden=true;
    if(result)open('resultsDialog');else syncPause();
  }
  $('replayBtn').onclick=()=>startReplay();$('resultReplay').onclick=()=>startReplay(true);$('stopReplay').onclick=endReplay;
  function frameText(){return live.mode==='endless'?String(live.lives)+' left':live.mode==='challenge'?String(live.attempts)+' left':Math.min(live.frame+1,live.frames.length||MODES[live.mode].frames)+' / '+(MODES[live.mode].frames||10);}
  let scoreSignature='',pinsSignature='';
  function updateUI(){
    $('scoreNow').textContent=live.score;$('frameLabel').textContent=live.mode==='endless'?'Lives':live.mode==='challenge'?'Attempts':'Frame';$('frameNow').textContent=frameText();$('streakNow').textContent=live.streak;$('bestNow').textContent=career.records[live.mode]||0;
    $('modeLabel').textContent=live.mode==='classic'?'Classic • 10 frames':live.mode==='blitz'?'Blitz • 5 frames':live.mode==='challenge'?'Daily • 7–10 split':'Endless • survival';
    const ready=live.phase==='aim'&&!live.paused&&!replay;$('bowlBtn').disabled=!ready;$('motionBtn').disabled=!ready;$('replayBtn').disabled=!live.lastReplay.length||!['aim','over'].includes(live.phase)||live.paused;
    for(const k of fields)$(k).disabled=!ready;
    $('resetAim').disabled=!ready;$('pauseBtn').disabled=['menu','over'].includes(live.phase)&&!replay;
    $('stageStatus').textContent=statusText();
    if(live.mode==='classic'||live.mode==='blitz'){
      const signature=JSON.stringify([live.mode,live.frames,live.frame]);if(scoreSignature!==signature){
        scoreSignature=signature;const frames=live.frames,totals=scoreFrames(frames);$('scorecard').style.gridTemplateColumns='repeat('+frames.length+',minmax(0,1fr))';
        $('scorecard').replaceChildren(...frames.map((r,i)=>{
          const final=i===frames.length-1,s=rollSymbols(r,final),div=document.createElement('div');div.className='frame'+(i===live.frame?' active':'');
          const top=document.createElement('div');top.className='frame-top';const no=document.createElement('span');no.className='frame-no';no.textContent=i+1;
          const rolls=document.createElement('div');rolls.className='rolls';for(let j=0;j<(final?3:2);j++){const span=document.createElement('span');span.textContent=s[j]||'';rolls.append(span);}
          top.append(no,rolls);const total=document.createElement('div');total.className='total';total.textContent=totals[i]??'';div.append(top,total);div.setAttribute('aria-label','Frame '+(i+1)+': '+(r.join(', ')||'not played')+(totals[i]!==null?', total '+totals[i]:''));return div;
        }));
      }
    }else{
      const signature=live.mode+live.shots+live.lives+live.attempts+live.points+live.streak;
      if(signature!==scoreSignature){scoreSignature=signature;$('scorecard').style.gridTemplateColumns='1fr';const div=document.createElement('div');div.className='mode-summary';div.textContent=live.mode==='challenge'?'Best conversion • '+live.points+' / 100':'Survival • '+live.strikes+' strikes in '+live.shots+' shots';$('scorecard').replaceChildren(div);}
    }
    const shown=replay?replay.frames[Math.min(replay.frames.length-1,Math.floor(replay.time*30))].pins:live.pins;
    const standing=shown.filter(p=>p.active&&!p.down).map(p=>p.id);
    const newSig=standing.join(',');if(newSig!==pinsSignature){
      pinsSignature=newSig;$('pinCount').textContent=standing.length+' standing';const rows=[];for(let row=0,id=1;row<4;row++){const div=document.createElement('div');div.className='pin-row';for(let n=0;n<=row;n++,id++){const el=document.createElement('span');el.className='pin-dot'+(standing.includes(id)?'':' empty');el.textContent=id;div.append(el);}rows.push(div);}$('pinMap').replaceChildren(...rows);
    }
  }
  function loop(now){
    const dt=Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
    gamepad(dt);live.tick(dt);
    const pct=Math.round(live.power*100);$('powerValue').textContent=pct+'%';$('powerFill').style.width=pct+'%';$('powerNeedle').style.left='calc('+pct+'% - 2px)';
    let draw=live;if(replay){
      replay.time+=dt*.85;const i=Math.floor(replay.time*30);
      if(i>=replay.frames.length)endReplay();else draw={...replay.frames[i],phase:'rolling',controls:live.controls};
    }
    try{scene.draw(draw,career.camera,dt,!!replay);}catch(e){if(renderFailures++===0){console.warn('3D error; switching to fallback',e);scene.dispose?.();$('world').replaceChildren();scene=new FallbackAlley($('world'));$('renderNotice').hidden=false;scene.setBall(career.ball);}}
    if(now-lastUi>100){lastUi=now;updateUI();}
    if(now-lastBroadcast>200){lastBroadcast=now;broadcast();}
    requestAnimationFrame(loop);
  }
  addEventListener('pagehide',()=>{save();host.stop(false);motion.disable();});
  updateSound();updateCamera();updateUI();open('menuDialog');requestAnimationFrame(loop);
}
