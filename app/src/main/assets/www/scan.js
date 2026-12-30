/* Face scanner: the camera guides a slow head turn, scan-work.js builds the shape, and a viewer shows it.
   Needs log.js for saving. Everything stays in the app's private storage. */
const Scan=(()=>{
const N=window.Phone,el=i=>document.getElementById(i),J=s=>{try{return JSON.parse(s)}catch(_){return null}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},un64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
let ref=null,model=null,mesh=null,levels=null,edges=null;
const css=`.sc{width:100vw;height:100dvh;max-width:none!important;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--bg)}.sc[open]{display:flex;flex-direction:column}
.sc button{width:auto}.scTop{display:grid;grid-template-columns:44px 1fr 44px;gap:8px;align-items:center;padding:12px 16px}.scTop h2{margin:0;text-align:center;font-size:20px}.scTop button{padding:0;width:44px;height:44px;display:grid;place-items:center}
#scSay{min-height:62px;margin:0;padding:0 16px;text-align:center;font-size:24px;line-height:1.25;font-weight:600;display:grid;place-items:center}
#scNum{margin:0;padding:0 16px 6px;text-align:center;font-size:14px;color:var(--dim)}
#scBox{position:relative;flex:1;min-height:0;margin:0 16px}#scBox canvas{position:absolute;inset:0;width:100%;height:100%}
.scFoot{padding:12px 16px 20px;display:grid;gap:8px}.scFoot .go{width:100%}
#scBar{height:14px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--card)}#scBar i{display:block;height:100%;width:0;background:#4c7352}
#svStage{flex:1;min-height:0;position:relative;touch-action:none;cursor:grab}#svStage canvas{display:block;width:100%;height:100%}
#svKey{min-height:44px;padding:0 16px;text-align:center;font-size:15px;color:var(--dim);display:grid;place-items:center}#svKey .ramp{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;width:100%}#svKey .ramp i{height:12px;border-radius:6px;border:1px solid var(--line);background:linear-gradient(90deg,#2b62d9,#e9e4e0,#d9372b)}#svKey b{color:var(--ink);font-weight:600}
#svAgain{background:#4c7352;color:#fff}
#svBtns{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#svBtns button{width:100%;padding:6px 4px;font-size:15px}#svBtns button[aria-pressed=true]{background:#4c7352;color:#fff}
.strip .d3{position:absolute;left:4px;bottom:4px;padding:0 6px;border-radius:6px;background:#000b;color:#fff;font-size:13px;pointer-events:none}`;
const X='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>',FLIP='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><path d="M9 14.6a3.2 3.2 0 0 1 5.6-2.1M15 12.4a3.2 3.2 0 0 1-5.6 2.4M14.9 10.6v2h-2M9.1 16.6v-2h2"/></svg>';

function init(D){
  const s=document.createElement('style');s.textContent=css;document.head.append(s);const p=D.json.face.p;
  ref=new Float32Array(468*3);for(let i=0;i<468;i++){ref[i*3]=p[i*3]/10;ref[i*3+1]=-p[i*3+1]/10;ref[i*3+2]=-p[i*3+2]/10}
  model={p,f:D.json.face.f};
  for(const[id,h]of[['scan',`<div class="scTop"><button id="scFlip" aria-label="Switch camera">${FLIP}</button><h2>Scan face</h2><button id="scX" aria-label="Close">${X}</button></div><p id="scSay" aria-live="polite"></p><p id="scNum" hidden></p><div id="scBox"><canvas id="scView"></canvas></div><div class="scFoot"><div id="scBar" hidden><i></i></div><button id="scGo" class="go">Start</button><button id="scPerm" hidden>Permissions</button>
    <details id="scHow"><summary>Instructions</summary><div class="in"><ul><li>Stand in even light that does not move. Take glasses off and pull hair back.</li><li>Hold the phone still at eye level, about 12 inches (30 cm) away. Turn your head, not the phone.</li><li>Move slowly. Keep your mouth closed and your face relaxed the whole time.</li><li>A side of the ring turns green when that side is done.</li><li>The other camera is sharper, but someone else has to hold the phone.</li></ul></div></details></div>`],
    ['scanView',`<div class="scTop"><span></span><h2 id="svT">3D scan</h2><button id="svX" aria-label="Close">${X}</button></div><div id="svStage"></div><div id="svKey"></div><div class="scFoot"><div id="svBtns"><button data-m="skin">Skin</button><button data-m="diff">Compare with face model</button><button data-m="gap">Filled-in parts</button></div><button id="svAgain" hidden>Build again (improved)</button><button id="svSave">Save 3D file</button></div>`]]){
    const d=document.createElement('dialog');d.id=id;d.className='sc';d.innerHTML=h;document.body.append(d)}
  el('scan').addEventListener('cancel',e=>{e.preventDefault();stop()});el('scanView').addEventListener('cancel',e=>{e.preventDefault();shut()});
  el('scX').onclick=stop;el('svX').onclick=shut;el('scFlip').onclick=()=>{front=!front;open(cb)};el('scPerm').onclick=()=>N.appSettings();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&live&&live.s&&!live.done)stop()});
  const back=window.goBack;window.goBack=()=>{if(el('scan').open){stop();return true}if(el('scanView').open){shut();return true}return back?back():false}}

