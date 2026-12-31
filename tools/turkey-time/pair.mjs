import '../../vendor/peerjs-1.5.5.min.js';
import qrcode from '../../vendor/qrcode-2.0.4.mjs';
const Peer=window.Peer;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const cleanCode=s=>String(s||'').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,8);
export function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%alphabet.length]).join('');}
const id=code=>'k2-turkey-time-'+cleanCode(code);
const opts=()=>({debug:0,...(globalThis.TURKEY_NET||{})});
export const controllerURL=code=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('controller','1');if(code)u.searchParams.set('code',code);return u.href;};
export function drawQR(canvas,url){
  const qr=qrcode(0,'M');qr.addData(url);qr.make();const count=qr.getModuleCount(),unit=5,border=4;canvas.width=canvas.height=(count+border*2)*unit;
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#111';
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(qr.isDark(y,x))c.fillRect((x+border)*unit,(y+border)*unit,unit,unit);
}
export class PhoneHost {
  constructor(onStatus,onCommand){this.onStatus=onStatus;this.onCommand=onCommand;this.code='';this.peer=null;this.conn=null;this.pending=null;this.open=false;this.timer=null;this.lastCommand=0;}
  start(){
    this.stop(false);this.code=randomCode();this.onStatus('opening','Starting private pairing session…');
    let peer;try{peer=new Peer(id(this.code),opts());}catch(e){this.onStatus('error','Phone pairing unavailable. Use local controls.');return this.code;}
    this.peer=peer;
    let timeout=setTimeout(()=>{if(this.peer===peer&&!this.open)this.onStatus('error','Signaling server did not respond. Try a new code or local controls.');},14000);
    peer.on('open',()=>{clearTimeout(timeout);if(this.peer!==peer)return;this.open=true;this.onStatus('waiting','Scan the QR code or enter the pairing code on your phone.');});
    peer.on('connection',c=>{
      if(this.peer!==peer||this.conn||this.pending){c.on('open',()=>{c.send({type:'reject',reason:'Another controller is active.'});setTimeout(()=>c.close(),300);});return;}
      this.pending=c;
      c.on('open',()=>{if(this.pending!==c)return;c.send({type:'pending'});this.onStatus('pending','A phone is requesting access. Approve to connect.');});
      c.on('error',()=>{if(this.pending===c||this.conn===c)this.lost(c);});
      c.on('close',()=>this.lost(c));
      c.on('data',d=>{if(this.conn===c)this.receive(d);});
      this.timer=setTimeout(()=>{if(this.pending===c)this.reject();},30000);
    });
    peer.on('error',e=>{clearTimeout(timeout);if(this.peer!==peer)return;this.onStatus(this.conn?'connected':'error',this.conn?'Controller connected; discovery server unavailable.':'Could not pair ('+String(e.type||'network')+'). Try again.');});
    peer.on('disconnected',()=>{if(this.peer!==peer)return;if(!this.conn)this.onStatus('error','Pairing service disconnected. Reopen pairing.');});
    return this.code;
  }
  approve(){
    const c=this.pending;if(!c?.open)return false;clearTimeout(this.timer);this.pending=null;this.conn=c;this.lastCommand=0;
    c.send({type:'accepted'});this.onStatus('connected','Phone connected. Start bowling!');return true;
  }
  reject(){const c=this.pending;if(c){this.pending=null;clearTimeout(this.timer);if(c.open){c.send({type:'reject',reason:'Pairing declined.'});setTimeout(()=>c.close(),200);}else c.close();}
    this.onStatus('waiting','Waiting for a phone…');
  }
  lost(c){if(this.pending===c)this.pending=null;else if(this.conn===c)this.conn=null;else return;clearTimeout(this.timer);this.onStatus(this.open?'waiting':'error','Controller disconnected. Reconnect or keep playing locally.');}
  receive(d){
    if(!d||typeof d!=='object'||Array.isArray(d))return;
    if(d.type==='ping'){this.send({type:'pong',t:d.t});return;}
    if(d.type==='set'&&['position','aim','hook'].includes(d.name)&&typeof d.value==='number'&&Number.isFinite(d.value)){
      // Bound input from remote devices.
      const now=performance.now();if(now-this.lastCommand<12)return;this.lastCommand=now;
      this.onCommand({type:'set',name:d.name,value:Math.max(-1,Math.min(1,d.value))});
    }
    if(d.type==='bowl'&&['power','hook','aim','position'].every(k=>d[k]===undefined||typeof d[k]==='number'&&Number.isFinite(d[k])))this.onCommand({type:'bowl',power:d.power,hook:d.hook,aim:d.aim,position:d.position});
  }
  send(d){if(this.conn?.open){try{this.conn.send(d);}catch{this.lost(this.conn);}}}
  stop(notify=true){clearTimeout(this.timer);const p=this.peer;this.peer=null;this.open=false;this.conn=null;this.pending=null;if(p)p.destroy();if(notify)this.onStatus('off','Phone controller disconnected.');}
}
export class PhoneClient {
  constructor(onStatus,onData){this.onStatus=onStatus;this.onData=onData;this.accepted=false;this.peer=null;this.conn=null;}
  connect(code){
    this.close(false);code=cleanCode(code);if(code.length!==8){this.onStatus('error','Enter the 8-character code displayed on the main screen.');return;}
    this.onStatus('connecting','Connecting to game…');
    let peer;try{peer=new Peer(opts());}catch(e){this.onStatus('error','Phone pairing unavailable.');return;}
    this.peer=peer;
    this.timeout=setTimeout(()=>{if(this.peer===peer&&!this.accepted){this.close(false);this.onStatus('error','Connection timed out. Check the code and Wi-Fi, then retry.');}},35000);
    peer.on('open',()=>{
      if(this.peer!==peer)return;const conn=peer.connect(id(code),{reliable:true,serialization:'json'});this.conn=conn;
      conn.on('open',()=>{if(this.conn===conn)this.onStatus('pending','Approve this phone on the game screen.');});
      conn.on('data',d=>{
        if(this.conn!==conn||!d||typeof d!=='object')return;
        if(d.type==='accepted'){clearTimeout(this.timeout);this.accepted=true;this.onStatus('connected','Connected');}
        else if(d.type==='reject'){this.close(false);this.onStatus('error',d.reason||'Pairing declined.');}
        else if(d.type==='pending')this.onStatus('pending','Approve this phone on the game screen.');
        else if(this.accepted)this.onData(d);
      });
      conn.on('close',()=>{if(this.conn===conn){this.close(false);this.onStatus('error','Game screen disconnected. Rejoin with the current code.');}});
      conn.on('error',()=>{if(this.conn===conn){this.close(false);this.onStatus('error','Connection lost. Try again.');}});
    });
    peer.on('error',e=>{if(this.peer!==peer)return;this.close(false);this.onStatus('error','Connection failed ('+String(e.type||'network')+'). Check the code and try again.');});
  }
  send(d){if(this.accepted&&this.conn?.open){try{this.conn.send(d);return true;}catch{}}return false;}
  close(notify=true){clearTimeout(this.timeout);this.accepted=false;const p=this.peer;this.peer=null;this.conn=null;if(p)p.destroy();if(notify)this.onStatus('off','Disconnected.');}
}
