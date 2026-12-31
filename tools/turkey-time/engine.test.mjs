import assert from 'node:assert/strict';
import {Bowling,freshCareer,scoreFrames,frameComplete,nextRack,rollSymbols} from './engine.mjs';
assert.equal(scoreFrames([...Array.from({length:9},()=>[10]),[10,10,10]]).at(-1),300);
assert.equal(scoreFrames([...Array.from({length:9},()=>[5,5]),[5,5,5]]).at(-1),150);
assert.equal(scoreFrames(Array.from({length:10},()=>[9,0])).at(-1),90);
assert.equal(scoreFrames([[10],[3,4]]).at(-1),24);
assert.deepEqual(scoreFrames([[10],[],[]]),[null,null,null]);
assert.equal(frameComplete([10,7],true),false);
assert.equal(nextRack([10,7],true),false);
assert.equal(nextRack([10,10],true),true);
assert.equal(nextRack([7,3],true),true);
assert.equal(frameComplete([7,2],true),true);
assert.equal(frameComplete([7,3,8],true),true);
assert.deepEqual(rollSymbols([10,7,3],true),['X','7','/']);
assert.deepEqual(rollSymbols([7,3,10],true),['7','/','X']);
assert.deepEqual(rollSymbols([10,10,10],true),['X','X','X']);
function shot(g,power,hook=0){assert.equal(g.launch(power,hook),true);for(let i=0;i<900&&['rolling','settling'].includes(g.phase);i++)g.tick(1/60);assert.equal(g.phase,'between');assert.ok(g.lastReplay.length>20);}
function next(g){for(let i=0;i<90&&g.phase==='between';i++)g.tick(1/60);}
const g=new Bowling(freshCareer({best:170,xp:290}));assert.equal(g.career.records.classic,170);g.start();g.set('aim',.1);shot(g,.9);assert.equal(g.frames[0][0],10);next(g);assert.equal(g.frame,1);assert.equal(g.standing(),10);
g.set('position',1);g.set('aim',1);shot(g,1,1);assert.equal(g.frames[1][0],0);next(g);assert.equal(g.frame,1);assert.equal(g.standing(),10);g.paused=true;assert.equal(g.launch(.9),false);
const split=new Bowling(freshCareer());split.start('challenge');split.set('position',-1);split.set('aim',-1);shot(split,1,-.25);assert.equal(split.points,100);next(split);assert.equal(split.finalScore,100);assert.equal(split.phase,'over');
const endless=new Bowling(freshCareer());endless.start('endless');for(let i=0;i<3;i++){endless.set('position',1);endless.set('aim',1);shot(endless,1,1);next(endless);}assert.equal(endless.phase,'over');assert.equal(endless.lives,0);assert.equal(endless.shots,3);
const ten=new Bowling(freshCareer());ten.start();ten.frame=9;ten.frames[9]=[10];ten.startPins=10;ten.pins.forEach((p,i)=>{p.down=i<7;});ten.completeRoll();assert.deepEqual(ten.frames[9],[10,7]);next(ten);assert.equal(ten.standing(),3);ten.pins.filter(p=>p.active).forEach(p=>p.down=true);ten.completeRoll();assert.deepEqual(ten.frames[9],[10,7,3]);next(ten);assert.equal(ten.phase,'over');
console.log('Turkey Time engine: scoring, rack resets, strike, gutter, 7–10 conversion, endless and replay snapshots passed.');