// ---- finding the face
const tag=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('missing '+src));document.head.append(s)});
let finder=null,seen=null;
async function find(){
  if(finder)return finder;if(!window.FaceMesh)await tag('facemesh/face_mesh.js');
  const m=new FaceMesh({locateFile:f=>'facemesh/'+f});m.setOptions({maxNumFaces:1,refineLandmarks:true,useCpuInference:true,minDetectionConfidence:.5,minTrackingConfidence:.6});m.onResults(r=>{seen=r.multiFaceLandmarks&&r.multiFaceLandmarks[0]||null});await m.initialize();return finder=m}
async function shapes(){if(!edges){if(!window.FACEMESH_TESSELATION)await tag('facemesh/face_mesh.js');edges=window.FACEMESH_TESSELATION.map(e=>[e[0],e[1]])}if(!levels){levels=ScanMesh.levels(edges);mesh=ScanMesh.sheet(levels)}return mesh}

// ---- the guided turn. yaw + = toward the owner's left, pitch + = up
const NEED=[['front',[[0,0]]],['left',[[10,0],[20,0],[30,0],[40,0]]],['right',[[-10,0],[-20,0],[-30,0],[-40,0]]],['up',[[0,10],[0,19]]],['down',[[0,-10],[0,-19]]]],EXTRA=[[50,0],[-50,0]];
const SAY={front:'Look straight at the phone',left:'Slowly turn your head left',right:'Slowly turn your head right',up:'Slowly tilt your head up',down:'Slowly tilt your head down'};
let live=null,cb=null,front=true,work=null;
function say(t){if(el('scSay').textContent!==t)el('scSay').textContent=t}
async function open(done){
  halt();cb=done;const me=live={on:false,got:new Map(),sharp:[],p0:0,step:0};if(!el('scan').open)el('scan').showModal();el('scGo').hidden=false;el('scGo').disabled=true;el('scGo').textContent='Start';el('scPerm').hidden=true;el('scBar').hidden=true;el('scNum').hidden=true;for(const i of['scGo','scHow','scFlip'])el(i).style.visibility='';say('Getting ready');N.awake(true);
  const v=document.createElement('video');v.muted=true;v.playsInline=true;me.v=v;v.style.cssText='position:absolute;width:2px;height:2px;opacity:0;pointer-events:none';el('scBox').append(v);
  try{me.s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:front?'user':'environment',width:{ideal:1920},height:{ideal:1440},frameRate:{ideal:30}}})}
  catch(e){if(live!==me)return;const off=e.name==='NotAllowedError';say(off?'The camera is off for this app':'The camera did not open');el('scPerm').hidden=!off;return}
  if(live!==me){me.s.getTracks().forEach(t=>t.stop());return}
  v.srcObject=me.s;await v.play().catch(()=>{});let m;try{m=await find()}catch(e){if(live===me)say('The face finder did not start');return}if(live!==me)return;
  el('scGo').disabled=false;el('scGo').onclick=()=>{me.on=true;for(const i of['scGo','scHow','scFlip'])el(i).style.visibility='hidden'};loop(me,m)}
