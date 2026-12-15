// Shared procedural geometry for the Velocity GT. No external models or textures.
export function generateVelocity(recipe){
 const out=[],PI=Math.PI;
 const V=(a,b)=>a.map((v,i)=>v-b[i]), A=(a,b)=>a.map((v,i)=>v+b[i]), M=(a,s)=>a.map(v=>v*s), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>M(a,1/(Math.hypot(...a)||1));
 function mesh(name,mat,verts,idx,wheel=-1,spin=false){out.push({name,mat,verts,idx,wheel,spin})}
 function rings(rs){const v=rs.flat(),f=[],n=rs[0].length;for(let j=0;j<rs.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=b+n,d=a+n;f.push(a,b,c,a,c,d)}for(let i=1;i<n-1;i++){f.push(0,i+1,i);let k=(rs.length-1)*n;f.push(k,k+i,k+i+1)}return [v,f]}
 function cuboid(x,y,z,w,h,d){return rings([-d/2,d/2].map(k=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([a,b])=>[x+a,y+b,z+k])))}
 function axisPoint(v,axis){return axis==='x'?[v[2],v[0],v[1]]:axis==='y'?[v[1],v[2],v[0]]:v}
 function cylinder(a){const [x,y,z,r,len,n,ax]=a;return rings([-len/2,len/2].map(k=>Array.from({length:n},(_,i)=>A([x,y,z],axisPoint([r*Math.cos(i*2*PI/n),r*Math.sin(i*2*PI/n),k],ax)))))}
 function torus(a){const [x,y,z,r,t,n,m,ax]=a,v=[],f=[];for(let i=0;i<n;i++){let u=i*2*PI/n;for(let j=0;j<m;j++){let p=j*2*PI/m;v.push(A([x,y,z],axisPoint([(r+t*Math.cos(p))*Math.cos(u),(r+t*Math.cos(p))*Math.sin(u),t*Math.sin(p)],ax)))}}for(let i=0;i<n;i++)for(let j=0;j<m;j++){let a=i*m+j,b=((i+1)%n)*m+j,c=((i+1)%n)*m+(j+1)%m,d=i*m+(j+1)%m;f.push(a,b,c,a,c,d)}return [v,f]}
 function part(p,mirror=1,wheel=-1,spin=false){
 const [name,mat,type,a]=p;let v,f;
 if(type==='box')[v,f]=cuboid(...a);
 else if(type==='quad'){v=a;f=[0,1,2,0,2,3]}
 else if(type==='loft'){[v,f]=rings(a.map(([z,w,b,s,t,tw])=>[[-w*.78,b],[w*.78,b],[w,s],[tw,t-.05],[tw*.55,t-(name==='body'&&z>=-.65&&z<=.55?.32:0)],[-tw*.55,t-(name==='body'&&z>=-.65&&z<=.55?.32:0)],[-tw,t-.05],[-w,s]].map(([x,y])=>[x,y,z])))}
 else if(type==='cylinder')[v,f]=cylinder(a);
 else if(type==='torus')[v,f]=torus(a);
 else if(type==='beam'){const [p,q,w,d=w]=a,delta=V(q,p),len=Math.hypot(...delta),z=unit(delta),x=unit(cross(Math.abs(z[0])>.92?[0,1,0]:[1,0,0],z)),y=cross(z,x),mid=M(A(p,q),.5);[v,f]=cuboid(0,0,0,d,w,len);v=v.map(k=>A(mid,A(M(x,k[0]),A(M(y,k[1]),M(z,k[2])))))}
 else throw Error('Unknown geometry '+type);
 if(mirror<0){v=v.map(([x,y,z])=>[-x,y,z]);f=f.flatMap((_,i)=>i%3===0?[f[i],f[i+2],f[i+1]]:[])}
 mesh(name+(mirror<0?'_L':wheel>=0?'_'+wheel:''),mat,v,f,wheel,spin)
 }
 recipe.body.forEach(p=>part(p));recipe.symmetric.forEach(p=>{part(p);part(p,-1)});
 const {centers,radius,width,segments,spokes}=recipe.wheels;
 centers.forEach(([cx,cy,cz],i)=>{let sign=Math.sign(cx),edge=sign*(width/2+.009);
 // Rounded tire shoulders, open rim and visible ventilated brake disc.
 part(['tire','rubber','torus',[0,0,0,radius-.075,.075,segments,10,'x']],1,i,true);
 part(['tread','rubber','cylinder',[0,0,0,radius-.015,width*.73,segments,'x']],1,i,true);
 // Thin black wheel face covers tread cap but preserves wheel lip.
 part(['rim_barrel','carbon','cylinder',[edge*.82,0,0,.285,.046,segments,'x']],1,i,true);
 part(['rim_lip','alloy','torus',[edge,0,0,.273,.020,segments,8,'x']],1,i,true);
 part(['brake_disc','brake','cylinder',[edge*.69,0,0,.205,.023,segments,'x']],1,i,false);
 part(['caliper','caliper','box',[edge*.78,.15,.13,.05,.12,.13]],1,i,false);
 part(['hub','alloy','cylinder',[edge*1.05,0,0,.071,.045,16,'x']],1,i,true);
 for(let j=0;j<spokes;j++){const a=j*2*PI/spokes;part(['spoke_'+j,'alloy','beam',[[edge,.045*Math.cos(a),.045*Math.sin(a)],[edge,.253*Math.cos(a+.16),.253*Math.sin(a+.16)],.048,.035]],1,i,true)}
 });
 return out;
}
export function buildVelocityGT(THREE,recipe){
 const group=new THREE.Group(),materials={},wheels=[],parts=generateVelocity(recipe);
 for(const [key,m] of Object.entries(recipe.materials))materials[key]=new THREE.MeshStandardMaterial({color:m.color,metalness:m.metal||0,roughness:m.rough??.5,transparent:m.opacity!=null,opacity:m.opacity??1,depthWrite:m.opacity==null,side:THREE.DoubleSide,emissive:m.emissive?m.color:0x000000,emissiveIntensity:m.emissive||0});
 recipe.wheels.centers.forEach((c,i)=>{const pivot=new THREE.Group(),spin=new THREE.Group();pivot.position.set(...c);pivot.add(spin);group.add(pivot);wheels.push({pivot,tire:spin,rim:spin,front:c[2]>0})});
 // Merge static pieces by material; preserve independent front steering and wheel spin groups.
 const batches=new Map(),steeringWheel=new THREE.Group();steeringWheel.position.set(-.42,1.02,.24);group.add(steeringWheel);
 for(const p of parts){const steering=/^steering_(wheel|hub|spoke)/.test(p.name);const key=p.wheel+':'+p.spin+':'+p.mat+':'+steering;if(!batches.has(key))batches.set(key,{...p,verts:[],idx:[]});const b=batches.get(key),off=b.verts.length;b.verts.push(...(steering?p.verts.map(v=>[v[0]+.42,v[1]-1.02,v[2]-.24]):p.verts));b.idx.push(...p.idx.map(i=>i+off))}
 for(const p of batches.values()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p.verts.flat(),3));g.setIndex(p.idx);g.computeVertexNormals();const m=new THREE.Mesh(g,materials[p.mat]);m.name=p.name;(/^steering_(wheel|hub|spoke)/.test(p.name)?steeringWheel:p.wheel<0?group:p.spin?wheels[p.wheel].tire:wheels[p.wheel].pivot).add(m)}
 return {group,wheels,steeringWheel,paint:materials.paint,triangleCount:parts.reduce((n,p)=>n+p.idx.length/3,0),dispose:()=>{group.traverse(o=>{if(o.isMesh)o.geometry.dispose()});Object.values(materials).forEach(m=>m.dispose())}};
}

