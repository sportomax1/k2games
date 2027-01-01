// Online runs. The service is an edge function; the browser never holds a database key.
import {GEN} from './core.js';
const API=new URLSearchParams(location.search).get('api')&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?new URLSearchParams(location.search).get('api'):'https://jadyqyrpgcmaixroizov.supabase.co/functions/v1/apex-daily';
// Course generation v2 uses new geometry. Preserve the driver identity/settings and
// keep the old version's runs, pending uploads and free-drive positions untouched.
const K='k2-apex-'+GEN;let D={};try{const saved=localStorage.getItem(K);if(saved)D=JSON.parse(saved)||{};else{const {runs,queue,roam,...prefs}=JSON.parse(localStorage.getItem('k2-apex-v1'))||{};D=prefs}}catch{}
D={name:'',token:'',car:'apex',paint:'c8321f',q:'auto',vol:.7,sound:true,units:'mph',steer:'pad',auto:false,cam:0,runs:{},queue:[],roam:{},...D};
if(!D.token){const a=crypto.getRandomValues(new Uint8Array(24));D.token=[...a].map(v=>v.toString(16).padStart(2,'0')).join('')}
export const store=D;
export function save(){for(let i=0;i<12;i++){try{localStorage.setItem(K,JSON.stringify(D));return}catch{const ks=Object.keys(D.runs);if(!ks.length)return;ks.sort((a,b)=>Math.max(...D.runs[a].map(r=>r.at))-Math.max(...D.runs[b].map(r=>r.at)));delete D.runs[ks[0]]}}}
const call=async(q,body)=>{const c=new AbortController,t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(API+q,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:c.signal}:{signal:c.signal});const j=await r.json().catch(()=>null);if(!j)throw Error('bad reply');if(!r.ok)throw Object.assign(Error(j.error||'Service error'),{status:r.status});return j}catch(e){if(e.status)throw e;throw Object.assign(Error('Offline. Runs are kept on this device.'),{offline:true})}finally{clearTimeout(t)}};
const cid=k=>`${GEN}:${k}`;
export const board=k=>call('?course='+encodeURIComponent(cid(k)));
export const run=id=>call('?run='+encodeURIComponent(id)).then(r=>{const[g,k]=r.course.split(':');if(g!==GEN)throw Error('That run was set on an older version of the course.');return{...r,key:k}});
export const claim=name=>call('',{action:'claim',name,token:D.token});
// local copies: best plus the latest three per course
export function keep(key,r){const l=D.runs[key]||=[];l.push(r);l.sort((a,b)=>a.ms-b.ms);const late=[...l].sort((a,b)=>b.at-a.at).slice(0,3);D.runs[key]=l.filter((v,i)=>i===0||late.includes(v));const ks=Object.keys(D.runs);if(ks.length>24){ks.sort((a,b)=>D.runs[a][0].at-D.runs[b][0].at);delete D.runs[ks[0]]}save()}
export const best=key=>D.runs[key]?.[0]||null;
export const submit=(key,r)=>call('',{action:'submit',name:D.name,token:D.token,course:cid(key),time_ms:r.ms,car:r.car,paint:r.paint,data:r.data});
export async function flush(){if(!D.name)return;for(const q of[...D.queue]){try{await submit(q.key,q)}catch(e){if(e.offline||e.status===429)return}D.queue=D.queue.filter(v=>v!==q);save()}}
