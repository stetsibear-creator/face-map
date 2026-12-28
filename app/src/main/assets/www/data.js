/* Loads, checks and keeps the face data. The data only ever lives in this app's private storage on the phone. */
const Data=(()=>{
  const el=i=>document.getElementById(i),TAG='FACEMAP1';
  const T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  const crc=b=>{let c=~0>>>0;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return(~c)>>>0},hex=n=>n.toString(16).padStart(8,'0');
  const bytes=t=>{const s=atob(t),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b};
  const text=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)};
  const inflate=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const N=window.Phone;

  // number lists are stored column by column; this puts them back exactly as they were
  function numbers(o,B){
    const[p,n,st,d,w,s]=o.$,m=n/st,a=new Array(n);
    for(let c=0;c<st;c++){let run=0;for(let i=0;i<m;i++){const q=c*m+i;let u=0;for(let k=w-1;k>=0;k--)u=u*256+B[p+k*n+q];let v=u%2?-(u+1)/2:u/2;if(d)v=run+=v;a[i*st+c]=s===1?v:v/s}}
    if(o.W){const R=[],H=new Set(o.H);for(let i=0;i<n;i+=o.W){const r=a.slice(i,i+o.W);for(const j of H)r[j]='#'+r[j].toString(16).padStart(6,'0');R.push(r)}return R}
    if(o.N){const z=numbers(o.N,B);for(let i=0;i<n;i++)if(z[i])a[i]=null}
    return a}
  async function unpack(b){
    b=await inflate(b);const n=new DataView(b.buffer).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))),B=b.subarray(4+n);
    const g=o=>Array.isArray(o)?o.map(g):o&&typeof o==='object'?(o.$?numbers(o,B):Object.fromEntries(Object.entries(o).map(([k,v])=>[k,g(v)]))):o;return g(h)}

  const saved=()=>{try{return JSON.parse(N.get('manifest')||'null')}catch(_){return null}};
  const slot=f=>'d_'+hex(f.crc)+'_'+f.len;
  const NEED=['face.json','layers.json','spots.json','consts.json','skin.jpg','skin_avg.jpg','lips.png','eyeL.jpg','eyeR.jpg'];
  const missing=m=>NEED.filter(n=>!m||!m.files.some(f=>f.n===n));

  async function read(){
    const m=saved();if(missing(m).length)return null;const D={v:m.v,json:{},url:{}};
    for(const f of m.files){const t=N.get(slot(f));if(!t){if(NEED.includes(f.n))return null;continue}const b=bytes(t);if(f.n.endsWith('.json'))D.json[f.n.slice(0,-5)]=await unpack(b);else D.url[f.n]=URL.createObjectURL(new Blob([b],{type:'image/webp'}))}
    // photo names become the pictures kept in the app; photos that were not loaded are left out
    for(const p of D.json.photos||[])for(const q of[p,...(p.more||[])])for(const k in q.files){const u=D.url[q.files[k]];if(u)q.files[k]=u;else delete q.files[k]}
    return D}

  // ---- parts that come in by paste
  let got={},busy=false;
  const say=(t,c)=>{el('dMsg').textContent=t;el('dMsg').className=c||''};
  function show(){
    const m=saved(),ok=!missing(m).length;el('dState').textContent=ok?'Loaded, version '+m.v:'Nothing loaded';el('dState').className=ok?'good':'bad';el('dTitle').textContent=ok?'Face data':'Load your face data';el('dDel').hidden=!m;
    el('dParts').innerHTML='';if(got.n>1)for(let i=1;i<=got.n;i++){const s=document.createElement('span');s.textContent=i;s.className=got.t[i]?'on':'';el('dParts').append(s)}}
  async function take(t,quiet){
    if(busy)return;t=(t||'').trim();const m=/^FACEMAP1\|([0-9a-f]{8})\|(\d+)\/(\d+)\|([0-9a-f]{8})\|/.exec(t.slice(0,60));
    if(!m){if(!quiet)say(t?'That is not face data. Copy a part from your Face map page first.':'Nothing is copied yet. Copy a part from your Face map page first.','bad');return}
    const id=m[1],i=+m[2],n=+m[3],p=t.slice(m[0].length);
    if(quiet&&got.id===id&&got.t[i])return;
    if(quiet)reveal();
    if(hex(crc(new TextEncoder().encode(p)))!==m[4]){say('Part '+i+' got cut off while copying. Copy it again, or use "Save as one file" on the page.','bad');return}
    if(got.id!==id)got={id,n,t:{}};got.t[i]=p;N.put('part'+i,p);N.put('parts',JSON.stringify({id,n,have:Object.keys(got.t)}));show();
    const left=[];for(let k=1;k<=n;k++)if(!got.t[k])left.push(k);
    if(left.length){say('Part '+i+' is in. Next: part '+left[0]+'.','good');return}
    busy=true;say('Putting it together');
    try{await store(got);N.clearClip();try{localStorage.removeItem('facemap-went')}catch(_){}say('Loaded','good');location.reload()}catch(e){busy=false;got={};show();say(String(e.message||e),'bad')}}
  async function store(g){
    let s='';for(let k=1;k<=g.n;k++)s+=g.t[k];const b=bytes(s);if(hex(crc(b))!==g.id)throw Error('The data did not arrive whole. Copy all parts again.');
    const n=new DataView(b.buffer).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n)));let at=4+n;const old=saved(),all=new Map((old?old.files:[]).map(f=>[f.n,f]));
    for(const f of h.files){const x=b.subarray(at,at+f.len);at+=f.len;if(crc(x)!==f.crc)throw Error('The data did not arrive whole. Copy all parts again.');if(!N.put(slot(f),text(x)))throw Error('The phone is out of space.');all.set(f.n,{n:f.n,len:f.len,crc:f.crc})}
    // an update only holds what changed, so everything else has to be here already
    const lost=h.all.filter(a=>{const f=all.get(a.n);return !f||f.crc!==a.crc}),must=lost.filter(a=>!a.n.startsWith('photos/'));
    if(must.length)throw Error('This update needs data the app does not have. On the page, choose "Nothing yet" and copy again.');
    const keep=new Set(h.all.map(a=>a.n)),files=[...all.values()].filter(f=>keep.has(f.n));
    if(!N.put('manifest',JSON.stringify({v:h.v,files})))throw Error('The phone is out of space.');N.keepOnly(JSON.stringify(['manifest',...files.map(slot)]))}

  // parts already pasted survive if Android closes the app while you are on the page
  function resume(){try{const q=JSON.parse(N.get('parts')||'null');if(!q)return;const t={};for(const i of q.have){const p=N.get('part'+i);if(p)t[i]=p}got={id:q.id,n:q.n,t};const k=Array.from({length:q.n},(_,i)=>i+1).find(i=>!t[i]);if(k)say('Next: part '+k+'.','good')}catch(_){}}
  // after leaving through "Open Face map page", a copied part is taken wherever you were in the app
  const went=()=>{try{return Date.now()-(+localStorage.getItem('facemap-went')||0)<18e5}catch(_){return false}};
  function reveal(){if(document.querySelector('main').classList.contains('nodata'))return;el('settings').hidden=false;el('gear').setAttribute('aria-expanded',true);el('data').open=true;el('dataCard').scrollIntoView({block:'nearest'})}
  // ---- is there anything newer? The phone side reads two public version numbers; nothing is sent
  let latest={d:'',a:''},asked=0;
  const num=v=>{const q=String(v).split('.').map(Number);return q[0]*1000+(q[1]||0)};
  function flag(){
    const m=saved(),mine=BUILD==='dev'?'':(BUILD/10|0)+'.'+BUILD%10,d=!!latest.d&&(!m||num(latest.d)>num(m.v)),a=!!latest.a&&!!mine&&num(latest.a)>num(mine);
    el('upBtn').hidden=!(d||a);el('dApp').hidden=!a;
    el('dNew').textContent=[a?'New app: v '+latest.a+'. Download it, open the file and tap Update.':'',d?'New face data: version '+latest.d+'.':''].filter(Boolean).join(' ')}
  window.gotLatest=(d,a)=>{latest={d,a};flag()};
  window.checkNow=()=>{if(Date.now()-asked<60000||!N.check)return;asked=Date.now();N.check()};
  function wire(){
    const up=document.createElement('button');up.id='upBtn';up.textContent='Update';up.hidden=true;el('ver').after(up);
    up.onclick=()=>{if(!document.querySelector('main').classList.contains('nodata'))reveal();el('dHow').open=true;el('dataCard').scrollIntoView({block:'start'})};
    document.addEventListener('click',e=>{if(e.target.closest('.pageLink'))try{localStorage.setItem('facemap-went',Date.now())}catch(_){}});
    el('ver').textContent=BUILD==='dev'?'dev':'v '+(BUILD/10|0)+'.'+BUILD%10;
    el('dPaste').onclick=()=>take(N.clip());el('dOpen').onclick=()=>N.open();
    let sure=0;el('dDel').onclick=()=>{if(!sure){sure=setTimeout(()=>{sure=0;el('dDel').textContent='Delete face data'},4000);el('dDel').textContent='Tap again to delete';return}N.keepOnly('[]');try{localStorage.clear()}catch(_){}location.reload()}}
  const waiting=()=>document.querySelector('main').classList.contains('nodata')||!el('settings').hidden&&el('data').open;
  window.cameBack=()=>{if(waiting()||went())take(N.clip(),true)};
  window.fileOpened=ok=>{if(ok)take(N.get('incoming'));else say('That file could not be read.','bad');N.del('incoming')};
  return{read,show,say,wire,resume}})();