function halt(){if(!live)return;const l=live;live=null;if(l.s)l.s.getTracks().forEach(t=>t.stop());if(l.v){l.v.srcObject=null;l.v.remove()}if(work){work.terminate();work=null}N.awake(false)}
function stop(){halt();el('scan').close()}
const full=document.createElement('canvas'),fx=full.getContext('2d',{willReadFrequently:true});
function pose(L,W,H){const p=i=>[L[i].x*W,L[i].y*H,L[i].z*W],s=(a,b)=>a.map((v,k)=>v-b[k]),r=s(p(454),p(234)),u=s(p(10),p(152)),n=[r[1]*u[2]-r[2]*u[1],r[2]*u[0]-r[0]*u[2],r[0]*u[1]-r[1]*u[0]],d=180/Math.PI;return{yaw:Math.atan2(n[0],-n[2])*d,pitch:Math.atan2(-n[1],Math.hypot(n[0],n[2]))*d,wide:Math.max(Math.hypot(r[0],r[1]),Math.hypot(u[0],u[1])/1.18)}}
async function loop(me,m){
  while(live===me&&!me.done){
    const v=me.v,W=v.videoWidth,H=v.videoHeight;if(!W){await new Promise(r=>setTimeout(r,60));continue}
    if(full.width!==W||full.height!==H){full.width=W;full.height=H}fx.drawImage(v,0,0);seen=null;try{await m.send({image:full})}catch(_){}if(live!==me)return;
    const L=seen;let msg='',ps=null;
    if(!L)msg='Put your face in the ring';else{ps=pose(L,W,H);const w=ps.wide/Math.min(W,H),cx=(L[4].x+L[152].x+L[10].x)/3,cy=(L[10].y+L[152].y)/2;
      if(w<.31)msg='Move closer';else if(w>.86)msg='Move back a little';if(w<.31||w>.86){me.stuck=me.stuck||Date.now();if(Date.now()-me.stuck>8000){el('scNum').textContent='Face size reading '+Math.round(w*100)+'% (needs 31-86%), camera '+W+'x'+H;el('scNum').hidden=false}}else{me.stuck=0;el('scNum').hidden=true}if(!msg&&(Math.abs(cx-.5)>.24||Math.abs(cy-.5)>.22))msg='Put your face in the ring'}
    if(!me.on)say(msg||'Ready');else{if(!msg)msg=take(me,L,ps,W,H);say(msg||SAY[NEED[Math.min(me.step,4)][0]])}
    ring(me,W,H,ps);if(me.done)return finish(me);await new Promise(r=>requestAnimationFrame(r))}}
