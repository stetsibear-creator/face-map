/* The mesh a scan is built on: 468 face points and how they join, split finer three times. Used by the page and by the scan worker. */
const ScanMesh=(()=>{
  const LE=[[33,7,163,144,145,153,154,155,133],[33,246,161,160,159,158,157,173,133]],RE=[[263,249,390,373,374,380,381,382,362],[263,466,388,387,386,385,384,398,362]],
    LIP=[[78,95,88,178,87,14,317,402,318,324,308],[78,191,80,81,82,13,312,311,310,415,308]];
  const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
  function strip([a,b]){const t=[];for(let i=0;i<a.length-1;i++){if(a[i]!==b[i])t.push([a[i],a[i+1],b[i]]);if(a[i+1]!==b[i+1])t.push([a[i+1],b[i+1],b[i]])}return t}
  /* edges: the published list, three in a row make a triangle. Returns triangles all facing the same way. */
  function base(edges){
    const T=[];for(let i=0;i<edges.length;i+=3)T.push([edges[i][0],edges[i+1][0],edges[i+2][0]]);T.push(...strip(LE),...strip(RE),...strip(LIP));
    const E=new Map(),k=(a,b)=>a<b?a*1000+b:b*1000+a;T.forEach((t,i)=>{for(let j=0;j<3;j++){const q=k(t[j],t[(j+1)%3]);E.has(q)?E.get(q).push(i):E.set(q,[i])}});
    const done=new Uint8Array(T.length),Q=[0];done[0]=1;
    while(Q.length){const i=Q.pop(),t=T[i];for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3];for(const n of E.get(k(a,b)))if(!done[n]){const u=T[n],x=u.indexOf(a);if(u[(x+1)%3]===b)u.reverse();done[n]=1;Q.push(n)}}}
    return T}
  /* one level finer. mid[i]=[a,b] are the two points a new point sits between */
  function split(T,n){const M=new Map(),mid=[],O=[];const g=(a,b)=>{const q=a<b?a*200000+b:b*200000+a;let v=M.get(q);if(v===undefined){v=n+mid.length;mid.push([a,b]);M.set(q,v)}return v};
    for(const[a,b,c]of T){const x=g(a,b),y=g(b,c),z=g(c,a);O.push([a,x,z],[x,b,y],[z,y,c],[y,z,x])}return{T:O,mid,n:n+mid.length}}
  function levels(edges){const L=[{T:base(edges),n:468}];for(let i=0;i<3;i++)L.push(split(L[i].T,L[i].n));
    for(const l of L){const s=Array.from({length:l.n},()=>new Set());for(const[a,b,c]of l.T){s[a].add(b).add(c);s[b].add(a).add(c);s[c].add(a).add(b)}
      l.at=new Int32Array(l.n+1);let k=0;s.forEach((x,i)=>{l.at[i]=k;k+=x.size});l.at[l.n]=k;l.nb=Int32Array.from(s.flatMap(x=>[...x]));l.F=Int32Array.from(l.T.flat())}
    return L}
  function normals(P,F){const N=new Float64Array(P.length);for(let i=0;i<F.length;i+=3){const a=F[i]*3,b=F[i+1]*3,c=F[i+2]*3,x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2],u=P[c]-P[a],v=P[c+1]-P[a+1],w=P[c+2]-P[a+2],n=[y*w-z*v,z*u-x*w,x*v-y*u];for(const j of[a,b,c])for(let k=0;k<3;k++)N[j+k]+=n[k]}
    for(let i=0;i<N.length;i+=3){const l=Math.hypot(N[i],N[i+1],N[i+2])||1;N[i]/=l;N[i+1]/=l;N[i+2]/=l}return N}
  /* finer points bulge with the surface instead of lying on flat triangles */
  function refine(P,lo,hi){const N=normals(P,lo.F),O=new Float64Array(hi.n*3);O.set(P);hi.mid.forEach(([a,b],i)=>{a*=3;b*=3;let da=0,db=0;const m=[0,1,2].map(k=>(P[a+k]+P[b+k])/2);for(let k=0;k<3;k++){da+=(m[k]-P[a+k])*N[a+k];db+=(m[k]-P[b+k])*N[b+k]}for(let k=0;k<3;k++)O[(lo.n+i)*3+k]=m[k]-.7*(da*N[a+k]+db*N[b+k])/2});return O}
  // ---- picture sheet: every one of the first triangles has its own place, two to a square
  const COLS=30,EDGE=.06;
  /* corner positions (0 to 1) of base triangle t on the sheet */
  function cell(t){const q=t>>1,x=q%COLS,y=q/COLS|0,s=1/COLS,a=EDGE*s,b=s-4*a;return t&1?[[(x+1)*s-a,(y+1)*s-a],[(x+1)*s-a-b,(y+1)*s-a],[(x+1)*s-a,(y+1)*s-a-b]]:[[x*s+a,y*s+a],[x*s+a+b,y*s+a],[x*s+a,y*s+a+b]]}
  /* what the 3D view and the saved 3D file draw: points doubled where two places on the sheet meet */
  function sheet(L){const K=8,at=[],uv=[],idx=[],n=L[0].T.length;
    const B=L[0].T.map(t=>{const m=new Map();m.set(t[0],[1,0,0]);m.set(t[1],[0,1,0]);m.set(t[2],[0,0,1]);return m});
    for(let s=1;s<=3;s++){const f=4**(s-1);L[s-1].T.forEach((t,i)=>{const m=B[i/f|0],kids=L[s].T.slice(i*4,i*4+4),[a,b,c]=t,[x,y,z]=kids[3].slice(2).concat(kids[3].slice(0,2)),h=(p,q)=>m.get(p).map((v,k)=>(v+m.get(q)[k])/2);m.set(x,h(a,b));m.set(y,h(b,c));m.set(z,h(c,a))})}
    const f=4**3;for(let t=0;t<n;t++){const c=cell(t),id=new Map(),m=B[t];for(let i=t*f;i<(t+1)*f;i++)for(const v of L[3].T[i]){if(!id.has(v)){const w=m.get(v);id.set(v,at.length);at.push(v);uv.push(w[0]*c[0][0]+w[1]*c[1][0]+w[2]*c[2][0],w[0]*c[0][1]+w[1]*c[1][1]+w[2]*c[2][1])}idx.push(id.get(v))}}
    return{at:Int32Array.from(at),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)}}
  return{levels,normals,refine,sheet,cell,OVAL,EYES:[...LE.flat(),...RE.flat()],LIP:LIP.flat()}})();
if(typeof module!=='undefined')module.exports=ScanMesh;