async function boot(){
  const main=document.querySelector('main'),el=i=>document.getElementById(i);Data.wire();Data.resume();let D=null;
  try{D=await Data.read()}catch(e){Data.say('The saved data could not be read. Load it again.','bad')}
  if(D){
    el('dataIn').append(el('dataCard'));const load=THREE.TextureLoader.prototype.load;THREE.TextureLoader.prototype.load=function(u,...a){return load.call(this,D.url[u]||u,...a)};
    try{start(D)}catch(e){D=null;el('dataHome').append(el('dataCard'));Data.say('This app version needs newer data. On the page, choose "Nothing yet" and copy again.','bad')}}
  if(el('updIn'))el('updIn').append(el('dataCard').querySelector('.pageLink').cloneNode(true),...[...el('steps').children].map(n=>n.cloneNode(true)));
  window.logStart&&logStart(D);
  checkNow();
  Data.show();main.classList.toggle('nodata',!D);if(!D)el('dHow').open=true;
  new MutationObserver(()=>window.Phone.full(el('top').classList.contains('full'))).observe(el('top'),{attributes:true,attributeFilter:['class']})}
window.goBack=()=>{const b=document.getElementById('big'),t=document.getElementById('top');if(b.open){b.close();return true}if(t.classList.contains('full')){document.getElementById('fs').click();return true}return false};