/* keeps the sharpest picture for each angle */
function take(me,L,ps,W,H){
  let x0=1,x1=0,y0=1,y1=0;for(let i=0;i<468;i++){x0=Math.min(x0,L[i].x);x1=Math.max(x1,L[i].x);y0=Math.min(y0,L[i].y);y1=Math.max(y1,L[i].y)}
  const cx=(x0+x1)/2*W,cy=(y0+y1)/2*H,q=Math.round(Math.min((x1-x0)*W,(y1-y0)*H)*.3),bx=Math.max(0,Math.min(W-2*q,cx-q))|0,by=Math.max(0,Math.min(H-2*q,cy-q))|0,d=fx.getImageData(bx,by,2*q,2*q).data,n=2*q;let e=0,b=0,k=0;
  for(let y=2;y<n-2;y+=2)for(let x=2;x<n-2;x+=2){const i=(y*n+x)*4+1,g=4*d[i]-d[i-4]-d[i+4]-d[i-n*4]-d[i+n*4];e+=g*g;b+=d[i];k++}
  e/=k;b/=k;if(b<48)return'Find more light';me.sharp.push(e);if(me.sharp.length>90)me.sharp.shift();const mid=me.sharp.slice().sort((a,b)=>a-b)[me.sharp.length>>1];
  if(me.step===0){me.p0=ps.pitch}
  const yaw=ps.yaw,pit=ps.pitch-me.p0;
  for(const[ty,tp]of[...NEED.flatMap(s=>s[1]),...EXTRA]){
    if(Math.abs(yaw-ty)>4.5||Math.abs(pit-tp)>(tp||!ty?4.5:11)||(me.step===0&&(ty||tp)))continue;const key=ty+','+tp,old=me.got.get(key);
    const hp=(i,j)=>Math.hypot((L[i].x-L[j].x)*W,(L[i].y-L[j].y)*H);if(!ty&&!tp&&(hp(159,145)/hp(33,133)<.16||Math.abs(yaw)>3.5))continue;
    if(me.sharp.length<4||e<mid*.7||old&&e<old.e*1.08)continue;
    const pad=.12*Math.max((x1-x0)*W,(y1-y0)*H),X0=Math.max(0,x0*W-pad|0),Y0=Math.max(0,y0*H-pad|0),X1=Math.min(W,x1*W+pad|0),Y1=Math.min(H,y1*H+pad|0),s=me.k=me.k||Math.min(1,700/ps.wide),c=document.createElement('canvas');
    c.width=Math.round((X1-X0)*s);c.height=Math.round((Y1-Y0)*s);const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(full,X0,Y0,X1-X0,Y1-Y0,0,0,c.width,c.height);
    const lm=new Float32Array(478*3);for(let i=0;i<478;i++){lm[i*3]=(L[i].x*W-X0)*s;lm[i*3+1]=(L[i].y*H-Y0)*s;lm[i*3+2]=L[i].z*W*s}
    me.got.set(key,{e,c,lm,yaw,pitch:pit,cx:(W/2-X0)*s,cy:(H/2-Y0)*s,s,W,H});break}
  while(me.step<5&&NEED[me.step][1].every(t=>me.got.has(t.join())))me.step++;if(me.step===5)me.done=true;return''}
function ring(me,W,H,ps){
  const c=el('scView'),r=Math.min(devicePixelRatio||1,2),w=c.clientWidth*r|0,h=c.clientHeight*r|0;if(c.width!==w||c.height!==h){c.width=w;c.height=h}const g=c.getContext('2d'),k=Math.max(w/W,h/H);
  g.clearRect(0,0,w,h);const rx=Math.min(w*.43,h*.40*.78),ry=rx/.78,cx=w/2,cy=h/2;g.save();g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.clip();if(front){g.translate(w,0);g.scale(-1,1)}g.drawImage(full,(w-W*k)/2,(h-H*k)/2,W*k,H*k);g.restore();
  // on the mirrored picture the owner's left is on the left; seen by someone else it is on the right
  const at={left:front?Math.PI:0,right:front?0:Math.PI,up:-Math.PI/2,down:Math.PI/2},dim='#8a80855c';g.lineCap='round';g.lineWidth=9*r;
  NEED.forEach(([n,T],i)=>{if(!i)return;const a=at[n],q=.68,m=T.filter(t=>me.got.has(t.join())).length/T.length,R=[cx,cy,rx+12*r,ry+12*r,0];g.strokeStyle=me.on&&me.step===i?'#8f8a5a':dim;g.beginPath();g.ellipse(...R,a-q,a+q);g.stroke();if(m){g.strokeStyle='#5fa56a';g.beginPath();g.ellipse(...R,a-q*m,a+q*m);g.stroke()}
    if(me.on&&me.step===i){g.fillStyle='#fff';g.strokeStyle='#000a';g.lineWidth=2*r;g.save();g.translate(cx+Math.cos(a)*(rx-34*r),cy+Math.sin(a)*(ry-34*r));g.rotate(a);g.beginPath();g.moveTo(14*r,0);g.lineTo(-8*r,-14*r);g.lineTo(-8*r,14*r);g.closePath();g.stroke();g.fill();g.restore();g.lineWidth=9*r}})}
