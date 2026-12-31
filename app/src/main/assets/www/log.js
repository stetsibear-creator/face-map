/* My log: photos added in the app, each with what was done to the face before them. Stays in the app's private storage.
   The list of choices comes with the private data, never from this code. */
(()=>{
const N=window.Phone,el=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const GAPS=['5 min','10 min','15 min','30 min','45 min','1 hour','2 hours','3 hours','4 hours','6 hours','8 hours','Overnight','1 day','2 days'];
const LENS=['1 min','3 min','5 min','10 min','15 min','30 min','45 min','1 hour','2 hours'];
const read=(n,d)=>{try{return JSON.parse(N.get(n))??d}catch(_){return d}},write=(n,v)=>N.put(n,JSON.stringify(v));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>{const d=new Date;return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const nice=s=>new Date(s+'T12:00').toLocaleDateString('en-US',{month:'long',day:'2-digit',year:'numeric'});
let groups=[],form=null,gone=null,pics={};

const css=`#addBtn{width:100%;margin-top:10px;background:#4c7352;color:#fff}
.go{background:#4c7352;color:#fff}.red{color:light-dark(#b02a2a,#f08a86)}
#logForm{width:min(96vw,640px);max-height:92vh;padding:0}#logForm[open]{display:flex;flex-direction:column}
#lfBody{overflow:auto;padding:12px;display:grid;gap:10px;align-content:start;mask-image:linear-gradient(transparent,#000 12px,#000 calc(100% - 12px),transparent)}
#lfMore{display:grid;gap:10px}#logForm.first #lfMore,#logForm.first #save,#logForm.first .strip{display:none}#logForm.first #lfFoot{grid-template-columns:1fr}
#lfFoot{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 12px;border-top:1px solid var(--line)}
#logForm h2{margin:12px 12px 0;text-align:center}#logForm h3{margin:8px 0 6px;font-size:14px;font-weight:600;color:var(--dim);text-align:center}
#logForm input[type=date],#logForm input[type=text],#logForm textarea{font:inherit;color:inherit;width:100%;min-height:44px;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:10px}
#logForm .chips{justify-content:center}#logForm .chips button{width:auto}
.strip{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.strip figure{margin:0;position:relative}.strip img{width:88px;height:88px;object-fit:cover;border:1px solid var(--line);border-radius:10px;display:block;cursor:pointer}
#logForm .strip figure button{position:absolute;top:-6px;right:-6px;min-height:0;width:28px;height:28px;padding:0;border-radius:14px}
#logForm details{margin:0;background:var(--card)}
.status{text-align:center;margin:0}.row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#logForm select{font:inherit;color:inherit;min-height:44px;padding:6px 8px;background:var(--bg);border:1px solid var(--line);border-radius:10px}
#steps{display:grid;gap:6px}.step{display:grid;gap:6px}.step.moving{opacity:.4}.step.above{border-top:3px solid #4c7352}.step.below{border-bottom:3px solid #4c7352}
.card{display:flex;align-items:center;gap:8px;padding:6px 8px;background:var(--card);border:1px solid var(--line);border-radius:10px}.card b{flex:1;font-weight:600}.card.end{justify-content:center;font-weight:600;min-height:44px}
#logForm .card button{width:36px;min-height:36px;padding:0}.grip{touch-action:none;cursor:grab;padding:8px 6px;color:var(--dim);font-size:20px}
.gap{display:flex;justify-content:center;align-items:center;gap:8px;color:var(--dim);font-size:13px}.dim{color:var(--dim)}
#logList .in{display:grid;gap:8px}#logList p{margin:0}#logMsg{margin:0;text-align:center}#logMsg:empty,#lfMsg:empty{display:none}
#undoBar{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;margin-bottom:8px}#undoBar[hidden]{display:none}`;

function build(){
  const s=document.createElement('style');s.textContent=css;document.head.append(s);
  const add=document.createElement('button');add.id='addBtn';add.textContent='Add photos or scan';el('ctl').after(add);add.onclick=()=>open();
  const box=document.createElement('details');box.id='logBox';box.innerHTML='<summary>My log</summary><div class="in"><div id="undoBar" hidden><span>Entry deleted</span><button id="undo">Undo</button></div><div id="logList"></div></div>';
  el('photoBox').before(box);
  const d=document.createElement('dialog');d.id='logForm';document.body.append(d);
  d.addEventListener('cancel',e=>{e.preventDefault();close()});
  el('undo').onclick=()=>{if(!gone)return;const L=read('u_log',[]);L.push(gone);write('u_log',L);gone=null;el('undoBar').hidden=true;list()};
  el('logList').onclick=listClick;
  const b=document.createElement('details');b.id='backup';
  b.innerHTML='<summary>Backup</summary><div class="in" style="display:grid;gap:8px"><button id="bSave" class="go">Save backup</button><button id="bOpen">Restore from a file</button><button id="bUndo" hidden>Undo restore</button><p id="logMsg" aria-live="polite"></p></div>';
  el('settings').append(b);
  el('bSave').onclick=()=>{const k={};for(let i=0;i<localStorage.length;i++){const x=localStorage.key(i);k[x]=localStorage.getItem(x)}write('settings',k);N.backup('FaceMap-backup-'+today()+'.zip')};
  let sure=0;el('bOpen').onclick=()=>{const t=el('bOpen');if(!sure){sure=setTimeout(()=>{sure=0;t.textContent='Restore from a file';t.classList.remove('red')},5000);t.textContent='Replaces what is here. Tap again';t.classList.add('red');return}clearTimeout(sure);sure=0;t.textContent='Restore from a file';t.classList.remove('red');N.restore()};
  el('bUndo').hidden=!N.canUndo();el('bUndo').onclick=()=>{if(N.undoRestore())settings()};
  const back=window.goBack;window.goBack=()=>{if(el('logForm').open){close();return true}return back?back():false};
}
function settings(){const k=read('settings',null);if(k){localStorage.clear();for(const x in k)localStorage.setItem(x,k[x])}location.reload()}
window.backedUp=ok=>{el('logMsg').textContent=ok?'Backup saved':'The backup was not saved'};
window.restored=ok=>{if(ok)settings();else el('logMsg').textContent='That file is not a Face map backup'};

// ---- the form
const blank=()=>({id:uid(),date:today(),steps:[],end:'',note:'',photos:[],scans:[],loadout:'',fresh:true});
function open(entry){
  form=entry?{scans:[],...upgrade(structuredClone(entry)),loadout:'',fresh:false}:blank();pics={added:[],dropped:[],scans:[]};
  draw();el('logForm').showModal();el('lfBody').scrollTop=0}
function close(){for(const p of pics.added)drop(p);pics.scans.forEach(Scan.drop);form=null;el('logForm').close()}
const drop=p=>{N.del('u_ph_'+p);N.del('u_th_'+p)};
const allGroups=()=>{const own=read('u_items',[]);return own.length?[...groups,['Added by you',own]]:groups};
/* entries saved before the step list: last night, then today */
function upgrade(e){if(!e.steps){const step=n=>({n,len:'',gap:''});e.steps=[...(e.night||[]).map(step),...(e.day||[]).map((n,i)=>({n,len:'',gap:!i&&(e.night||[]).length?'Overnight':''}))];e.end='';delete e.night;delete e.day}return e}
const timed=n=>allGroups().some(([g,items])=>g.startsWith('Water')&&items.includes(n));
const pick=(attr,val,opts,none,label)=>`<select ${attr} aria-label="${label}"><option value="">${none}</option>${opts.map(v=>`<option${v===val?' selected':''}>${v}</option>`).join('')}</select>`;
const gapRow=(attr,val)=>`<div class="gap"><span>Gap</span>${pick(attr,val,GAPS,'Same time','Time gap')}</div>`;
const steps=()=>`<h3>What you did, in order</h3><div id="steps">${form.steps.map((x,i)=>`<div class="step" data-i="${i}">${i?gapRow(`data-gap="${i}"`,x.gap):''}<div class="card"><span class="grip" data-grip="${i}" aria-label="Drag to move">&#8801;</span><b>${esc(x.n)}</b>${timed(x.n)?pick(`data-len="${i}"`,x.len,LENS,'How long','How long it lasted'):''}<button data-rm="${i}" aria-label="Remove step">&times;</button></div></div>`).join('')}</div>
  ${form.steps.length?gapRow('data-end',form.end):''}<div class="card end">Photos</div>
  <details data-k="add"${form.open==='add'?' open':''}><summary>Add a step</summary><div class="in">${allGroups().map(([g,items])=>`<h3>${esc(g)}</h3><div class="chips">${items.map(i=>`<button data-add="${esc(i)}">${esc(i)}</button>`).join('')}</div>`).join('')}</div></details>`;
const shape=o=>JSON.stringify([(o.steps||[]).map((x,i)=>[x.n,x.len||'',i?x.gap||'':'']),o.end||'']);
function drag(ev){
  const g=ev.target.closest('[data-grip]');if(!g)return;ev.preventDefault();
  const from=+g.dataset.grip,rows=[...el('steps').children];let to=from;rows[from].classList.add('moving');g.setPointerCapture(ev.pointerId);
  g.onpointermove=e=>{to=rows.filter((r,i)=>i!==from&&e.clientY>r.getBoundingClientRect().top+r.offsetHeight/2).length;
    rows.forEach((r,i)=>r.classList.remove('above','below'));if(to!==from)rows[to].classList.add(to<from?'above':'below')};
  g.onpointerup=g.onpointercancel=()=>{const[x]=form.steps.splice(from,1);form.steps.splice(to,0,x);draw()}}
const saved=()=>read('u_loadouts',[]).find(l=>l.name===form.loadout);
function draw(){
  const d=el('logForm'),top=el('lfBody')?.scrollTop||0,L=read('u_loadouts',[]),cur=saved();
  const ok=cur&&shape(upgrade(structuredClone(cur)))===shape(form);
  const first=form.fresh&&!form.photos.length&&!form.scans.length;d.classList.toggle('first',first);
  d.innerHTML=`<h2>${!form.fresh?'Change entry':first?'Add photos or scan':'What did you do?'}</h2><div id="lfBody">
  <div class="row2"><button id="pick" class="go">Choose photos</button><button id="scanGo" class="go">Scan face</button></div><input type="file" id="file" accept="image/*" multiple hidden>
  <div class="strip">${form.scans.map(p=>`<figure><img src="${N.get('u_th_'+p)||''}" data-s="${p}" alt="3D scan"><span class="d3">3D</span><button data-xs="${p}" aria-label="Remove scan">&times;</button></figure>`).join('')}${form.photos.map(p=>`<figure><img src="${N.get('u_th_'+p)||''}" alt="Photo"><button data-x="${p}" aria-label="Remove photo">&times;</button></figure>`).join('')}</div>
  <div id="lfMore">
  <input type="date" id="date" value="${form.date}" aria-label="Date taken">
  ${L.length?`<h3>Loadouts</h3><div class="chips">${L.map(l=>`<button data-load="${esc(l.name)}" aria-pressed="${l.name===form.loadout}">${esc(l.name)}</button>`).join('')}</div>`:''}
  ${groups.length?'':'<p class="status red">The list comes with the new face data. Tap "Update".</p>'}
  ${steps()}
  <div class="row2"><input type="text" id="lname" maxlength="30" placeholder="Loadout name" value="${esc(form.loadout)}"><button id="lsave" class="go">Save loadout</button></div>
  <p class="status">Status: <span class="${ok?'good':'red'}" style="${ok?'color:#4c9a5c':''}">${ok?'Saved':'Unsaved'}</span></p>
  ${cur?'<button id="ldel" class="red">Delete this loadout</button>':''}
  <div class="row2"><input type="text" id="own" maxlength="40" placeholder="Something else"><button id="oadd">Add to list</button></div>
  <textarea id="note" rows="2" placeholder="Note" aria-label="Note">${esc(form.note)}</textarea></div><p id="lfMsg" class="status red" aria-live="polite"></p></div>
  <div id="lfFoot"><button id="cancel">Cancel</button><button id="save" class="go">Save</button></div>`;
  el('lfBody').scrollTop=top;
  el('pick').onclick=()=>el('file').click();el('file').onchange=e=>take([...e.target.files]);
  el('scanGo').onclick=()=>{const mine=form;Scan.open(id=>{if(form!==mine){Scan.drop(id);return}form.scans.push(id);pics.scans.push(id);draw();Scan.view(id,nice(form.date))})};
  el('date').onchange=e=>form.date=e.target.value||today();el('note').oninput=e=>form.note=e.target.value;
  el('cancel').onclick=close;el('save').onclick=save;
  for(const k of d.querySelectorAll('details'))k.ontoggle=()=>{if(k.open)form.open=k.dataset.k;else if(form.open===k.dataset.k)form.open=''};
  el('lsave').onclick=()=>{const name=el('lname').value.trim();if(!name){el('lfMsg').textContent='Name the loadout first';el('lfMsg').scrollIntoView();return}
    const A=read('u_loadouts',[]),i=A.findIndex(l=>l.name===name);
    if(i>=0&&name!==form.loadout&&el('lsave').textContent!=='Tap to replace'){el('lsave').textContent='Tap to replace';return}
    const l={name,steps:structuredClone(form.steps),end:form.end};if(i>=0)A[i]=l;else A.push(l);write('u_loadouts',A);form.loadout=name;draw()};
  if(el('ldel'))el('ldel').onclick=()=>{if(el('ldel').textContent!=='Tap again to delete'){el('ldel').textContent='Tap again to delete';return}write('u_loadouts',read('u_loadouts',[]).filter(l=>l.name!==form.loadout));form.loadout='';draw()};
  el('oadd').onclick=()=>{const v=el('own').value.trim();if(!v)return;const own=read('u_items',[]);if(!allGroups().some(g=>g[1].includes(v))){own.push(v);write('u_items',own)}form.steps.push({n:v,len:'',gap:''});draw()};
  if(el('steps'))el('steps').onpointerdown=drag;
  d.querySelector('#lfBody').onchange=e=>{const q=e.target.dataset;if(q.gap)form.steps[q.gap].gap=e.target.value;else if(q.len)form.steps[q.len].len=e.target.value;else if('end'in q)form.end=e.target.value;else return;draw()};
  d.querySelector('#lfBody').onclick=e=>{if(e.target.dataset.s){Scan.view(e.target.dataset.s,nice(form.date));return}const b=e.target.closest('button');if(!b)return;const q=b.dataset;
    if(q.add!==undefined){form.steps.push({n:q.add,len:'',gap:''});form.open='add';draw()}
    else if(q.rm!==undefined){form.steps.splice(+q.rm,1);draw()}
    else if(q.load!==undefined){const l=upgrade(structuredClone(read('u_loadouts',[]).find(x=>x.name===q.load)));form.loadout=l.name;form.steps=l.steps;form.end=l.end||'';draw()}
    else if(q.xs){form.scans=form.scans.filter(p=>p!==q.xs);draw()}
    else if(q.x){form.photos=form.photos.filter(p=>p!==q.x);const i=pics.added.indexOf(q.x);if(i<0)pics.dropped.push(q.x);else{pics.added.splice(i,1);drop(q.x)}draw()}};
}
/* redrawn before saving: this also leaves out where the photo was taken */
function shrink(img,side,q){const k=Math.min(1,side/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)}
async function take(files){
  const mine=form;let failed='';
  for(const f of files){
    try{const img=await createImageBitmap(f,{imageOrientation:'from-image'});if(form!==mine)return;const p=uid();
      if(!N.put('u_ph_'+p,shrink(img,2400,.93))||!N.put('u_th_'+p,shrink(img,264,.85))){drop(p);failed='The phone is out of space';break}
      form.photos.push(p);pics.added.push(p)}catch(_){failed='A photo could not be read'}}
  if(form!==mine)return;draw();el('lfMsg').textContent=failed}
function save(){
  if(!form.photos.length&&!form.scans.length){el('lfMsg').textContent='Choose photos or scan first';el('lfMsg').scrollIntoView();return}
  const{fresh,loadout,open:_,...entry}=form,L=read('u_log',[]).filter(e=>e.id!==entry.id);L.push(entry);
  if(!write('u_log',L)){el('lfMsg').textContent='The phone is out of space';return}
  pics.dropped.forEach(drop);form=null;el('logForm').close();el('logBox').open=true;list()}

// ---- the saved entries
const story=e=>{const x=upgrade(structuredClone(e));if(!x.steps.length)return'';
  return'<p>'+x.steps.map((s,i)=>(i?(s.gap?`<span class="dim">${esc(s.gap)} later</span><br>`:''):'')+esc(s.n)+(s.len?' ('+esc(s.len)+')':'')).join('<br>')+'<br>'+(x.end?`<span class="dim">${esc(x.end)} later</span><br>`:'')+'<b>Photos</b></p>'};
function list(){
  const L=read('u_log',[]).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  el('logList').innerHTML=L.length?L.map(e=>`<details data-id="${e.id}"><summary>${nice(e.date)}${e.when?' - '+esc(e.when):''}</summary><div class="in">
  <div class="strip">${(e.scans||[]).map(p=>`<figure><img loading="lazy" src="${N.get('u_th_'+p)||''}" data-s="${p}" alt="3D scan"><span class="d3">3D</span></figure>`).join('')}${e.photos.map(p=>`<figure><img loading="lazy" src="${N.get('u_th_'+p)||''}" data-p="${p}" alt="Photo"></figure>`).join('')}</div>
  ${story(e)}${e.note?`<p>${esc(e.note)}</p>`:''}
  <div class="row2"><button data-a="edit">Change</button><button data-a="del" class="red">Delete</button></div></div></details>`).join(''):'<p>Nothing added yet</p>'}
function listClick(ev){
  const p=ev.target.dataset.p;if(p){el('bigImg').src=N.get('u_ph_'+p);el('bigImg').alt=el('bigT').textContent='';el('big').showModal();return}
  const sc=ev.target.dataset.s;if(sc){const e=read('u_log',[]).find(x=>(x.scans||[]).includes(sc));Scan.view(sc,e?nice(e.date):'');return}
  const b=ev.target.closest('button[data-a]');if(!b)return;const id=b.closest('details').dataset.id,L=read('u_log',[]),e=L.find(x=>x.id===id);
  if(b.dataset.a==='edit')open(e);
  else{gone=e;write('u_log',L.filter(x=>x.id!==id));el('undoBar').hidden=false;list()}}
/* photos of entries deleted earlier, or of a form that was never saved, are cleared when the app next opens */
function sweep(){const used=new Set(read('u_log',[]).flatMap(e=>[...e.photos,...(e.scans||[])]));for(const n of JSON.parse(N.names())){const m=/^u_(?:ph|th|sc|sx|sf)_([a-z0-9]+)/.exec(n);if(m&&!used.has(m[1]))N.del(n)}}

window.logStart=D=>{if(!D||!N.backup)return;groups=(D.json.routine||{}).groups||[];build();Scan.init(D);sweep();list()};
})();