// All four player cars share the efficient detailed chassis, with their own
// roof height, proportions, colors, trim and wing configuration. Traffic stays lightweight.
export function buildPlayerCar(THREE,base,profile,index){
 const recipe=JSON.parse(JSON.stringify(base));
 if(index!==0){recipe.materials.paint.color='#'+profile.color.toString(16).padStart(6,'0');recipe.materials.accent.color=recipe.materials.paint.color;
  if(index===1||index===3){recipe.body=recipe.body.filter(p=>!p[0].startsWith('rear_wing'));recipe.symmetric=recipe.symmetric.filter(p=>p[0]!=='wing_support')}
  if(index===2){const wing=recipe.body.find(p=>p[0]==='rear_wing');if(wing){wing[3][3]=1.83;wing[3][5]=.36}}
  if(index===3){for(const x of [-.43,.43])recipe.body.push(['roof_rail_'+x,'carbon','box',[x,1.43,-.22,.055,.085,.90]]);}
 }
 const car=buildVelocityGT(THREE,recipe),sx=profile.w/1.95,sy=profile.h/1.24,sz=profile.l/4.7;
 car.group.scale.set(sx,sy,sz);car.cabinScale=[sx,sy,sz];
 // Keep tires circular and at road height on the differently proportioned chassis.
 for(const w of car.wheels){w.pivot.position.y=.39/sy;w.pivot.scale.set(1/sx,1/sy,1/sz)}
 return car;
}