const jpg=(c,q)=>c.toDataURL('image/jpeg',q);
const build=(frames,f,sf,at)=>new Promise((ok,no)=>{work=new Worker('scan-work.js');work.onerror=e=>no(Error(e.message));work.onmessage=e=>{const d=e.data;if(d.at){at(Math.round(d.at*100));return}work.terminate();work=null;d.done?ok(d.done):no(Error(d.bad))};work.postMessage({frames,edges,f,sf,ref,size:1536},frames.map(q=>q.px.buffer))});
const sheet=r=>{const t=document.createElement('canvas');t.width=t.height=1536;t.getContext('2d').putImageData(new ImageData(r.tex,1536,1536),0,0);return jpg(t,.95)},pack=r=>b64(new Uint8Array(Int16Array.from(r.P,v=>Math.max(-32767,Math.min(32767,Math.round(v*100)))).buffer));
/* an older scan is built once more from the camera pictures kept with it */
async function rebuild(id,s,at){
  await shapes();const frames=[];for(let i=0;i<s.n;i++){const m=new Image();m.src=N.get('u_sf_'+id+'_'+i);await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(m,0,0);const d=g.getImageData(0,0,c.width,c.height);frames.push({w:d.width,h:d.height,px:d.data,cx:s.cams[i].cx,cy:s.cams[i].cy,lm:new Float32Array(un64(s.lm[i]).buffer)})}
  const r=await build(frames,s.f,.15,at);if(!(r.stats.tracks.at(-1)>=60))throw Error('few');
  if(!N.put('u_sx_'+id,sheet(r))||!N.put('u_sc_'+id,JSON.stringify({...s,v:2,p:pack(r),c:b64(Uint8Array.from(r.conf,v=>v*255)),f:r.f,cams:r.cams,place:r.place,stats:r.stats})))throw Error('space')}
async function finish(me){
  me.s.getTracks().forEach(t=>t.stop());say('Building your face');el('scBar').hidden=false;el('scGo').hidden=true;const bar=el('scBar').firstChild;bar.style.width='0';
  const G=[...me.got.values()];G.sort((a,b)=>Math.hypot(a.yaw,a.pitch)-Math.hypot(b.yaw,b.pitch));const F=G[0];
  try{await shapes();const lens=(+N.lens(front)||.75)*Math.max(F.W,F.H)*F.s;
    const frames=G.map(q=>{const d=q.c.getContext('2d').getImageData(0,0,q.c.width,q.c.height);return{w:d.width,h:d.height,px:d.data,cx:q.cx,cy:q.cy,lm:q.lm}});
    const r=await build(frames,lens,.1,v=>bar.style.width=v+'%');
    if(live!==me)return;if(!(r.stats.tracks.at(-1)>=150))throw Error('few');
    const id=uid();
    const th=document.createElement('canvas');th.width=th.height=264;const k=264/Math.min(F.c.width,F.c.height);th.getContext('2d').drawImage(F.c,(264-F.c.width*k)/2,(264-F.c.height*k)/2,F.c.width*k,F.c.height*k);
    const ok=N.put('u_sx_'+id,sheet(r))&&N.put('u_th_'+id,jpg(th,.85))&&G.every((q,i)=>N.put('u_sf_'+id+'_'+i,jpg(q.c,.92)))&&N.put('u_sc_'+id,JSON.stringify({v:2,p:pack(r),c:b64(Uint8Array.from(r.conf,v=>v*255)),n:G.length,f:r.f,cams:r.cams,place:r.place,stats:r.stats,lm:G.map(q=>b64(new Uint8Array(q.lm.buffer)))}));
    if(!ok){drop(id);say('The phone is out of space');again();return}
    const c=cb;stop();c(id)}
  catch(e){console.warn(e);if(live!==me)return;say(e.message==='few'?'Too little skin detail showed. Try more light and move slower.':'The scan did not work. Try again.');again()}}
