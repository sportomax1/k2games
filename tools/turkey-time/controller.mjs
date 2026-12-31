import {PhoneClient,cleanCode} from './pair.mjs';
import {MotionInput,bindSwing} from './motion.mjs';
import {clamp} from './engine.mjs';
export function initController(){
  const $=id=>document.getElementById(id);
  $('phoneApp').hidden=false;
  let ready=false,connected=false,motionMode=true,lastSend=0,lastTilt=0,dirtyUntil=0,wakeLock=null;
  async function keepAwake(){if(!connected||document.hidden||!navigator.wakeLock||wakeLock)return;try{const lock=await navigator.wakeLock.request('screen');if(!connected){await lock.release();return;}wakeLock=lock;lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;});}catch{}}
  function releaseAwake(){if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null;}}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)keepAwake();});
  const fields=['position','aim','hook'];
  const get=n=>Number($('remote'+n[0].toUpperCase()+n.slice(1)).value);
  const put=(n,v)=>{const cap=n[0].toUpperCase()+n.slice(1);$('remote'+cap).value=v;$('remote'+cap+'Val').textContent=Math.round(v*100);};
  const status=(kind,text)=>{
    connected=kind==='connected';if(!connected){ready=false;releaseAwake();}else keepAwake();
    $('phoneApp').classList.toggle('is-connected',connected);
    $('connectForm').hidden=connected;
    $('phoneStatus').textContent=kind==='connected'?'Connected':kind==='pending'?'Awaiting approval':kind==='connecting'?'Connecting':kind==='error'?'Not connected':'Offline';
    $('phoneStatus').classList.toggle('connected',connected);$('phoneMessage').textContent=text;
    $('connectBtn').disabled=kind==='connecting'||kind==='pending'||connected;
    $('disconnectPhone').hidden=!['connecting','connected','pending'].includes(kind);
    $('remoteStatus').textContent=connected?'Waiting for game state…':'Connect to a game to begin.';
    updateDisabled();
  };
  const client=new PhoneClient(status,d=>{
    if(d.type==='state'){
      ready=!!d.ready;const frame=String(d.frame||'—').slice(0,25);
      $('remoteScore').textContent=Number.isFinite(d.score)?d.score:'—';$('remoteFrame').textContent=frame;
      $('remoteFrameLabel').textContent=d.mode==='endless'?'Lives':d.mode==='challenge'?'Attempts':'Frame';
      $('remotePins').textContent=Number.isFinite(d.pins)?d.pins:'—';
      $('remoteStatus').textContent=String(d.status||'').slice(0,100);
      if(performance.now()>dirtyUntil&&!motion.armed)for(const name of fields)if(Number.isFinite(d.controls?.[name]))put(name,clamp(d.controls[name],-1,1));
      updateDisabled();
    }else if(d.type==='roll'){
      $('remoteMotionHint').textContent=String(d.message||'Shot complete.').slice(0,100);
      if(navigator.vibrate)navigator.vibrate(d.strike?[55,40,80]:40);
    }else if(d.type==='pong'&&Number.isFinite(d.t)){
      $('remoteLatency').textContent='Peer-to-peer · '+Math.max(0,Math.round(performance.now()-d.t))+' ms round trip';
    }
  });
  const motion=new MotionInput(m=>{
    $('sensorState').textContent=!m.enabled?'Sensors off':m.seenMotion?'Motion active':'Waiting for sensors';
    $('sensorDot').classList.toggle('active',m.enabled&&m.seenMotion);
    $('remoteMotionFill').style.width=(100*clamp(m.armed?Math.max(m.peak/16,m.peakRot/550):m.mag/16,0,1))+'%';
    if($('tiltAim').checked&&m.enabled&&connected&&ready&&!m.armed && performance.now()-lastTilt>90){
      lastTilt=performance.now();put('aim',m.tilt);dirtyUntil=lastTilt+250;client.send({type:'set',name:'aim',value:m.tilt});
    }
    updateDisabled();
  });
  function updateDisabled(){
    $('remoteBowl').disabled=!connected||!ready;
    $('remoteSwing').disabled=!connected||!ready||!motion.enabled||!motion.seenMotion;
    $('remoteCalibrate').disabled=!motion.enabled;
  }
  const hint=t=>$('remoteMotionHint').textContent=t;
  function shot(data){
    if(!connected||!ready)return;
    keepAwake();
    if(client.send({type:'bowl',power:data.power,hook:clamp((data.hook??0)+get('hook'),-1,1),position:get('position'),aim:get('aim')})){
      ready=false;updateDisabled();$('remoteStatus').textContent='Shot sent…';hint('Shot sent to the lane.');if(navigator.vibrate)navigator.vibrate(35);
    }
  }
  for(const name of fields){
    const cap=name[0].toUpperCase()+name.slice(1);
    $('remote'+cap).addEventListener('input',()=>{
      const value=get(name);put(name,value);dirtyUntil=performance.now()+800;
      if(performance.now()-lastSend>30){lastSend=performance.now();client.send({type:'set',name,value});}
    });
    $('remote'+cap).addEventListener('change',()=>client.send({type:'set',name,value:get(name)}));
  }
  $('remotePower').oninput=()=>{$('remotePowerVal').textContent=Math.round(Number($('remotePower').value)*100)+'%';};
  $('remoteBowl').onclick=()=>shot({power:Number($('remotePower').value),hook:0});
  $('remoteEnable').onclick=async()=>{
    try{await motion.enable();$('remoteEnable').textContent='Motion enabled';$('remoteEnable').disabled=true;hint('Hold the phone securely, arm the swing, then gently swing and release your thumb.');
      setTimeout(()=>{if(!motion.seenMotion)hint('No motion data received. Check Safari sensor permissions or use Manual mode.');},1600);
    }catch(e){hint(e.message||'Unable to enable motion. Use Manual.');}
  };
  $('remoteCalibrate').onclick=()=>{motion.calibrate();hint('Calibrated. Hold the phone comfortably at your neutral angle.');};
  bindSwing($('remoteSwing'),motion,shot,hint);
  function setMode(isMotion){motionMode=isMotion;$('remoteMotionMode').classList.toggle('selected',motionMode);$('remoteManualMode').classList.toggle('selected',!motionMode);$('remoteMotionPanel').hidden=!motionMode;$('remoteManualPanel').hidden=motionMode;if(!isMotion)motion.cancel();}
  $('remoteMotionMode').onclick=()=>setMode(true);$('remoteManualMode').onclick=()=>setMode(false);
  const code=cleanCode(new URL(location.href).searchParams.get('code'));$('roomCode').value=code;
  $('roomCode').oninput=()=>{$('roomCode').value=cleanCode($('roomCode').value);};
  $('connectForm').onsubmit=e=>{e.preventDefault();client.connect($('roomCode').value);};
  $('disconnectPhone').onclick=()=>client.close();
  const pinger=setInterval(()=>client.send({type:'ping',t:performance.now()}),2000);
  addEventListener('pagehide',()=>{clearInterval(pinger);releaseAwake();motion.disable();client.close(false);});
  updateDisabled();
  if(code.length===8)client.connect(code);
}
