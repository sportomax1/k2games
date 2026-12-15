// Shared release utilities: spatial index, normalized settings, and input policy.
export const RELEASE='6.2';
export function makeCollisionIndex(colliders,limit=605,cellSize=40){
 const cells=new Map(),key=(x,z)=>x+':'+z,margin=1.2;
 for(const b of colliders){for(let x=Math.floor((b.x-b.w-margin)/cellSize);x<=Math.floor((b.x+b.w+margin)/cellSize);x++)for(let z=Math.floor((b.z-b.d-margin)/cellSize);z<=Math.floor((b.z+b.d+margin)/cellSize);z++){let k=key(x,z),a=cells.get(k);if(!a)cells.set(k,a=[]);a.push(b)}}
 return (x,z)=>!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>limit||Math.abs(z)>limit||(cells.get(key(Math.floor(x/cellSize),Math.floor(z/cellSize)))||[]).some(b=>Math.abs(x-b.x)<b.w+margin&&Math.abs(z-b.z)<b.d+margin);
}
export function normalizeSettings(raw,coarse=false){const r=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};return {car:Number.isInteger(r.car)&&r.car>=0&&r.car<4?r.car:0,quality:['low','medium','high'].includes(r.quality)?r.quality:coarse?'low':'medium',weatherMode:['auto','off','light','heavy'].includes(r.weatherMode)?r.weatherMode:r.raining===false?'off':'auto',enhanced:r.enhanced!==false,autoQuality:r.autoQuality!==false,soundOn:r.soundOn!==false,volume:Number.isFinite(r.volume)?Math.max(0,Math.min(1,r.volume)):.65}}
export function blocksGameKey(target,code){
 if(!target)return false;
 if(target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(target.tagName))return !['Escape','KeyT'].includes(code);
 return target.tagName==='BUTTON'&&['Space','Enter'].includes(code);
}
export function formatRaceTime(s){let centis=Math.round(Math.max(0,s)*100),m=Math.floor(centis/6000),sec=Math.floor(centis/100)%60,cs=centis%100;return m+':'+String(sec).padStart(2,'0')+'.'+String(cs).padStart(2,'0')}