function again(){el('scBar').hidden=true;el('scGo').hidden=false;el('scGo').disabled=false;el('scGo').textContent='Try again';el('scGo').onclick=()=>open(cb);for(const i of['scGo','scHow'])el(i).style.visibility='';N.awake(false)}
function drop(id){for(const n of J(N.names())||[])if(n==='u_sc_'+id||n==='u_sx_'+id||n==='u_th_'+id||n.startsWith('u_sf_'+id+'_'))N.del(n)}

// ---- the viewer
let V=null;
const inch=mm=>{let n=Math.round(Math.abs(mm)/25.4*64);const w=n/64|0;let a=n%64,b=64;while(a&&!(a%2)){a/=2;b/=2}return(a?(w?w+' ':'')+a+'/'+b:w)+'"'};
async function view(id,title){
  const s=J(N.get('u_sc_'+id)),pic=N.get('u_sx_'+id);if(!s||!pic)return;el('scanView').showModal();el('svT').textContent=title||'3D scan';el('svKey').textContent='Opening';await shapes();
  const P=new Int16Array(un64(s.p).buffer),C=un64(s.c),n=mesh.at.length,pos=new Float32Array(n*3),nor=new Float32Array(n*3),all=Float64Array.from(P,v=>v/100);let F=levels[3].F,nn=ScanMesh.normals(all,F);if(nn[4*3+2]<0)nn=nn.map(v=>-v);
  const g=new THREE.BufferGeometry();for(let i=0;i<n;i++)for(let k=0;k<3;k++){pos[i*3+k]=all[mesh.at[i]*3+k];nor[i*3+k]=nn[mesh.at[i]*3+k]}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('uv',new THREE.BufferAttribute(mesh.uv,2));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
  // which way round the triangles go decides what the saved file shows as the outside
  const I=mesh.idx.slice(),a=I[0]*3,b=I[1]*3,c=I[2]*3,u=[0,1,2].map(k=>pos[b+k]-pos[a+k]),w=[0,1,2].map(k=>pos[c+k]-pos[a+k]);if((u[1]*w[2]-u[2]*w[1])*nor[a]+(u[2]*w[0]-u[0]*w[2])*nor[a+1]+(u[0]*w[1]-u[1]*w[0])*nor[a+2]<0)for(let i=0;i<I.length;i+=3){const t=I[i];I[i]=I[i+1];I[i+1]=t}
  g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingBox();const mid=g.boundingBox.getCenter(new THREE.Vector3());
  const st=el('svStage');st.innerHTML='';const ren=new THREE.WebGLRenderer({antialias:true,alpha:true});ren.setPixelRatio(Math.min(devicePixelRatio,2));st.append(ren.domElement);const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(18,1,10,4000),base=new THREE.Group();scene.add(base);
  const tex=new THREE.Texture(),im=new Image();tex.flipY=false;tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;im.onload=()=>{tex.image=im;tex.needsUpdate=true;if(V)V.need=true};im.src=pic;
  const skin=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}),clay=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),o=new THREE.Mesh(g,skin);o.position.copy(mid).negate();base.add(o);
  scene.add(new THREE.HemisphereLight(0xffffff,0x8a8280,.55));const l=new THREE.DirectionalLight(0xffffff,.62);l.position.set(-.7,.7,.8);scene.add(l);
  const me=V={need:true,ren,mode:'skin',yaw:0,pitch:0,zoom:1,g,I,pos,nor,pic};
  const size=()=>{const w=st.clientWidth,h=st.clientHeight;if(!w||!h)return;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();me.need=true};me.ro=new ResizeObserver(size);me.ro.observe(st);size();
  const D=new Map();let pd=0,tap=0;const up=e=>D.delete(e.pointerId);
  st.onpointerdown=e=>{try{st.setPointerCapture(e.pointerId)}catch(_){}D.set(e.pointerId,[e.clientX,e.clientY]);if(D.size===1){if(e.timeStamp-tap<300){me.yaw=me.pitch=0;me.zoom=1;me.need=true}tap=e.timeStamp}if(D.size===2){const a=[...D.values()];pd=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])}};
  st.onpointermove=e=>{const o=D.get(e.pointerId);if(!o)return;const dx=e.clientX-o[0],dy=e.clientY-o[1];D.set(e.pointerId,[e.clientX,e.clientY]);if(D.size===2){const a=[...D.values()],d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pd)me.zoom=Math.min(6,Math.max(.7,me.zoom*d/pd));pd=d}else{me.yaw=Math.max(-1.9,Math.min(1.9,me.yaw+dx*.009));me.pitch=Math.max(-1.3,Math.min(1.3,me.pitch+dy*.007))}me.need=true};st.onpointerup=st.onpointercancel=up;
  const draw=()=>{if(V!==me)return;if(me.need){me.need=false;base.rotation.set(me.pitch,me.yaw,0);const h=g.boundingBox.max.y-g.boundingBox.min.y,w=g.boundingBox.max.x-g.boundingBox.min.x;cam.position.z=Math.max(h*1.12,w*1.32/cam.aspect)/2/Math.tan(9*Math.PI/180)/me.zoom+60;ren.render(scene,cam)}requestAnimationFrame(draw)};draw();
  let diff=null;const paint=(f,def)=>{const c=g.attributes.color;for(let i=0;i<n;i++)c.setXYZ(i,...f(mesh.at[i]));c.needsUpdate=true};
  const mode=m=>{me.mode=m;for(const b of el('svBtns').children)b.setAttribute('aria-pressed',b.dataset.m===m);o.material=m==='skin'?skin:clay;me.need=true;
    if(m==='skin')el('svKey').textContent='';
    else if(m==='shape'){paint(()=>[.78,.74,.72]);el('svKey').textContent='Shape only'}
    else if(m==='gap'){let k=0;for(const v of C)k+=v>=102;paint(i=>C[i]>=102?[.78,.74,.72]:[.55,.36,.85]);el('svKey').innerHTML=`<span><b>${Math.round(k/C.length*100)}%</b> measured. Purple was filled in from the skin around it.</span>`}
    else{diff=diff||compare(all);const L=[43/255,98/255,217/255],M=[.91,.89,.88],R=[217/255,55/255,43/255];paint(i=>{const t=Math.max(-1,Math.min(1,diff.d[i]/3.175)),q=t<0?L:R,a=Math.abs(t);return M.map((v,k)=>v+(q[k]-v)*a)});el('svKey').innerHTML=`<span class="ramp"><span>1/8" lower</span><i></i><span>1/8" higher</span></span><span>Half of the face is within <b>${inch(Math.max(diff.mid,.2))}</b> of the face model</span>`}};
  el('svBtns').onclick=e=>{const b=e.target.closest('button');if(b)mode(me.mode===b.dataset.m?'shape':b.dataset.m)};mode('skin');
  const again_=el('svAgain');again_.hidden=!(s.v<2);again_.disabled=false;again_.textContent='Build again (improved)';
  again_.onclick=async()=>{again_.disabled=true;N.awake(true);try{await rebuild(id,s,v=>again_.textContent='Building '+v+'%');if(V===me){shut();view(id,title)}}catch(e){console.warn(e);if(work){work.terminate();work=null}if(V===me){again_.disabled=false;again_.textContent=e.message==='space'?'The phone is out of space':'That did not work. Try again'}}N.awake(false)};
  el('svSave').onclick=()=>{const t=new Date(),f=glb(me);N.save('Face-scan-'+(title||'').replace(/[^\w]+/g,'-').replace(/^-|-$/g,'')+'.glb',b64(f))}}
