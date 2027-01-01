// Rebuilds route-rush/car.glb and route-rush/traffic.glb.
// Source: Khronos glTF-Sample-Assets "CarConcept" (CC BY 4.0). Logos removed, static parts merged, textures reduced.
// npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
// node build_route_rush_car.mjs CarConcept.glb velocity-gt.gltf OUT_DIR
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,dedup,weld,simplify,simplifyPrimitive,weldPrimitive,textureCompress,meshopt,transformMesh,joinPrimitives,unpartition,mergeDocuments,copyToDocument} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready;await MeshoptSimplifier.ready;
const [,,src,vsrc,out]=process.argv;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const tr=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
function norm(doc,p){ // identical vertex layout so primitives can merge
  const n=p.getAttribute('POSITION').getCount(),b=doc.getRoot().listBuffers()[0];
  for(const s of p.listSemantics())if(!['POSITION','NORMAL','TEXCOORD_0','TEXCOORD_1'].includes(s))p.setAttribute(s,null);
  for(const s of ['TEXCOORD_0','TEXCOORD_1']){const a=p.getAttribute(s);const f=new Float32Array(n*2);if(a){const e=[];for(let i=0;i<n;i++){a.getElement(i,e);f[i*2]=e[0];f[i*2+1]=e[1]}}p.setAttribute(s,doc.createAccessor().setType('VEC2').setArray(f).setBuffer(b))}
  const ix=p.getIndices();if(ix)p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ix.getArray())).setBuffer(b));
  p.setExtension('KHR_materials_variants',null);return p}
function collect(doc,node,inv,acc){const go=n=>{const m=n.getMesh();if(m){const W=mul(inv,n.getWorldMatrix());for(const p of m.listPrimitives()){const q=norm(doc,p.clone());for(const s of q.listSemantics())q.setAttribute(s,q.getAttribute(s).clone());const t=doc.createMesh().addPrimitive(q);transformMesh(t,W);t.removePrimitive(q).dispose();acc.push({p:q,name:n.getName()})}}n.listChildren().forEach(go)};go(node);return acc}
function build(doc,list,name,parent){const by=new Map;for(const {p} of list){const m=p.getMaterial();by.has(m)?by.get(m).push(p):by.set(m,[p])}
  const mesh=doc.createMesh(name);for(const ps of by.values())mesh.addPrimitive(ps.length>1?joinPrimitives(ps):ps[0]);const n=doc.createNode(name).setMesh(mesh);parent.addChild(n);return n}
const tris=d=>{let t=0;for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives())t+=p.getIndices().getCount()/3;return t|0};
const ratioSimplify=(list,r,e)=>{for(const o of list){weldPrimitive(o.p);const k=typeof r==='function'?r(o.name):r;if(k<1)simplifyPrimitive(o.p,{simplifier:MeshoptSimplifier,ratio:k,error:e})}};

async function concept(traffic){
  const doc=await io.read(src),root=doc.getRoot(),scene=root.listScenes()[0],old=scene.listChildren();
  const kill=/^(License Plate|InteriorSteeringEmblem|BodyWindshieldWipers|BodyWindshieldWipersBase|Engine|InteriorCage)$/;
  root.listNodes().filter(n=>kill.test(n.getName())).forEach(n=>n.dispose());
  const tx=root.listTextures();[3,11,12].forEach(i=>tx[i].dispose());
  for(const m of root.listMaterials()){const n=m.getName();
    if(!/Dashboard|light/i.test(n))m.setEmissiveFactor([0,0,0]);
    if(n==='Glass'){m.setExtension('KHR_materials_transmission',null).setAlphaMode('BLEND').setBaseColorFactor([.02,.03,.035,.32]).setRoughnessFactor(.03).setDoubleSided(false)}
    if(n==='Tireside')m.setBaseColorFactor([.012,.012,.013,1]).setRoughnessFactor(.75);
    if(n===''||!n)m.setName('BlackTrim')}
  const all=[...root.listNodes()],find=s=>all.find(n=>!n.isDisposed()&&n.getName()===s);
  const car=doc.createNode('Car');scene.addChild(car);
  const wheels=['WheelFrontL','WheelFrontR','WheelRearL','WheelRearR'].map(find),steer=find('InteriorSteeringCylinder');
  const wnames=['W_FL','W_FR','W_RL','W_RR'];
  const pos=wheels.map(w=>w.getWorldTranslation());
  const tirename=new Set;wheels.forEach((w,i)=>{const P=pos[i],l=collect(doc,w,tr(-P[0],-P[1],-P[2]),[]);
    ratioSimplify(l,traffic?(n=>/Rim/.test(n)?.03:/Brake/.test(n)?.03:.5):(n=>/Rim/.test(n)?.3:/Pad/.test(n)?.3:1),traffic?.08:.01);
    if(traffic){build(doc,l.filter(o=>!/Brake/.test(o.name)),wnames[i],car).setTranslation(P)}
    else{const h=doc.createNode(wnames[i]).setTranslation(P);car.addChild(h);build(doc,l.filter(o=>!/Pad/.test(o.name)),wnames[i]+'_spin',h);build(doc,l.filter(o=>/Pad/.test(o.name)),wnames[i]+'_pad',h)}});
  const sm=steer.getWorldMatrix(),steerParts=collect(doc,steer,invert(sm),[]);
  steer.detach();wheels.forEach(w=>w.detach());
  if(!traffic){build(doc,steerParts,'Steering',car).setMatrix(sm)}
  const body=[];for(const n of scene.listChildren())if(n!==car)collect(doc,n,tr(0,0,0),body);
  let use=body;if(traffic)use=body.filter(o=>!/Interior|Hinge|Under$|Wiper|Gasket|Handle|HoodInterior/.test(o.name)||/InteriorFloor$|InteriorRearHatch|InteriorRearPanels/.test(o.name));
  ratioSimplify(use,traffic?(n=>/Glass|Wind|Rearwindow/i.test(n)?.08:.1):(n=>/Panels|Hood$|Pillars/.test(n)?.75:/Seats/.test(n)?.5:.6),traffic?.02:.0015);
  build(doc,use,'Body',car);
  for(const n of scene.listChildren())if(n!==car)n.dispose();
  old.forEach(n=>n.isDisposed()||n.dispose());
  for(const e of root.listExtensionsUsed())if(/variants|transmission|iridescence/.test(e.extensionName))e.dispose();
  return doc}
