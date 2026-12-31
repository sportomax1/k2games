import * as T from '../../vendor/three-r170.module.min.js';
import {LANE,clamp} from './engine.mjs';
const BALLS={ocean:[0x123765,0x5b9ad1,0x112e47],ruby:[0x661727,0xc65c54,0x2b0d18],gold:[0x9b6026,0xf3ca87,0x57331b],midnight:[0x181b24,0x727788,0x101316]};
const Y=new T.Vector3(0,1,0);
let seed=83429;
const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
function canvasTexture(w,h,paint){
  const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function mapleTexture(){
  return canvasTexture(512,2048,(c,w,h)=>{
    for(let i=0;i<39;i++){
      const x=i*w/39,b=178+Math.floor(rnd()*38);c.fillStyle=`rgb(${b+27},${b-9},${b-57})`;
      c.fillRect(x,0,w/39+1,h);c.fillStyle='#633d1b28';c.fillRect(x,0,.8,h);
      for(let j=0;j<12;j++){
        const y=(j*177+rnd()*100+i*61)%h;c.fillStyle='#75471d28';c.fillRect(x,y,w/39,1);
        c.strokeStyle=j%2?'#80502327':'#fff1ce35';c.lineWidth=.5;
        const sx=x+rnd()*12;c.beginPath();c.moveTo(sx,y);c.bezierCurveTo(sx+2,y+55,sx-1,y+100,sx+1,y+175);c.stroke();
      }
    }
    for(let n=0;n<4500;n++){
      c.fillStyle=n%2?'#fff4cb0a':'#5e35140c';c.fillRect(rnd()*w,rnd()*h,.4+rnd(),10+rnd()*95);
    }
  });
}
function ballTexture(colors){
  return canvasTexture(512,256,(c,w,h)=>{
    const [a,b,d]=colors.map(x=>'#'+x.toString(16).padStart(6,'0'));c.fillStyle=a;c.fillRect(0,0,w,h);
    for(let k=0;k<26;k++){
      c.strokeStyle=k%3===0?b:d;c.globalAlpha=.15+rnd()*.3;c.lineWidth=4+rnd()*19;
      c.beginPath();const y=rnd()*h;c.moveTo(-30,y);c.bezierCurveTo(w*.35,y+100-rnd()*180,w*.65,y-90+rnd()*180,w+30,y+rnd()*120-60);c.stroke();
    }
    c.globalAlpha=1;
    c.fillStyle='#e9d8b6';c.font='bold 17px system-ui';c.textAlign='center';c.fillText('K2',w*.64,h*.57);
  });
}
function signTexture(title,sub,color='#e9b96f',num=''){
  return canvasTexture(1024,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#263b40');g.addColorStop(1,'#102329');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.strokeStyle='#bc9663';c.lineWidth=3;c.strokeRect(11,11,w-22,h-22);
    c.fillStyle=color;c.textAlign='center';c.font='900 88px system-ui';c.fillText(title,w/2,112);
    c.fillStyle='#f2eee3';c.font='600 34px system-ui';c.fillText(sub,w/2,177);
    if(num){c.fillStyle='#dfb77f';c.font='bold 25px system-ui';c.fillText(num,w/2,226);}
  });
}
function mat(color,roughness=.65,metalness=0){return new T.MeshStandardMaterial({color,roughness,metalness});}
function box(w,h,d,m,x,y,z,scene){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);scene.add(mesh);mesh.receiveShadow=true;return mesh;
}
function plane(w,h,m,x,y,z,scene){const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m);mesh.position.set(x,y,z);scene.add(mesh);return mesh;}
export class Alley {
  constructor(container){
    this.container=container;this.scene=new T.Scene();this.scene.background=new T.Color(0x151c22);this.scene.fog=new T.Fog(0x151c22,24,48);
    this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.07;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.setClearColor(0x151c22);
    this.renderer.domElement.setAttribute('aria-label','Three-dimensional bowling alley');this.renderer.domElement.setAttribute('role','img');container.append(this.renderer.domElement);
    this.camera=new T.PerspectiveCamera(45,1,.035,65);this.camera.position.set(0,1.45,-2.65);this.look=new T.Vector3(0,.25,9.5);
    const scene=this.scene;scene.add(new T.HemisphereLight(0xffeed4,0x344954,1.75));
    const key=new T.DirectionalLight(0xffebd0,1.55);key.position.set(-3,6,10);scene.add(key);
    const deckLight=new T.SpotLight(0xfff1dd,55,15,Math.PI/4,.5,1.9);deckLight.position.set(0,4.4,15.7);deckLight.target.position.set(0,0,18.7);scene.add(deckLight,deckLight.target);
    deckLight.castShadow=true;deckLight.shadow.mapSize.set(1024,1024);deckLight.shadow.bias=-.0003;deckLight.shadow.normalBias=.025;deckLight.shadow.camera.near=.3;deckLight.shadow.camera.far=13;
    const approachLight=new T.PointLight(0xcde6ff,12,11,2);approachLight.position.set(0,2.7,-1.5);scene.add(approachLight);
    this.wood=mapleTexture();
    const wood=new T.MeshPhysicalMaterial({map:this.wood,color:0xffffff,roughness:.29,metalness:.04,clearcoat:.72,clearcoatRoughness:.23});
    const dark=mat(0x28343a,.58),gutter=mat(0x141c22,.32,.4),trim=mat(0x48555b,.35,.5),floor=mat(0x343c3d),pit=mat(0x11161b),wall=mat(0x1d2d32),rail=mat(0x936d4a,.55);
    const deck=mat(0xe2bf85,.38),marks=mat(0x6c422d,.75);
    box(12,.12,31,floor,0,-.14,8,scene);
    // Five parallel lanes, each with actual gutters and a polished maple surface.
    for(let lane=-2;lane<=2;lane++){
      const x=lane*1.65;
      const surface=box(1.066,.07,20.9,wood,x,-.035,9.66,scene);
      surface.receiveShadow=true;
      box(1.066,.06,2.0,deck,x,-.03,-1.79,scene);
      for(const s of [-1,1]){
        // Concave gutter geometry: curved trough beneath the lane lip.
        const vertices=[],indices=[];
        for(let zz=0;zz<=1;zz++)for(let j=0;j<=16;j++){const t=j/16;vertices.push(x+s*(.533+.245*t),-.015-.115*Math.sin(t*Math.PI),-.72+zz*21.1);}
        for(let j=0;j<16;j++){const a=j,b=j+17;indices.push(a,b,a+1,a+1,b,b+1);}
        const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geom.setIndex(indices);geom.computeVertexNormals();
        const gm=gutter.clone();gm.side=T.DoubleSide;const trough=new T.Mesh(geom,gm);scene.add(trough);
        box(.038,.08,21.1,trim,x+s*.79,.006,9.83,scene);
      }
      box(1.07,.006,.022,mat(0x4a2d24),x,.004,0,scene);
      for(let i=-3;i<=3;i++){
        const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute([x+i*.135-.018,.006,4.6+Math.abs(i)*.19,x+i*.135+.018,.006,4.6+Math.abs(i)*.19,x+i*.135,.006,4.8+Math.abs(i)*.19],3));geom.setIndex([0,2,1]);geom.computeVertexNormals();
        const m=new T.Mesh(geom,marks);m.material.side=T.DoubleSide;scene.add(m);
      }
      for(let i=-3;i<=3;i++){const dot=new T.Mesh(new T.CircleGeometry(.014,12),marks);dot.rotation.x=-Math.PI/2;dot.position.set(x+i*.14,.006,-.45);scene.add(dot);}
      box(1.58,.24,1.1,pit,x,-.04,20.68,scene);
      box(1.53,.95,.18,dark,x,1.07,20.16,scene);
      box(1.57,.08,.18,rail,x,.57,20.16,scene);
      const s=plane(1.42,.39,new T.MeshBasicMaterial({map:signTexture(lane===0?'TURKEY TIME':'K2 BOWLING',lane===0?'CHAMPIONSHIP':'MAPLE LANES','#f0ca89',String(lane+3).padStart(2,'0'))}),x,1.1,20.05,scene);s.rotation.y=Math.PI;
      box(1.58,.1,1.35,mat(0xb7a38b),x,.61,19.55,scene);
      // Backlit lane numerals over every pin deck.
      const label=plane(.47,.29,new T.MeshBasicMaterial({map:signTexture('0'+(lane+3),'LANE')}),x,1.73,20.0,scene);label.rotation.y=Math.PI;
    }
    // Side walls, warm wood wainscoting and pinsetter fascia.
    box(10,4.1,.35,wall,0,1.9,21.15,scene);box(.18,3.4,28,wall,-4.42,1.6,8,scene);box(.18,3.4,28,wall,4.42,1.6,8,scene);
    for(const x of [-4.31,4.31]){
      box(.12,.82,26,rail,x,.40,8,scene);box(.15,.06,26,trim,x,.83,8,scene);
      for(let z=-2;z<21;z+=2.8)box(.16,3.4,.12,dark,x,1.6,z,scene);
    }
    box(10,.25,26,mat(0x212b2e),0,3.85,8,scene);
    const glow=new T.MeshBasicMaterial({color:0xffe8c5});
    for(let z=-1;z<21;z+=3.7){
      box(8,.17,.27,trim,0,3.47,z,scene);
      for(let x=-3.3;x<=3.3;x+=1.65){
        box(.97,.045,.22,glow,x,3.36,z,scene);
        box(.035,.025,.18,mat(0xddd5c2),x-.50,3.32,z,scene);
      }
    }
    // Ball return with rack of glossy bowling balls.
    const ballStand=new T.Group();scene.add(ballStand);ballStand.position.set(-.83,.04,-1.06);
    box(.38,.35,1.28,dark,0,.19,0,ballStand);box(.40,.10,.78,rail,0,.39,.17,ballStand);
    box(.24,.25,.32,gutter,0,.32,-.37,ballStand);
    for(let i=0;i<3;i++){
      const m=new T.Mesh(new T.SphereGeometry(.103,24,16),new T.MeshPhysicalMaterial({color:[0x2e5780,0x9d452f,0x394b43][i],roughness:.21,clearcoat:1}));m.position.set(0,.54,.16+i*.21);m.castShadow=true;ballStand.add(m);
    }
    this.pinMeshes=new Map();
    this.pinGeometry=new T.LatheGeometry([[.0,0],[.047,0],[.058,.026],[.060,.070],[.053,.125],[.039,.18],[.025,.235],[.024,.265],[.035,.30],[.031,.338],[.016,.365],[0,.379]].map(([r,y])=>new T.Vector2(r,y)),32);
    this.pinMat=new T.MeshPhysicalMaterial({color:0xfffbec,roughness:.28,clearcoat:.7,clearcoatRoughness:.2});
    this.red=new T.MeshStandardMaterial({color:0xbb302c,roughness:.32});
    this.shadowTex=canvasTexture(128,128,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'#0000009c');g.addColorStop(.35,'#00000068');g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(0,0,w,h);});
    for(let n=1;n<=10;n++)this.pinMeshes.set(n,this.createPin(scene));
    // Neighbor lanes add visual depth without interfering with the playable rack.
    for(const lane of [-2,-1,1,2])for(let row=0;row<4;row++)for(let i=0;i<=row;i++){
      const x=lane*1.65+(i-row/2)*.305,z=18.29+row*.264;
      const p=this.createPin(scene,false);p.group.position.set(x,0,z);p.shadow.position.set(x,.008,z);
    }
    this.ballRoot=new T.Group();scene.add(this.ballRoot);
    this.ballRoll=new T.Group();this.ballRoot.add(this.ballRoll);
    this.ballMaterial=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.18,metalness:.12,clearcoat:1,clearcoatRoughness:.12});
    this.ballMesh=new T.Mesh(new T.SphereGeometry(LANE.ballR,48,32),this.ballMaterial);this.ballMesh.castShadow=true;this.ballRoll.add(this.ballMesh);
    // Dark shallow finger-hole inserts follow the ball as it rotates.
    const holemat=new T.MeshStandardMaterial({color:0x090c11,roughness:.75});
    for(const [x,z,r] of [[-.029,-.040,.012],[.029,-.040,.012],[.0,.028,.017]]){
      const y=Math.sqrt(LANE.ballR**2-x*x-z*z);
      const hole=new T.Mesh(new T.CircleGeometry(r,24),holemat);
      const normal=new T.Vector3(x,y,z).normalize();hole.position.copy(normal.multiplyScalar(LANE.ballR+.0005));hole.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),hole.position.clone().normalize());this.ballRoll.add(hole);
    }
    this.ballShadow=this.makeShadow(scene,.31);
    this.guide=new T.Group();scene.add(this.guide);
    const guideMat=new T.MeshBasicMaterial({color:0xfce2a7,transparent:true,opacity:.76,depthWrite:false});
    const dotGeo=new T.CircleGeometry(.012,12);
    for(let i=0;i<42;i++){const dot=new T.Mesh(dotGeo,guideMat);dot.rotation.x=-Math.PI/2;this.guide.add(dot);}
    this.target=new T.Mesh(new T.RingGeometry(.047,.061,32),new T.MeshBasicMaterial({color:0xfff1c0,side:T.DoubleSide}));this.target.rotation.x=-Math.PI/2;scene.add(this.target);
    this.setBall('ocean');
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();
  }
  createPin(scene,cast=true){
    const group=new T.Group(),body=new T.Mesh(this.pinGeometry,this.pinMat);body.castShadow=cast;body.receiveShadow=cast;group.add(body);
    for(const y of [.244,.269]){
      const band=new T.Mesh(new T.CylinderGeometry(.0285,.029,.010,32,1,true),this.red);band.position.y=y;group.add(band);
    }
    scene.add(group);return {group,shadow:this.makeShadow(scene,.195)};
  }
  makeShadow(scene,size){
    const shadow=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:this.shadowTex,transparent:true,depthWrite:false,opacity:.56}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.009;scene.add(shadow);return shadow;
  }
  resize(){
    const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;
    this.camera.fov=w/h<.8?50:w/h<1.3?46:41;this.camera.updateProjectionMatrix();
  }
  setBall(name){
    if(this.ballName===name)return;this.ballName=name;this.ballMaterial.map?.dispose();this.ballMaterial.map=ballTexture(BALLS[name]||BALLS.ocean);
    this.ballMaterial.needsUpdate=true;
  }
  setQuality(high){this.renderer.shadowMap.enabled=high;this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,high?1.8:1));this.resize();}
  draw(model,mode='follow',dt=.016,replay=false){
    const b=model.ball;if(!b)return;
    this.ballRoot.visible=b.z<20.43;this.ballRoot.position.set(-b.x,b.y,b.z);
    this.ballRoot.rotation.y=Math.atan2(-(b.vx||0),b.vz||1);this.ballRoll.rotation.x=b.angle||0;this.ballRoll.rotation.z=b.side||0;
    this.ballShadow.visible=this.ballRoot.visible;this.ballShadow.position.set(-b.x,.009,b.z);
    for(const [id,m] of this.pinMeshes){
      const p=model.pins.find(pin=>pin.id===id);m.group.visible=m.shadow.visible=!!p?.active;if(!p?.active)continue;
      m.group.position.set(-p.x,p.down?.009:0,p.z);
      const axis=new T.Vector3(p.dz,0,p.dx).normalize();m.group.quaternion.setFromAxisAngle(axis,p.tip);
      m.shadow.position.set(-p.x-p.dx*.09*Math.sin(p.tip),.009,p.z+p.dz*.09*Math.sin(p.tip));m.shadow.scale.y=1+Math.sin(p.tip);
    }
    const aiming=model.phase==='aim'||model.phase==='menu';
    this.guide.visible=this.target.visible=aiming&&!replay;
    if(aiming&&model.controls){
      const start=model.controls.position*.42,aim=model.controls.aim*.49,hook=model.controls.hook;
      for(let i=0;i<this.guide.children.length;i++){
        const z=.15+i*.425,frac=(z+.32)/18.61,curve=hook*Math.pow(Math.max(0,(z-7)/11.3),3)*.18;
        const dot=this.guide.children[i];dot.position.set(-(start+(aim-start)*frac+curve),.011,z);
        dot.visible=Math.abs(dot.position.x)<.53;
      }
      this.target.position.set(-aim,.013,LANE.head-.5);
    }
    let pos,look;
    if(aiming&&!replay){
      pos=new T.Vector3(0,1.08,-3.0);look=new T.Vector3(0,.14,6.0);
    }else if(mode==='deck'||replay){
      pos=new T.Vector3(-1.15,1.24,16.35);look=new T.Vector3(0,.17,18.72);
      if(b.z<14&&replay){pos.set(0,.94,Math.max(-3,b.z-2.7));look.set(-b.x,.14,b.z+3.8);}
    }else if(mode==='lane'){
      pos=new T.Vector3(0,1.08,-3.0);look=new T.Vector3(0,.14,6.0);
    }else{
      pos=new T.Vector3(-b.x*.42,.94,Math.min(16.1,Math.max(-3.0,b.z-2.75)));look=new T.Vector3(-b.x*.4,.14,Math.min(19.05,b.z+4.2));
    }
    // Fast camera transitions on shot/reset, damped movement while rolling.
    const factor=1-Math.exp(-Math.min(.1,dt)*8);
    this.camera.position.lerp(pos,factor);this.look.lerp(look,factor);this.camera.lookAt(this.look);
    this.renderer.render(this.scene,this.camera);
  }
  dispose(){this.resizeObserver.disconnect();this.renderer.dispose();this.renderer.domElement.remove();}
}
// A playable perspective fallback for browsers without WebGL2.
export class FallbackAlley {
  constructor(container){this.container=container;this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-label','Perspective bowling alley');container.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();}
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;this.canvas.width=w;this.canvas.height=h;}
  setBall(name){this.ballName=name;} setQuality(){}
  draw(g){const c=this.ctx,w=this.canvas.width,h=this.canvas.height;if(!w||!h)return;
    const project=(x,z)=>{const f=1/(1+Math.max(0,z+.7)*.19);return {x:w*.5+x*Math.min(w*.9,h*.85)*f,y:h*.16+(h*.75)*f,s:Math.min(w*.9,h*.85)*f};};
    const polygon=(pts,color)=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=color;c.fill();};
    c.fillStyle='#192934';c.fillRect(0,0,w,h);
    polygon([project(-.78,-.7),project(.78,-.7),project(.78,20),project(-.78,20)],'#26323b');
    polygon([project(-.533,-.7),project(.533,-.7),project(.533,20),project(-.533,20)],'#d6a462');
    c.strokeStyle='#a77546';c.lineWidth=1;for(let i=0;i<20;i++){const a=project(-.533+i*1.066/20,-.7),b=project(-.533+i*1.066/20,20);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();}
    for(const p of [...g.pins].reverse()){if(!p.active)continue;const v=project(p.x,p.z);c.save();c.translate(v.x,v.y);c.rotate(p.tip*(p.dx||1));c.fillStyle='#fff5e5';c.beginPath();c.ellipse(0,-v.s*.16,v.s*.045,v.s*.18,0,0,Math.PI*2);c.fill();c.fillStyle='#ad302b';c.fillRect(-v.s*.035,-v.s*.27,v.s*.07,v.s*.018);c.restore();}
    const b=g.ball,v=project(b.x,b.z);if(b.z<20.5){const r=Math.max(3,v.s*.108),grad=c.createRadialGradient(v.x-r*.4,v.y-r*1.3,r*.15,v.x,v.y-r,r);const colors=BALLS[this.ballName]||BALLS.ocean;grad.addColorStop(0,'#'+colors[1].toString(16).padStart(6,'0'));grad.addColorStop(1,'#'+colors[2].toString(16).padStart(6,'0'));c.fillStyle=grad;c.beginPath();c.arc(v.x,v.y-r,r,0,Math.PI*2);c.fill();}
  }
}