/* distance of every scan point from the face model, out (+) or in (-) */
function compare(A){
  const p=model.p,n=p.length/3,Q=new Float64Array(n*3);for(let i=0;i<n;i++){Q[i*3]=p[i*3]/10;Q[i*3+1]=-p[i*3+1]/10;Q[i*3+2]=-p[i*3+2]/10}let M=ScanMesh.normals(Q,model.f);if(M[4*3+2]<0)M=M.map(v=>-v);
  const S=5,H=new Map(),key=(x,y,z)=>(x+99)*40000+(y+99)*200+z+99;for(let i=0;i<n;i++){const k=key(Q[i*3]/S|0,Q[i*3+1]/S|0,Q[i*3+2]/S|0);H.has(k)?H.get(k).push(i):H.set(k,[i])}
  const d=new Float32Array(A.length/3);for(let i=0;i<d.length;i++){const x=A[i*3],y=A[i*3+1],z=A[i*3+2],a=x/S|0,b=y/S|0,c=z/S|0;let e=1e9,j=-1;for(let r=1;r<4&&(j<0||e>((r-1)*S)**2);r++)for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++)for(let w=-r;w<=r;w++){if(r>1&&Math.max(Math.abs(u),Math.abs(v),Math.abs(w))<r)continue;const L=H.get(key(a+u,b+v,c+w));if(L)for(const q of L){const t=(Q[q*3]-x)**2+(Q[q*3+1]-y)**2+(Q[q*3+2]-z)**2;if(t<e){e=t;j=q}}}
    if(j<0){d[i]=0;continue}d[i]=(x-Q[j*3])*M[j*3]+(y-Q[j*3+1])*M[j*3+1]+(z-Q[j*3+2])*M[j*3+2]}
  return{d,mid:Array.from(d,Math.abs).sort((a,b)=>a-b)[d.length>>1]}}
