import {generate,botRun} from './core.js';
onmessage=e=>{const W=generate(e.data);let b=null;for(const s of[.8,.86,.91]){const r=botRun(W,'apex',s);if(r.done&&(!b||r.ms<b.ms))b=r}postMessage(b&&{key:e.data,ms:b.ms,data:b.data})};