function invert(m){const [a,b,c,,d,e,f,,g,h,i,,x,y,z]=m;const det=a*(e*i-f*h)-d*(b*i-c*h)+g*(b*f-c*e);const r=[(e*i-f*h),-(b*i-c*h),(b*f-c*e),0,-(d*i-f*g),(a*i-c*g),-(a*f-c*d),0,(d*h-e*g),-(a*h-b*g),(a*e-b*d),0,0,0,0,1].map((v,k)=>k<12?v/det:v);for(let k=0;k<3;k++)r[12+k]=-(r[k]*x+r[4+k]*y+r[8+k]*z);return r}
async function gt(traffic){const doc=await io.read(vsrc),root=doc.getRoot(),scene=root.listScenes()[0]||root.getDefaultScene(),top=scene.listChildren();
  const all=[...root.listNodes()],car=doc.createNode('Car');scene.addChild(car);
  ['W_FL','W_FR','W_RL','W_RR'].forEach((nm,i)=>{const w=all.find(n=>n.getName()===`Wheel_${i}_steer`);const P=w.getWorldTranslation(),l=collect(doc,w,tr(-P[0],-P[1],-P[2]),[]);w.detach();
    if(traffic){const t=l.filter(o=>/tire|rim_barrel|spoke/.test(o.name));ratioSimplify(t,.2,.05);build(doc,t,nm,car).setTranslation(P)}
    else{const h=doc.createNode(nm).setTranslation(P);car.addChild(h);build(doc,l.filter(o=>!/caliper/.test(o.name)),nm+'_spin',h);build(doc,l.filter(o=>/caliper/.test(o.name)),nm+'_pad',h)}});
  const body=[];for(const n of scene.listChildren())if(n!==car)collect(doc,n,tr(0,0,0),body);
  let st=body.filter(o=>/^steering_(wheel|hub|spoke)/.test(o.name)),rest=body.filter(o=>!st.includes(o));
  if(traffic){rest=rest.filter(o=>!/seat|dash|gauge|vent|console|shift|pedal|floor|face|mirror_|headrest|instrument|trim|display|rearview|core/.test(o.name));ratioSimplify(rest,.45,.03)}
  else{let c=[0,0,0];const hub=st.find(o=>/hub/.test(o.name)).p.getAttribute('POSITION'),a=hub.getMinNormalized([]),b=hub.getMaxNormalized([]);c=a.map((v,i)=>(v+b[i])/2);
    for(const o of st)transformMesh(doc.createMesh().addPrimitive(o.p),tr(-c[0],-c[1],-c[2]));build(doc,st,'Steering',car).setTranslation(c)}
  build(doc,rest,'Body',car);for(const n of scene.listChildren())if(n!==car)n.dispose();return doc}
for(const [f,d] of [['car',await concept(false)],['traffic',await concept(true)],['gt',await gt(false)],['gt-traffic',await gt(true)]]){
  await d.transform(prune(),dedup(),unpartition());
  await d.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:f==='car'?[1024,1024]:[16,16],quality:82}));
  if(/traffic/.test(f)){d.getRoot().listTextures().forEach(t=>t.dispose());await d.transform(prune())}
  await d.transform(meshopt({encoder:MeshoptEncoder,level:'medium'}));
  await io.write(`${out}/${f}.glb`,d);
  const r=d.getRoot();console.log(f,tris(d),'tris',r.listNodes().map(n=>n.getName()+':'+n.getTranslation().map(v=>v.toFixed(2))+':'+(n.getMesh()?.listPrimitives().map(p=>p.getMaterial()?.getName()).join('|')??'')).join('\n  '))}