/* one standard 3D file with the picture inside. Meters, y up */
function glb({pos,nor,I,pic}){
  const img=un64(pic.split(',')[1]),P=Float32Array.from(pos,v=>v/1000),parts=[P,nor,mesh.uv,I,img].map(a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),off=[];let at=0;for(const p of parts){off.push(at);at+=p.length+3&~3}
  const lo=[9,9,9],hi=[-9,-9,-9];for(let i=0;i<P.length;i++){lo[i%3]=Math.min(lo[i%3],P[i]);hi[i%3]=Math.max(hi[i%3],P[i])}const n=P.length/3,
  j={asset:{version:'2.0'},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:1},doubleSided:true,extensions:{KHR_materials_unlit:{}}}],textures:[{source:0}],images:[{bufferView:4,mimeType:'image/jpeg'}],
    accessors:[{bufferView:0,componentType:5126,count:n,type:'VEC3',min:lo,max:hi},{bufferView:1,componentType:5126,count:n,type:'VEC3'},{bufferView:2,componentType:5126,count:n,type:'VEC2'},{bufferView:3,componentType:5125,count:I.length,type:'SCALAR'}],bufferViews:parts.map((p,i)=>({buffer:0,byteOffset:off[i],byteLength:p.length,...(i<3?{target:34962}:i===3?{target:34963}:{})})),buffers:[{byteLength:at}]};
  let t=new TextEncoder().encode(JSON.stringify(j));const tl=t.length+3&~3,o=new Uint8Array(28+tl+at),d=new DataView(o.buffer);o.fill(32,20,20+tl);[0x46546C67,2,o.length,tl,0x4E4F534A].forEach((v,i)=>d.setUint32(i*4,v,true));o.set(t,20);d.setUint32(20+tl,at,true);d.setUint32(24+tl,0x004E4942,true);parts.forEach((p,i)=>o.set(p,28+tl+off[i]));return o}
function shut(){if(!live&&work){work.terminate();work=null}if(V){V.ro.disconnect();V.ren.dispose();V.ren.forceContextLoss();V.g.dispose();V=null}el('svStage').innerHTML='';el('scanView').close()}
window.savedFile=ok=>{if(V&&!ok)el('svKey').textContent='The file was not saved';else if(V)el('svKey').textContent='Saved'};
return{init,open,view,drop}})();
