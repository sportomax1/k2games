// Wave 5 — procedural atmosphere, projected wet-light reflections, glow and speed blur.
export const WEATHER_MODES=['off','light','heavy','auto'];
export function weatherSample(mode,t){const cycle=.48+.36*Math.sin(t*.045)+.12*Math.sin(t*.13+1);return mode==='off'?0:mode==='light'?.28:mode==='heavy'?1:Math.max(.12,Math.min(1,cycle))}
export function adaptiveScale(scale,fps){return fps<47?Math.max(.65,scale-.10):fps>57?Math.min(1,scale+.05):scale}
export function createLook(THREE,scene,renderer,plan,cityRuntime){
 const baseBackground=scene.background,baseFog=scene.fog,baseDensity=baseFog.density,baseFogColor=baseFog.color.clone(),baseExposure=renderer.toneMappingExposure;
 const hemi=scene.children.find(o=>o.isHemisphereLight),moon=scene.children.find(o=>o.isDirectionalLight),baseHemi=hemi?.intensity??2,baseMoon=moon?.intensity??1.55;
 const layer=new THREE.Group();layer.name='Wave 5 atmosphere';scene.add(layer);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const sky=new THREE.Mesh(new THREE.SphereGeometry(650,24,16),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{clock:{value:0},storm:{value:.5},phase:{value:.35}},
  vertexShader:'varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec3 vDir; uniform float clock,storm,phase; float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);} void main(){vec3 d=normalize(vDir); float h=max(d.y,0.); vec3 horizon=mix(vec3(.11,.14,.18),vec3(.23,.19,.19),phase); vec3 zenith=mix(vec3(.015,.025,.05),vec3(.055,.08,.13),phase); vec3 c=mix(horizon,zenith,pow(h,.45)); vec2 p=d.xz/(h+.24)*2.4+vec2(clock*.012,clock*.004); float n=noise(p)*.55+noise(p*2.1)*.29+noise(p*4.3)*.16; float cloud=smoothstep(.42,.72,n+storm*.14)*smoothstep(.01,.16,h); c=mix(c,vec3(.12,.145,.18)*(1.-storm*.55),cloud*.8); float m=pow(max(0.,dot(d,normalize(vec3(-.40,.65,-.50)))),900.); c+=vec3(.42,.45,.46)*m*(1.-cloud); gl_FragColor=vec4(c,1.); #include <tonemapping_fragment> \n #include <colorspace_fragment> \n }'.replace(' #include','\n#include')
 }));sky.frustumCulled=false;sky.renderOrder=-10;layer.add(sky);
 function texture(kind){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const g=ctx.createRadialGradient(64,64,0,64,64,63);if(kind==='shadow'){g.addColorStop(0,'rgba(0,0,0,.85)');g.addColorStop(.40,'rgba(0,0,0,.45)');g.addColorStop(1,'rgba(0,0,0,0)')}else{g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.18,'rgba(255,255,255,.58)');g.addColorStop(.48,'rgba(255,255,255,.14)');g.addColorStop(1,'rgba(255,255,255,0)')}ctx.fillStyle=g;ctx.fillRect(0,0,128,128);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex}
 const glowTex=texture('glow'),shadowTex=texture('shadow'),dummy=new THREE.Object3D(),plane=new THREE.PlaneGeometry(1,1);
 const lamps=(plan?.boxes||[]).filter(b=>['lamp','signalRed','signalGreen'].includes(b.m)),signs=plan?.signs||[];
 const sources=lamps.map(b=>({x:b.x,y:b.y,z:b.z,color:b.m==='signalRed'?0xd65e4d:b.m==='signalGreen'?0x91b69f:0xffc889,size:b.m==='lamp'?4.5:1.3}));
 for(const s of signs){let hash=0;for(const c of s.text||'')hash=(hash*31+c.charCodeAt(0))>>>0;const palette=[0xe7c39a,0x9db8d0,0xcfa59b,0xb7c5ac];sources.push({x:s.x,y:s.y,z:s.z,color:palette[hash%palette.length],size:5})}
 const haloMat=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.43,side:THREE.DoubleSide,toneMapped:false});
 const halos=new THREE.InstancedMesh(plane,haloMat,Math.max(1,sources.length));halos.frustumCulled=false;halos.count=0;layer.add(halos);
 const reflectionMat=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.35,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false});
 const reflSources=[];
 for(const s of sources){const gx=Math.round(s.x/120)*120,gz=Math.round(s.z/120)*120,dx=Math.abs(s.x-gx),dz=Math.abs(s.z-gz);if(Math.min(dx,dz)>54)continue;const alongZ=dx<=dz;reflSources.push({...s,x:alongZ?gx+clamp(s.x-gx,-8,8):s.x,z:alongZ?s.z:gz+clamp(s.z-gz,-8,8),alongZ})}
 const reflections=new THREE.InstancedMesh(plane,reflectionMat,Math.max(1,reflSources.length));reflections.frustumCulled=false;reflections.count=0;layer.add(reflections);
 const shadowMat=new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const carShadow=new THREE.Mesh(plane,shadowMat);carShadow.rotation.x=-Math.PI/2;layer.add(carShadow);
 const tailMat=reflectionMat.clone();tailMat.color.setHex(0xe34638);const tail=new THREE.Mesh(plane,tailMat);tail.rotation.x=-Math.PI/2;layer.add(tail);
 const headMat=reflectionMat.clone();headMat.color.setHex(0xffe3b7);const head=new THREE.Mesh(plane,headMat);head.rotation.x=-Math.PI/2;layer.add(head);
 const carGlows=new THREE.Group();layer.add(carGlows);
 for(const [z,c] of [[-1,0xf45242],[1,0xffe8c7]])for(const x of [-1,1]){const m=haloMat.clone();m.color.setHex(c);const o=new THREE.Mesh(plane,m);o.userData={x,z};carGlows.add(o)}
 // Soft projected contact shadows for nearby static objects, no expensive shadow maps.
 const shadowSites=[...(plan?.trees||[]).map(t=>({x:t.x,z:t.z,w:3,d:3})),...(plan?.buildings||[]).map(b=>({x:b.x,z:b.z,w:b.w+5,d:b.d+5}))];
 const staticShadows=new THREE.InstancedMesh(plane,shadowMat,Math.max(1,shadowSites.length));staticShadows.frustumCulled=false;staticShadows.count=0;layer.add(staticShadows);
 // One full-screen pass, with small radial blur and thresholded glow; no external postprocessing dependency.
 const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false,type:renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType});
 const postScene=new THREE.Scene(),postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const postMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{tex:{value:target.texture},pixel:{value:new THREE.Vector2(1,1)},speed:{value:0},glow:{value:.2},exposure:{value:1.22}},
 vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:'varying vec2 vUv;uniform sampler2D tex;uniform vec2 pixel;uniform float speed,glow,exposure;vec3 bright(vec3 c){return max(c-vec3(.66),vec3(0.));}void main(){vec2 d=(vUv-.5)*speed*.021;vec3 c=texture2D(tex,vUv).rgb; c=c*.58+texture2D(tex,clamp(vUv-d,0.,1.)).rgb*.23+texture2D(tex,clamp(vUv+d,0.,1.)).rgb*.19;vec3 b=bright(texture2D(tex,vUv+vec2(pixel.x*3.,0.)).rgb)+bright(texture2D(tex,vUv-vec2(pixel.x*3.,0.)).rgb)+bright(texture2D(tex,vUv+vec2(0.,pixel.y*3.)).rgb)+bright(texture2D(tex,vUv-vec2(0.,pixel.y*3.)).rgb);c=(c+b*glow*.25)*exposure;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);gl_FragColor=vec4(c,1.); \n #include <colorspace_fragment> \n }'});
 postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMat));
 let enabled=true,auto=true,scale=1,clock=0,wet=.45,quality='medium',lastW=0,lastH=0,frame=0,perfCooldown=0;const color=new THREE.Color(),fogColor=new THREE.Color(),drawSize=new THREE.Vector2();
 function setEnabled(v){enabled=v;layer.visible=v;if(!v){scene.background=baseBackground;baseFog.density=baseDensity;baseFog.color.copy(baseFogColor);renderer.toneMappingExposure=baseExposure;if(hemi)hemi.intensity=baseHemi;if(moon)moon.intensity=baseMoon;cityRuntime?.setLook?.(false,0)}}
 function resize(){lastW=lastH=0}
 function tick(dt,mode,state,camera,profile,q,inspection=false,freeze=false){quality=q;if(!freeze)clock+=dt;const rain=weatherSample(mode,clock);if(!freeze)wet+=(rain-wet)*(1-Math.exp(-dt*(rain>wet?.25:.045)));if(!enabled)return {rain,wet};
 const phase=.5+.5*Math.sin(clock*.006-.6);sky.visible=!inspection;sky.position.copy(camera.position);sky.material.uniforms.clock.value=clock;sky.material.uniforms.storm.value=rain;sky.material.uniforms.phase.value=phase;
 scene.background=baseBackground;baseFog.density=.0025+rain*.0023;baseFog.color.copy(fogColor.setRGB(.055+phase*.018,.073+phase*.016,.105+phase*.02));renderer.toneMappingExposure=1.18+phase*.13-rain*.06;if(hemi)hemi.intensity=1.75+phase*.45;if(moon)moon.intensity=1.15+phase*.5;
 if(frame++%8===0||freeze)cityRuntime?.setLook?.(true,wet);
 const density=auto?Math.max(.65,scale):1,max=(q==='low'?100:q==='medium'?180:245)*density,cap=Math.floor((q==='low'?45:q==='medium'?100:180)*density);
 let n=0;for(const s of sources){if(n>=cap)break;if(Math.hypot(s.x-camera.position.x,s.z-camera.position.z)>max)continue;dummy.position.set(s.x,s.y,s.z);dummy.quaternion.copy(camera.quaternion);dummy.scale.set(s.size,s.size,1);dummy.updateMatrix();halos.setMatrixAt(n,dummy.matrix);halos.setColorAt(n,color.setHex(s.color));n++}halos.count=n;halos.instanceMatrix.needsUpdate=true;if(halos.instanceColor)halos.instanceColor.needsUpdate=true;
 n=0;reflectionMat.opacity=wet*.45;for(const s of reflSources){if(n>=cap)break;if(Math.hypot(s.x-camera.position.x,s.z-camera.position.z)>max)continue;dummy.position.set(s.x,.045,s.z);dummy.rotation.set(-Math.PI/2,0,s.alongZ?0:Math.PI/2);dummy.scale.set(s.size*.7,s.size*2.6,1);dummy.updateMatrix();reflections.setMatrixAt(n,dummy.matrix);reflections.setColorAt(n,color.setHex(s.color));n++}reflections.count=n;reflections.instanceMatrix.needsUpdate=true;if(reflections.instanceColor)reflections.instanceColor.needsUpdate=true;
 n=0;for(const s of shadowSites){if(n>=cap)break;if(Math.hypot(s.x-camera.position.x,s.z-camera.position.z)>max)continue;dummy.position.set(s.x,.14,s.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(s.w,s.d,1);dummy.updateMatrix();staticShadows.setMatrixAt(n++,dummy.matrix)}staticShadows.count=n;staticShadows.instanceMatrix.needsUpdate=true;
 const sx=Math.sin(state.yaw),cz=Math.cos(state.yaw),ratio=clamp(state.speed/profile.max,0,1);
 carShadow.position.set(state.x,.055,state.z);carShadow.rotation.set(-Math.PI/2,0,-state.yaw);carShadow.scale.set(profile.w*1.9,profile.l*1.45,1);
 for(const [o,dir] of [[tail,-1],[head,1]]){const dist=profile.l*.5+(dir<0?1.6:4.5);o.position.set(state.x+sx*dist*dir,.052,state.z+cz*dist*dir);o.rotation.set(-Math.PI/2,0,-state.yaw);o.scale.set(dir<0?3.2:4.2,dir<0?5.5:12,1);o.material.opacity=wet*(dir<0?.58:.34)}
 for(const o of carGlows.children){const x=o.userData.x*profile.w*.34,z=o.userData.z*profile.l*.5;o.position.set(state.x+cz*x+sx*z,.75,state.z-sx*x+cz*z);o.quaternion.copy(camera.quaternion);o.scale.set(1.3,1.3,1);o.visible=state.mode!==2}
 postMat.uniforms.exposure.value=renderer.toneMappingExposure;postMat.uniforms.speed.value=inspection?0:Math.max(0,(ratio-.55)/.45)*.72;postMat.uniforms.glow.value=q==='low'?.12:.36;return {rain,wet}
 }
 function render(camera,forceFull=false){if(!enabled||quality==='low'){renderer.setRenderTarget(null);renderer.render(scene,camera);return}
 const size=renderer.getDrawingBufferSize(drawSize),factor=forceFull?1:scale,w=Math.max(1,Math.floor(size.x*factor)),h=Math.max(1,Math.floor(size.y*factor));
 if(w!==lastW||h!==lastH){target.setSize(w,h);postMat.uniforms.pixel.value.set(1/w,1/h);lastW=w;lastH=h}
 renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(postScene,postCamera)
 }
 function reportFps(fps){if(!auto||!enabled)return;if(perfCooldown-->0)return;let next=adaptiveScale(scale,fps);if(next!==scale){scale=next;perfCooldown=2}}
 return {tick,render,setEnabled,resize,reportFps,setAuto:v=>{auto=v;perfCooldown=0;if(!v)scale=1},get enabled(){return enabled},get scale(){return scale},get clock(){return clock},get wet(){return wet}};
}
