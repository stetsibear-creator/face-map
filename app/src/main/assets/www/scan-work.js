/* Builds one 3D face from pictures taken at many angles. Runs beside the page so the screen never freezes. Nothing is sent anywhere.
   1. starts from the face model, or from the face points without one, and finds where each picture was taken  2. small patches of skin are found again in the neighbouring pictures, and shape,
   cameras and lens are solved together from them  3. every point is moved in or out until the pictures agree  4. the pictures are nudged onto the shape, their light is evened out, and they are laid over it */
if(typeof importScripts==='function')importScripts('scan-mesh.js');
const SW=(()=>{
const {hypot,min,max,abs,sqrt,round,floor}=Math,clamp=(v,a,b)=>v<a?a:v>b?b:v,ss=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const med=a=>{const b=Float64Array.from(a).sort();return b.length?b[b.length>>1]:0};
const mul=(A,B)=>{const C=new Float64Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)C[i*3+j]=A[i*3]*B[j]+A[i*3+1]*B[3+j]+A[i*3+2]*B[6+j];return C};
const expm=(x,y,z)=>{const t=hypot(x,y,z)||1e-12,s=Math.sin(t)/t,c=(1-Math.cos(t))/(t*t);return Float64Array.of(1-c*(y*y+z*z),c*x*y-s*z,c*x*z+s*y,c*x*y+s*z,1-c*(x*x+z*z),c*y*z-s*x,c*x*z-s*y,c*y*z+s*x,1-c*(x*x+y*y))};
/* best turn, size and shift taking A onto B, w = trust in each point */
function fitPose(A,B,w,n){
  let W=0;const a=[0,0,0],b=[0,0,0];for(let i=0;i<n;i++){W+=w[i];for(let k=0;k<3;k++){a[k]+=w[i]*A[i*3+k];b[k]+=w[i]*B[i*3+k]}}for(let k=0;k<3;k++){a[k]/=W;b[k]/=W}
  const S=new Float64Array(9);let va=0,vb=0;for(let i=0;i<n;i++)for(let j=0;j<3;j++){const p=A[i*3+j]-a[j];va+=w[i]*p*p;vb+=w[i]*(B[i*3+j]-b[j])**2;for(let k=0;k<3;k++)S[j*3+k]+=w[i]*p*(B[i*3+k]-b[k])}
  const[xx,xy,xz,yx,yy,yz,zx,zy,zz]=S,N=[xx+yy+zz,yz-zy,zx-xz,xy-yx,yz-zy,xx-yy-zz,xy+yx,zx+xz,zx-xz,xy+yx,-xx+yy-zz,yz+zy,xy-yx,zx+xz,yz+zy,-xx-yy+zz],sh=sqrt(va*vb)*1.01;
  let q=[1,.01,.01,.01];for(let it=0;it<400;it++){const r=[0,1,2,3].map(i=>N[i*4]*q[0]+N[i*4+1]*q[1]+N[i*4+2]*q[2]+N[i*4+3]*q[3]+sh*q[i]),l=hypot(...r);q=r.map(v=>v/l)}
  const[c,x,y,z]=q,R=Float64Array.of(c*c+x*x-y*y-z*z,2*(x*y-c*z),2*(x*z+c*y),2*(x*y+c*z),c*c-x*x+y*y-z*z,2*(y*z-c*x),2*(x*z-c*y),2*(y*z+c*x),c*c-x*x-y*y+z*z);
  let d=0;for(let j=0;j<3;j++)for(let k=0;k<3;k++)d+=R[k*3+j]*S[j*3+k];const s=d/va,t=[0,1,2].map(k=>b[k]-s*(R[k*3]*a[0]+R[k*3+1]*a[1]+R[k*3+2]*a[2]));return{R,s,t}}
const moved=(P,{R,s,t},turn)=>{const O=new Float64Array(P.length);for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++)O[i+k]=(turn?1:s)*(R[k*3]*P[i]+R[k*3+1]*P[i+1]+R[k*3+2]*P[i+2])+(turn?0:t[k]);return O};

/* cameras: {R,t,cx,cy}; f shared. obs: flat list of camera, point, x, y, 1/error in pixels */
function solve(cams,f,P,obs,o){
  const C=cams.length,D=6*C+1,n=P.length/3,m=obs.length/5,P0=P.slice(),f0=o.f0,at=new Int32Array(n+1);for(let i=0;i<m;i++)at[obs[i*5+1]+1]++;for(let i=0;i<n;i++)at[i+1]+=at[i];
  const ord=new Int32Array(m),fill=at.slice();for(let i=0;i<m;i++)ord[fill[obs[i*5+1]]++]=i;
  const cost=(cs,f_,Q)=>{let e=((Math.log(f_/f0))/o.sf)**2;for(let i=0;i<m;i++){const c=cs[obs[i*5]],j=obs[i*5+1]*3,x=Q[j],y=Q[j+1],z=Q[j+2],R=c.R,Z=R[6]*x+R[7]*y+R[8]*z+c.t[2],u=(f_*(R[0]*x+R[1]*y+R[2]*z+c.t[0])/Z+c.cx-obs[i*5+2])*obs[i*5+4],v=(f_*(R[3]*x+R[4]*y+R[5]*z+c.t[1])/Z+c.cy-obs[i*5+3])*obs[i*5+4],r=hypot(u,v);e+=r<o.hub?r*r:2*o.hub*r-o.hub*o.hub}
    if(!o.fixed)for(let i=0;i<Q.length;i++)e+=o.wp*(Q[i]-P0[i])**2;return e};
  let lam=1e-3,E=cost(cams,f,P);
  for(let it=0;it<o.it;it++){
    const S=new Float64Array(D*D),g=new Float64Array(D),Vi=new Float64Array(n*9),gp=new Float64Array(n*3),Ws=[],J=new Float64Array(20);
    for(let p=0;p<n;p++){const V=[0,0,0,0,0,0],b=[0,0,0],L=[];
      for(let q=at[p];q<at[p+1];q++){const i=ord[q],k=obs[i*5],c=cams[k],R=c.R,x=P[p*3],y=P[p*3+1],z=P[p*3+2],rx=R[0]*x+R[1]*y+R[2]*z,ry=R[3]*x+R[4]*y+R[5]*z,rz=R[6]*x+R[7]*y+R[8]*z,X=rx+c.t[0],Y=ry+c.t[1],Z=rz+c.t[2],w=obs[i*5+4],pu=f*X/Z,pv=f*Y/Z,eu=(pu+c.cx-obs[i*5+2])*w,ev=(pv+c.cy-obs[i*5+3])*w,r=hypot(eu,ev),h=r<o.hub?1:o.hub/r,a=f/Z*w,A=[a,0,-pu/Z*w],B=[0,a,-pv/Z*w];
        // rows: turn(3) shift(3) lens(1) point(3)
        J[0]=A[2]*ry;J[1]=A[0]*rz-A[2]*rx;J[2]=-A[0]*ry;J[3]=A[0];J[4]=0;J[5]=A[2];J[6]=pu*w;J[10]=-B[1]*rz+B[2]*ry;J[11]=-B[2]*rx;J[12]=B[1]*rx;J[13]=0;J[14]=B[1];J[15]=B[2];J[16]=pv*w;
        for(let j=0;j<3;j++){J[7+j]=A[0]*R[j]+A[2]*R[6+j];J[17+j]=B[1]*R[3+j]+B[2]*R[6+j]}
        const ix=j=>j<6?k*6+j:D-1,W=new Float64Array(21);
        for(let j=0;j<7;j++){g[ix(j)]-=h*(J[j]*eu+J[10+j]*ev);for(let l=0;l<7;l++)S[ix(j)*D+ix(l)]+=h*(J[j]*J[l]+J[10+j]*J[10+l]);for(let l=0;l<3;l++)W[j*3+l]=h*(J[j]*J[7+l]+J[10+j]*J[17+l])}
        V[0]+=h*(J[7]*J[7]+J[17]*J[17]);V[1]+=h*(J[7]*J[8]+J[17]*J[18]);V[2]+=h*(J[7]*J[9]+J[17]*J[19]);V[3]+=h*(J[8]*J[8]+J[18]*J[18]);V[4]+=h*(J[8]*J[9]+J[18]*J[19]);V[5]+=h*(J[9]*J[9]+J[19]*J[19]);
        for(let j=0;j<3;j++)b[j]-=h*(J[7+j]*eu+J[17+j]*ev);L.push([k,W])}
      if(o.fixed){continue}
      for(let j=0;j<3;j++)b[j]-=o.wp*(P[p*3+j]-P0[p*3+j]);const q=o.wp+1e-9;V[0]=(V[0]+q)*(1+lam);V[3]=(V[3]+q)*(1+lam);V[5]=(V[5]+q)*(1+lam);
      const[a,b_,c_,d,e,i_]=V,dt=a*(d*i_-e*e)-b_*(b_*i_-e*c_)+c_*(b_*e-d*c_),I=[(d*i_-e*e)/dt,(c_*e-b_*i_)/dt,(b_*e-c_*d)/dt,(a*i_-c_*c_)/dt,(b_*c_-a*e)/dt,(a*d-b_*b_)/dt],G=[I[0],I[1],I[2],I[1],I[3],I[4],I[2],I[4],I[5]];Vi.set(G,p*9);gp.set(b,p*3);Ws[p]=L;
      // the lens row is shared by every picture of this point
      const T=[0,0,0];for(const[,W]of L)for(let l=0;l<3;l++)T[l]+=W[18+l];const rows=[];for(const[k,W]of L)for(let j=0;j<6;j++)rows.push([k*6+j,W[j*3],W[j*3+1],W[j*3+2]]);rows.push([D-1,...T]);
      for(const u of rows){const y0=u[1]*G[0]+u[2]*G[3]+u[3]*G[6],y1=u[1]*G[1]+u[2]*G[4]+u[3]*G[7],y2=u[1]*G[2]+u[2]*G[5]+u[3]*G[8];g[u[0]]-=y0*b[0]+y1*b[1]+y2*b[2];for(const v of rows)S[u[0]*D+v[0]]-=y0*v[1]+y1*v[2]+y2*v[3]}}
    S[D*D-1]+=1/o.sf**2;g[D-1]-=Math.log(f/f0)/o.sf**2;
    for(let j=0;j<D;j++)S[j*D+j]=S[j*D+j]*(1+lam)+1e-9;
    // the first camera stays put; everything else is measured from it
    if(!o.fixed)for(let j=0;j<6;j++){for(let l=0;l<D;l++)S[j*D+l]=S[l*D+j]=0;S[j*D+j]=1;g[j]=0}
    const d=chol(S,g,D);if(!d){lam*=10;continue}
    const nf=f*Math.exp(clamp(d[D-1],-.1,.1)),nc=cams.map((c,k)=>({...c,R:mul(expm(d[k*6],d[k*6+1],d[k*6+2]),c.R),t:[c.t[0]+d[k*6+3],c.t[1]+d[k*6+4],c.t[2]+d[k*6+5]]})),nP=P.slice();
    // turning is about the head point, not the camera, so the shift above is already right
    if(!o.fixed)for(let p=0;p<n;p++){const b=[gp[p*3],gp[p*3+1],gp[p*3+2]];for(const[k,W]of Ws[p])for(let j=0;j<7;j++){const q=j<6?d[k*6+j]:d[D-1];for(let l=0;l<3;l++)b[l]-=W[j*3+l]*q}for(let l=0;l<3;l++)nP[p*3+l]+=Vi[p*9+l*3]*b[0]+Vi[p*9+l*3+1]*b[1]+Vi[p*9+l*3+2]*b[2]}
    const e=cost(nc,nf,nP);if(e<E){const done=(E-e)/E<1e-5;E=e;cams=nc;f=nf;P=nP;lam=max(lam/5,1e-9);if(done)break}else{lam*=6;if(lam>1e6)break}}
  return{cams,f,P,E:E/m}}
function chol(A,b,n){for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=A[i*n+j];for(let k=0;k<j;k++)s-=A[i*n+k]*A[j*n+k];if(i===j){if(!(s>0))return null;A[i*n+i]=sqrt(s)}else A[i*n+j]=s/A[j*n+j]}
  const x=b.slice();for(let i=0;i<n;i++){for(let k=0;k<i;k++)x[i]-=A[i*n+k]*x[k];x[i]/=A[i*n+i]}for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)x[i]-=A[k*n+i]*x[k];x[i]/=A[i*n+i]}return x}

/* spreads measured moves over the whole surface: near them where they are sure, smoothly between them */
function spread(L,T,w,lam,K,it=160,hold=1e-4){
  const n=L.n,{at,nb}=L,lap=(x,y)=>{for(let i=0;i<n;i++)for(let k=0;k<K;k++){let s=0;for(let j=at[i];j<at[i+1];j++)s+=x[nb[j]*K+k];y[i*K+k]=x[i*K+k]-s/(at[i+1]-at[i])}},lt=(y,z)=>{z.fill(0);for(let i=0;i<n;i++){const d=at[i+1]-at[i];for(let k=0;k<K;k++){const v=y[i*K+k];z[i*K+k]+=v;for(let j=at[i];j<at[i+1];j++)z[nb[j]*K+k]-=v/d}}};
  const y=new Float64Array(n*K),z=new Float64Array(n*K),A=x=>{lap(x,y);lt(y,z);const o=new Float64Array(n*K);for(let i=0;i<n;i++)for(let k=0;k<K;k++)o[i*K+k]=(w[i]+hold)*x[i*K+k]+lam*z[i*K+k];return o};
  const x=new Float64Array(n*K),r=new Float64Array(n*K);for(let i=0;i<n;i++)for(let k=0;k<K;k++)r[i*K+k]=w[i]*T[i*K+k];const M=new Float64Array(n);for(let i=0;i<n;i++)M[i]=1/(w[i]+hold+lam*1.2);
  const pre=r=>r.map((v,i)=>v*M[i/K|0]);let q=pre(r),p=q.slice(),rz=r.reduce((s,v,i)=>s+v*q[i],0);const stop=rz*1e-8;
  for(let i=0;i<it&&rz>stop&&rz>0;i++){const Ap=A(p),a=rz/p.reduce((s,v,j)=>s+v*Ap[j],0);for(let j=0;j<x.length;j++){x[j]+=a*p[j];r[j]-=a*Ap[j]}q=pre(r);const nz=r.reduce((s,v,j)=>s+v*q[j],0),b=nz/rz;rz=nz;for(let j=0;j<p.length;j++)p[j]=q[j]+b*p[j]}return x}

function grays(fr){const n=fr.w*fr.h,g=new Float32Array(n),d=fr.px;for(let i=0,j=0;i<n;i++,j+=4)g[i]=.3*d[j]+.59*d[j+1]+.11*d[j+2];const L=[{w:fr.w,h:fr.h,g}];
  for(let l=0;l<2;l++){const a=L[l],w=a.w>>1,h=a.h>>1,b=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*2*a.w+x*2;b[y*w+x]=(a.g[i]+a.g[i+1]+a.g[i+a.w]+a.g[i+a.w+1])/4}L.push({w,h,g:b})}return L}
const samp=(I,x,y)=>{if(!(x>=0&&y>=0&&x<I.w-1.001&&y<I.h-1.001))return NaN;const i=x|0,j=y|0,u=x-i,v=y-j,k=j*I.w+i,g=I.g;return(g[k]*(1-u)+g[k+1]*u)*(1-v)+(g[k+I.w]*(1-u)+g[k+I.w+1]*u)*v};
/* how far each spot of a small picture is from the camera, to know what hides behind the nose */
function depth(cam,f,P,F,w,h,s){const W=w/s|0,H=h/s|0,Z=new Float32Array(W*H).fill(1e9),n=P.length/3,q=new Float64Array(n*3),R=cam.R,t=cam.t;
  for(let i=0;i<n;i++){const x=P[i*3],y=P[i*3+1],z=P[i*3+2],d=R[6]*x+R[7]*y+R[8]*z+t[2];q[i*3]=(f*(R[0]*x+R[1]*y+R[2]*z+t[0])/d+cam.cx)/s;q[i*3+1]=(f*(R[3]*x+R[4]*y+R[5]*z+t[1])/d+cam.cy)/s;q[i*3+2]=d}
  for(let i=0;i<F.length;i+=3){const a=F[i]*3,b=F[i+1]*3,c=F[i+2]*3,ax=q[a],ay=q[a+1],bx=q[b]-ax,by=q[b+1]-ay,cx=q[c]-ax,cy=q[c+1]-ay,d=bx*cy-by*cx;if(abs(d)<1e-9)continue;
    for(let y=max(0,Math.ceil(ay+min(0,by,cy)));y<=min(H-1,floor(ay+max(0,by,cy)));y++)for(let x=max(0,Math.ceil(ax+min(0,bx,cx)));x<=min(W-1,floor(ax+max(0,bx,cx)));x++){const u=((x-ax)*cy-(y-ay)*cx)/d,v=(bx*(y-ay)-by*(x-ax))/d;if(u<0||v<0||u+v>1)continue;const z=q[a+2]+u*(q[b+2]-q[a+2])+v*(q[c+2]-q[a+2]);if(z<Z[y*W+x])Z[y*W+x]=z}}return{Z,W,H,s}}
/* how squarely each camera sees each point: 1 = straight on, 0 = not at all */
function facing(cams,f,P,N,F,fr){const n=P.length/3,V=cams.map((c,k)=>{const D=depth(c,f,P,F,fr[k].w,fr[k].h,4),o=new Float32Array(n),R=c.R,t=c.t;
  for(let i=0;i<n;i++){const x=P[i*3],y=P[i*3+1],z=P[i*3+2],X=R[0]*x+R[1]*y+R[2]*z+t[0],Y=R[3]*x+R[4]*y+R[5]*z+t[1],Z=R[6]*x+R[7]*y+R[8]*z+t[2],nx=R[0]*N[i*3]+R[1]*N[i*3+1]+R[2]*N[i*3+2],ny=R[3]*N[i*3]+R[4]*N[i*3+1]+R[5]*N[i*3+2],nz=R[6]*N[i*3]+R[7]*N[i*3+1]+R[8]*N[i*3+2],a=-(nx*X+ny*Y+nz*Z)/hypot(X,Y,Z);if(a<=.05)continue;
    const u=(f*X/Z+c.cx)/4,v=(f*Y/Z+c.cy)/4;if(u<2||v<2||u>D.W-3||v>D.H-3)continue;let far=0;for(const[p,q]of[[0,0],[1,0],[0,1],[1,1]])far=max(far,D.Z[(floor(v)+q)*D.W+floor(u)+p]);if(Z<far+3||far>1e8&&a>.2)o[i]=a}return o});return V}

const NR=5,NS=(2*NR+1)**2,bufA=new Float32Array(NS),bx=new Float64Array(NS),by=new Float64Array(NS);
function patch3(P,N,i,s){const nx=N[i*3],ny=N[i*3+1],nz=N[i*3+2];let a=abs(nx)<.7?[1,0,0]:[0,1,0];const e=[ny*a[2]-nz*a[1],nz*a[0]-nx*a[2],nx*a[1]-ny*a[0]],l=hypot(...e);e.forEach((v,k)=>e[k]=v/l*s);const g=[ny*e[2]-nz*e[1],nz*e[0]-nx*e[2],nx*e[1]-ny*e[0]];return[e,g]}
function place(c,f,X,e,g,s){const R=c.R,t=c.t;let k=0;for(let v=-NR;v<=NR;v++)for(let u=-NR;u<=NR;u++,k++){const x=X[0]+u*e[0]+v*g[0],y=X[1]+u*e[1]+v*g[1],z=X[2]+u*e[2]+v*g[2],Z=R[6]*x+R[7]*y+R[8]*z+t[2];bx[k]=(f*(R[0]*x+R[1]*y+R[2]*z+t[0])/Z+c.cx+.5)/s-.5;by[k]=(f*(R[3]*x+R[4]*y+R[5]*z+t[1])/Z+c.cy+.5)/s-.5}}
function grab(I){let m=0;for(let k=0;k<NS;k++){const v=samp(I,bx[k],by[k]);if(v!==v)return 0;bufA[k]=v;m+=v}m/=NS;let s=0;for(let k=0;k<NS;k++){bufA[k]-=m;s+=bufA[k]**2}s=sqrt(s);if(s<1e-3)return 0;for(let k=0;k<NS;k++)bufA[k]/=s;return s/sqrt(NS)}
function match(I,dx,dy){let m=0,q=0,c=0;for(let k=0;k<NS;k++){const v=samp(I,bx[k]+dx,by[k]+dy);if(v!==v)return-1;m+=v;q+=v*v;c+=v*bufA[k]}q-=m*m/NS;return q>1e-6?c/sqrt(q):-1}
const peak=(a,b,c)=>{const d=a-2*b+c;return d<-1e-9?clamp(.5*(a-c)/d,-.5,.5):0};
/* finds the same skin in the other pictures. from: how blurred to start (2 = a quarter of the size) */
function track(cams,f,P,N,V,pyr,ids,from,reach,say){
  const obs=[],C=cams.length,keep=[];let n=0;
  ids.forEach((i,q)=>{if(say&&q%200===0)say(q/ids.length);let r=0;for(let k=1;k<C;k++)if(V[k][i]>V[r][i])r=k;if(V[r][i]<.45)return;const X=[P[i*3],P[i*3+1],P[i*3+2]],R0=cams[r].R,Zr=R0[6]*X[0]+R0[7]*X[1]+R0[8]*X[2]+cams[r].t[2],mm=Zr/f,
      ang=k=>{let t=0;for(let j=0;j<9;j++)t+=R0[j]*cams[k].R[j];return Math.acos(clamp((t-1)/2,-1,1))};
    const O=[];for(let k=0;k<C;k++)if(k!==r&&V[k][i]>.35){const a=ang(k);if(a<.75)O.push([a,k])}O.sort((a,b)=>a[0]-b[0]);const got=[];
    for(const[,k]of O.slice(0,6)){let dx=0,dy=0,best=-1,ok=true;
      for(let l=from;l>=0;l--){const s=1<<l,[e,g]=patch3(P,N,i,mm*s*1.15);place(cams[r],f,X,e,g,s);const tex=grab(pyr[r][l]);if(tex<(l?1.2:1.6)){ok=false;break}place(cams[k],f,X,e,g,s);
        const w=l===from?reach:l?2:2,I=pyr[k][l];let bx_=dx/s,by_=dy/s;const cx=bx_,cy=by_;best=-1;let sec=-1;const M=[];
        for(let y=-w;y<=w;y++)for(let x=-w;x<=w;x++){const c=match(I,cx+x,cy+y);M.push(c);if(c>best){best=c;bx_=cx+x;by_=cy+y}}
        if(l===from)for(let y=-w,m=0;y<=w;y++)for(let x=-w;x<=w;x++,m++)if(hypot(cx+x-bx_,cy+y-by_)>2.5&&M[m]>sec)sec=M[m];
        if(best<.6||best-sec<.03){ok=false;break}
        if(!l){for(const st of[.5,.25]){let u=bx_,v=by_,b=best;for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(x||y){const c=match(I,bx_+x*st,by_+y*st);if(c>b){b=c;u=bx_+x*st;v=by_+y*st}}bx_=u;by_=v;best=b}
          const h=.25;bx_+=h*peak(match(I,bx_-h,by_),best,match(I,bx_+h,by_));by_+=h*peak(match(I,bx_,by_-h),best,match(I,bx_,by_+h))}
        dx=bx_*s;dy=by_*s}
      if(ok&&best>.8){const c=cams[k],R=c.R,Z=R[6]*X[0]+R[7]*X[1]+R[8]*X[2]+c.t[2];got.push([k,f*(R[0]*X[0]+R[1]*X[1]+R[2]*X[2]+c.t[0])/Z+c.cx+dx,f*(R[3]*X[0]+R[4]*X[1]+R[5]*X[2]+c.t[1])/Z+c.cy+dy,ss(best,.75,.95)+.2])}}
    if(got.length<2)return;const c=cams[r];obs.push(r,n,f*(R0[0]*X[0]+R0[1]*X[1]+R0[2]*X[2]+c.t[0])/Zr+c.cx,f*(R0[3]*X[0]+R0[4]*X[1]+R0[5]*X[2]+c.t[1])/Zr+c.cy,2);for(const g of got)obs.push(g[0],n,g[1],g[2],g[3]);keep.push(i);n++});
  return{obs,keep}}
const errs=(cams,f,P,obs)=>{const o=new Float64Array(obs.length/5);for(let i=0;i<o.length;i++){const c=cams[obs[i*5]],j=obs[i*5+1]*3,x=P[j],y=P[j+1],z=P[j+2],R=c.R,Z=R[6]*x+R[7]*y+R[8]*z+c.t[2];o[i]=hypot(f*(R[0]*x+R[1]*y+R[2]*z+c.t[0])/Z+c.cx-obs[i*5+2],f*(R[3]*x+R[4]*y+R[5]*z+c.t[1])/Z+c.cy-obs[i*5+3])}return o};

function build(job,say){
  const L=ScanMesh.levels(job.edges),fr=job.frames,C=fr.length,NL=468,pyr=fr.map(grays),skip=new Uint8Array(L[3].n);ScanMesh.EYES.forEach(i=>skip[i]=1);
  // points between two eyelid points are eye too
  for(let s=0;s<3;s++)L[s+1].mid.forEach(([a,b],i)=>{if(skip[a]&&skip[b])skip[L[s].n+i]=1});
  // ---- 1. rough
  const raw=fr.map(q=>{const P=new Float64Array(NL*3);for(let i=0;i<NL;i++){P[i*3]=q.lm[i*3]-q.cx;P[i*3+1]=q.lm[i*3+1]-q.cy;P[i*3+2]=q.lm[i*3+2]}return P});
  const iris=q=>[[469,471],[474,476]].reduce((s,[a,b])=>s+hypot(q.lm[a*3]-q.lm[b*3],q.lm[a*3+1]-q.lm[b*3+1]),0)/2,mm=11.7/iris(fr[0]);
  const ones=new Float64Array(NL).fill(1);let f=job.f;const mean=[0,1,2].map(k=>{let s=0;for(let i=0;i<NL;i++)s+=raw[0][i*3+k];return s/NL});
  const known=!!job.ref;let P=known?Float64Array.from(job.ref,(v,i)=>i%3?-v:v):raw[0].map((v,i)=>(v-mean[i%3])*mm);
  // the picture from the front hides depth; average the turned ones in, after lining them up
  for(let r=0;r<(known?0:3);r++){const S=new Float64Array(NL*3);for(let k=0;k<C;k++){const m=moved(raw[k],fitPose(raw[k],P,ones,NL));for(let i=0;i<S.length;i++)S[i]+=m[i]/C}P=S}
  let cams=raw.map((q,k)=>{const a=fitPose(P,q,ones,NL),Z=f/a.s;return{R:a.R,t:[a.t[0]*Z/f,a.t[1]*Z/f,Z],cx:fr[k].cx,cy:fr[k].cy}});
  const lmObs=(N,sig)=>{const o=[];for(let k=0;k<C;k++){const R=cams[k].R;for(let i=0;i<NL;i++){const a=-(R[6]*N[i*3]+R[7]*N[i*3+1]+R[8]*N[i*3+2]),w=ss(a,-.1,.5);if(w>.02)o.push(k,i,fr[k].lm[i*3],fr[k].lm[i*3+1],w/sig)}}return o};
  const px=iris(fr[0])/11.7,sg=1.5*px;let N=ScanMesh.normals(P,L[0].F);if(N[4*3+2]>0){for(const l of L)for(let i=0;i<l.F.length;i+=3){const t=l.F[i];l.F[i]=l.F[i+1];l.F[i+1]=t}N=N.map(v=>-v)}
  let q=solve(cams,f,P,lmObs(N,sg),{it:25,fixed:true,f0:job.f,sf:known?job.sf:1e-4,hub:2});cams=q.cams;f=q.f;
  for(let r=0;r<2;r++){q=solve(cams,f,P,lmObs(ScanMesh.normals(P,L[0].F),sg),{it:30,f0:job.f,sf:job.sf,wp:known?1:.04,hub:2});cams=q.cams;P=q.P;f=q.f}
  say(.1);const rough=P.slice();
  // ---- 2. the same skin in several pictures
  let Q=ScanMesh.refine(P,L[0],L[1]);Q=ScanMesh.refine(Q,L[1],L[2]);stats={rough:sqrt(q.E),tracks:[]};let seen=null;
  for(let r=0;r<3;r++){
    N=ScanMesh.normals(Q,L[2].F);const V=facing(cams,f,Q,N,L[2].F,fr),ids=[];for(let i=0;i<L[2].n;i++)if(!skip[i]&&(i<468||i%2===0))ids.push(i);
    const T=track(cams,f,Q,N,V,pyr,ids,r?1:2,r?3:round(clamp(4*px/4,4,9)),v=>say(.1+.17*(r+v)));if(T.keep.length<60){stats.tracks.push(T.keep.length);break}
    let X=new Float64Array(T.keep.length*3);T.keep.forEach((i,j)=>{for(let k=0;k<3;k++)X[j*3+k]=Q[i*3+k]});let obs=T.obs;
    for(let z=0;z<3;z++){q=solve(cams,f,X,obs,{it:z?15:30,f0:job.f,sf:job.sf,wp:known?.01:1e-4,hub:1});cams=q.cams;f=q.f;X=q.P;const e=errs(cams,f,X,obs),lim=max(1,3*med(e)),cnt=new Int32Array(X.length/3);for(let i=0;i<e.length;i++)if(e[i]<lim)cnt[obs[i*5+1]]++;const o=[];for(let i=0;i<e.length;i++)if(e[i]<lim&&cnt[obs[i*5+1]]>2)for(let k=0;k<5;k++)o.push(obs[i*5+k]);obs=o}
    // solving can slide, turn or grow everything together: put it back in the place of the start shape
    if(known){const m=X.length/3,B=new Float64Array(X.length);T.keep.forEach((i,j)=>{for(let k=0;k<3;k++)B[j*3+k]=Q[i*3+k]});const w=new Float64Array(m).fill(1);let a;for(let z=0;z<6;z++){a=fitPose(X,B,w,m);const M=moved(X,a),d=new Float64Array(m);for(let i=0;i<m;i++)d[i]=hypot(M[i*3]-B[i*3],M[i*3+1]-B[i*3+1],M[i*3+2]-B[i*3+2]);const q=max(.4,1.5*med(d));for(let i=0;i<m;i++)w[i]=1/(1+(d[i]/q)**2)}
      X=moved(X,a);const Rt=Float64Array.of(a.R[0],a.R[3],a.R[6],a.R[1],a.R[4],a.R[7],a.R[2],a.R[5],a.R[8]);cams=cams.map(c=>{const R=mul(c.R,Rt);return{...c,R,t:[0,1,2].map(k=>a.s*c.t[k]-R[k*3]*a.t[0]-R[k*3+1]*a.t[1]-R[k*3+2]*a.t[2])}})}
    const e=errs(cams,f,X,obs),w=new Float64Array(L[2].n),D=new Float64Array(L[2].n*3),cnt=new Int32Array(X.length/3);for(let i=0;i<e.length;i++)cnt[obs[i*5+1]]++;let used=0;
    T.keep.forEach((i,j)=>{if(cnt[j]<3)return;let d=0;for(let k=0;k<3;k++){D[i*3+k]=X[j*3+k]-Q[i*3+k];d+=D[i*3+k]**2}if(d>(known?36:144))return;w[i]=min(1,cnt[j]/4);used++});
    stats.tracks.push(used);stats.err=med(e);seen={obs,keep:T.keep};
    // measured points that disagree with all their neighbours are dropped
    const hold=known?.02:1e-4;let S=spread(L[2],D,w,3,3,160,hold);const off=[];T.keep.forEach(i=>{if(w[i])off.push(hypot(D[i*3]-S[i*3],D[i*3+1]-S[i*3+1],D[i*3+2]-S[i*3+2]))});const lim=max(.5,3*med(off));T.keep.forEach(i=>{if(w[i]&&hypot(D[i*3]-S[i*3],D[i*3+1]-S[i*3+1],D[i*3+2]-S[i*3+2])>lim)w[i]=0});S=spread(L[2],D,w,r?1.5:3,3,160,hold);
    for(let i=0;i<Q.length;i++)Q[i]+=S[i]}
  say(.62);
  // ---- 3. every point in or out until the pictures agree
  let H=ScanMesh.refine(Q,L[2],L[3]);const conf=new Float32Array(L[3].n),pass=[[2.4,.4,1,6],[.8,.13,0,4]];
  pass.forEach(([reach,step,l,lam],r)=>{N=ScanMesh.normals(H,L[3].F);const V=facing(cams,f,H,N,L[3].F,fr),n=L[3].n,D=new Float64Array(n),w=new Float64Array(n),K=round(reach/step),s=1<<l;
    for(let i=0;i<n;i++){if(i%2000===0)say(.62+.14*(r+i/n));if(skip[i])continue;let b=0;for(let k=1;k<C;k++)if(V[k][i]>V[b][i])b=k;if(V[b][i]<.4)continue;
      const O=[];for(let k=0;k<C;k++)if(k!==b&&V[k][i]>.35){let t=0;for(let j=0;j<9;j++)t+=cams[b].R[j]*cams[k].R[j];const a=Math.acos(clamp((t-1)/2,-1,1));if(a>.08&&a<.7)O.push([abs(a-.35),k])}O.sort((x,y)=>x[0]-y[0]);if(O.length<2)continue;
      const R=cams[b].R,Z=R[6]*H[i*3]+R[7]*H[i*3+1]+R[8]*H[i*3+2]+cams[b].t[2],[e,g]=patch3(H,N,i,Z/f*s*1.15),A=new Float64Array(2*K+1);
      for(let z=-K;z<=K;z++){const X=[0,1,2].map(k=>H[i*3+k]+N[i*3+k]*z*step);place(cams[b],f,X,e,g,s);const t=grab(pyr[b][l]);if(t<1.3){A[z+K]=-1;continue}const c=O.slice(0,4).map(([,k])=>{place(cams[k],f,X,e,g,s);return match(pyr[k][l],0,0)}).sort((x,y)=>y-x);A[z+K]=c.length>2?(c[0]+c[1]+c[2])/3:(c[0]+c[1])/2}
      let m=0;for(let z=1;z<A.length;z++)if(A[z]>A[m])m=z;if(m===0||m===A.length-1||A[m]<.7)continue;let lo=0;for(const v of A)lo+=v/A.length;
      D[i]=(m-K+peak(A[m-1],A[m],A[m+1]))*step;w[i]=ss(A[m],.65,.95)*ss(A[m]-lo,.01,.15);conf[i]=max(conf[i],w[i])}
    const hold=known?.01:1e-4;let S=spread(L[3],D,w,lam,1,160,hold);for(let i=0;i<n;i++)if(w[i])w[i]*=1/(1+((D[i]-S[i])/(step*1.5))**2);S=spread(L[3],D,w,lam,1,160,hold);for(let i=0;i<n;i++)for(let k=0;k<3;k++)H[i*3+k]+=N[i*3+k]*S[i]});
  // how much of the surface was measured, not filled in from its neighbours
  const C2=spread(L[3],Float64Array.from(conf,v=>v>.15?1:0),new Float64Array(L[3].n).fill(1),30,1);for(let i=0;i<conf.length;i++)conf[i]=clamp(C2[i],0,1);
  let good=0;for(const v of conf)good+=v>.4;stats.measured=good/conf.length;stats.f=f;
  say(.9);const tex=job.size?paint(L,H,cams,f,fr,job.size,say,seen):null;
  // ---- same place and size as the face model, or straight and in rough mm without one
  let a;if(job.ref){const w=new Float64Array(NL).fill(1);for(let r=0;r<6;r++){a=fitPose(H,job.ref,w,NL);const M=moved(H.subarray(0,NL*3),a),d=new Float64Array(NL);for(let i=0;i<NL;i++)d[i]=hypot(M[i*3]-job.ref[i*3],M[i*3+1]-job.ref[i*3+1],M[i*3+2]-job.ref[i*3+2]);const s=max(1,med(d)*1.5);for(let i=0;i<NL;i++)w[i]=skip[i]?.3:1/(1+(d[i]/s)**2)}}
  else a={R:Float64Array.of(1,0,0,0,-1,0,0,0,-1),s:1,t:[0,0,0]};if(!job.ref){const R=cams[0].R;a.R=mul(a.R,R)}
  const O=moved(H,a);stats.size=a.s;return{P:O,conf,tex,stats,f,cams:cams.map(c=>({...c,R:[...c.R]})),place:{...a,R:[...a.R]},rough:moved(rough,a)}}

/* lays the pictures over the shape. Soft light and color are mixed from all pictures, fine detail comes from the one picture that saw the spot best */
function paint(L,H,cams,f,fr,S,say,seen){
  const N=ScanMesh.normals(H,L[3].F),V=facing(cams,f,H,N,L[3].F,fr),C=cams.length,n=L[3].n,out=new Uint8ClampedArray(S*S*4),nT=L[0].T.length,{at,nb}=L[3];
  const lin=new Float32Array(256);for(let i=0;i<256;i++)lin[i]=(i/255)**2.2;
  const col=(k,x,y,o)=>{const q=fr[k],i=clamp(x,0,q.w-1.01),j=clamp(y,0,q.h-1.01),a=i|0,b=j|0,u=i-a,v=j-b,p=(b*q.w+a)*4,d=q.px,w=q.w*4;for(let c=0;c<3;c++)o[c]=Math.log(((lin[d[p+c]]*(1-u)+lin[d[p+4+c]]*u)*(1-v)+(lin[d[p+w+c]]*(1-u)+lin[d[p+w+4+c]]*u)*v)+.002)};
  const pr=(k,x,y,z)=>{const c=cams[k],R=c.R,d=R[6]*x+R[7]*y+R[8]*z+c.t[2];return[f*(R[0]*x+R[1]*y+R[2]*z+c.t[0])/d+c.cx,f*(R[3]*x+R[4]*y+R[5]*z+c.t[1])/d+c.cy]};
  const soft=(a,K,r,w)=>{let x=a;for(;r>0;r--){const y=new Float32Array(n*K);for(let i=0;i<n;i++){let q=w?w[i]:1;for(let k=0;k<K;k++)y[i*K+k]=x[i*K+k]*q;for(let j=at[i];j<at[i+1];j++){const m=nb[j],e=w?w[m]:1;q+=e;for(let k=0;k<K;k++)y[i*K+k]+=x[m*K+k]*e}for(let k=0;k<K;k++)y[i*K+k]=q?y[i*K+k]/q:x[i*K+k]}x=y}return x};
  const near=new Float32Array(n);{const Q=[...ScanMesh.EYES,...ScanMesh.LIP,2,97,326,98,327,64,294,240,460];for(let i=0;i<n;i++){let d=1e9;for(const q of Q){const e=(H[i*3]-H[q*3])**2+(H[i*3+1]-H[q*3+1])**2+(H[i*3+2]-H[q*3+2])**2;if(e<d)d=e}near[i]=1-ss(sqrt(d),5,12)}}
  // ---- nudge every picture onto the shape: by the face points, and by the skin found again in several pictures
  const move=cams.map((c,k)=>{const l=L[2],T=new Float64Array(l.n*2),w=new Float64Array(l.n),lim=.17*fr[k].w,add=(i,x,y,q)=>{const p=pr(k,H[i*3],H[i*3+1],H[i*3+2]),a=x-p[0],b=y-p[1];if(hypot(a,b)>lim)return;const s=w[i]+q;T[i*2]=(T[i*2]*w[i]+a*q)/s;T[i*2+1]=(T[i*2+1]*w[i]+b*q)/s;w[i]=s};
    for(let i=0;i<468;i++)if(V[k][i]>.25)add(i,fr[k].lm[i*3],fr[k].lm[i*3+1],.15+.85*near[i]);
    if(seen)for(let i=0;i<seen.obs.length;i+=5)if(seen.obs[i]===k)add(seen.keep[seen.obs[i+1]],seen.obs[i+2],seen.obs[i+3],1.5);
    const m=spread(l,T,w,1.2,2,160,.002),o=new Float32Array(n*2);o.set(m);L[3].mid.forEach(([a,b],i)=>{for(let j=0;j<2;j++)o[(l.n+i)*2+j]=(m[a*2+j]+m[b*2+j])/2});return o});
  const spot=(k,i)=>{const p=pr(k,H[i*3],H[i*3+1],H[i*3+2]);p[0]+=move[k][i*2];p[1]+=move[k][i*2+1];return p};
  // ---- trust, smoothed so no edge shows where one picture takes over; eyes, mouth and nostrils come from the front picture
  const O=V.map((v,k)=>{const q=fr[k],b=new Float32Array(n);for(let i=0;i<n;i++)if(v[i]>.12){const p=spot(k,i);if(p[0]>3&&p[1]>3&&p[0]<q.w-4&&p[1]<q.h-4)b[i]=v[i]}return b});
  const W=O.map((v,k)=>{let a=v;for(let r=0;r<3;r++){const b=a.slice();for(let i=0;i<n;i++){let m=a[i];for(let j=at[i];j<at[i+1];j++)m=min(m,a[nb[j]]);b[i]=m}a=b}a=soft(a,1,5);return a.map((x,i)=>v[i]?min(1.4,k?x*(1-.96*near[i]):x*(1+3*near[i])):0)});
  // ---- light: what follows the direction of the skin is lamp or window, not him
  const o=[0,0,0],M_=soft(Float32Array.from(N),3,40),K9=i=>{const q=hypot(M_[i*3],M_[i*3+1],M_[i*3+2])||1,x=M_[i*3]/q,y=M_[i*3+1]/q,z=M_[i*3+2]/q;return[1,x,y,z,x*y,y*z,x*z,x*x-y*y,3*z*z-1]};
  const colr=cams.map((_,k)=>{const c=new Float32Array(n*3);for(let i=0;i<n;i++)if(O[k][i]){col(k,...spot(k,i),o);c[i*3]=o[0];c[i*3+1]=o[1];c[i*3+2]=o[2]}return c});
  const fit=colr.map((c,k)=>{const I=[];for(let i=0;i<n;i+=3)if(O[k][i]>.35&&near[i]<.1)I.push(i);if(I.length<80)return null;let wt=new Float64Array(I.length).fill(1),B=null;
    for(let r=0;r<6;r++){const A=new Float64Array(81),g=[new Float64Array(9),new Float64Array(9),new Float64Array(9)];I.forEach((i,q)=>{const b=K9(i);for(let u=0;u<9;u++){for(let v=0;v<9;v++)A[u*9+v]+=wt[q]*b[u]*b[v];for(let j=0;j<3;j++)g[j][u]+=wt[q]*b[u]*c[i*3+j]}});for(let u=1;u<9;u++)A[u*9+u]+=I.length*2e-3;
      B=g.map(v=>chol(A.slice(),v,9));if(B.some(v=>!v))return null;I.forEach((i,q)=>{const b=K9(i);let e=0;for(let j=0;j<3;j++){let v=0;for(let u=0;u<9;u++)v+=B[j][u]*b[u];e=max(e,abs(c[i*3+j]-v))}wt[q]=1/(1+(e/.15)**2)})}
    return B});
  // the front picture says how bright and what color the face is; the rest is matched to it
  const base=[0,1,2].map(j=>{const v=[];for(let i=0;i<n;i+=3)if(O[0][i]>.5&&near[i]<.1)v.push(colr[0][i*3+j]);return med(v)});
  const flat=(k,i,j)=>{if(!fit[k])return 0;const b=K9(i);let v=0;for(let u=0;u<9;u++)v+=fit[k][j][u]*b[u];return v-base[j]};
  const FL=cams.map((_,k)=>{const a=new Float32Array(n*3);for(let i=0;i<n;i++)if(O[k][i])for(let j=0;j<3;j++)a[i*3+j]=clamp(flat(k,i,j),-1.6,1.6);return a});
  const LOW=cams.map((_,k)=>{const c=colr[k],a=new Float32Array(n*3);for(let i=0;i<n*3;i++)a[i]=c[i]-FL[k][i];return soft(a,3,24,O[k].map(x=>x?1:0))});say(.93);
  const T1=new Float32Array(n),MIX=new Float32Array(n*3);for(let k=0;k<C;k++)for(let i=0;i<n;i++)if(W[k][i]>.03){const w=W[k][i]**4;T1[i]+=w;for(let j=0;j<3;j++)MIX[i*3+j]+=w*LOW[k][i*3+j]}
  // spots no picture saw take the color beside them
  {let left=[];for(let i=0;i<n;i++)if(T1[i]>1e-7)for(let j=0;j<3;j++)MIX[i*3+j]/=T1[i];else left.push(i);const got=Uint8Array.from(T1,v=>v>1e-7?1:0);
    for(let r=0;r<80&&left.length;r++){const next=[],set=[];for(const i of left){let z=0;const c=[0,0,0];for(let j=at[i];j<at[i+1];j++){const q=nb[j];if(got[q]){z++;for(let u=0;u<3;u++)c[u]+=MIX[q*3+u]}}z?set.push([i,c.map(v=>v/z)]):next.push(i)}for(const[i,c]of set){MIX.set(c,i*3);got[i]=1}left=next}}
  const mix=soft(MIX,3,3),wp=W.map(a=>a.map(x=>x>.05?x**14:0)),sub=L[3].T;
  for(let t=0;t<nT;t++){if(t%60===0)say(.94+.06*t/nT);const c=ScanMesh.cell(t).map(([x,y])=>[x*S-.5,y*S-.5]),bx=c[1][0]-c[0][0],by=c[1][1]-c[0][1],cx=c[2][0]-c[0][0],cy=c[2][1]-c[0][1],d=bx*cy-by*cx,pad=3.5,eye=t>=nT-46&&t<nT-18;
    const x0=floor(min(c[0][0],c[1][0],c[2][0])-2),x1=Math.ceil(max(c[0][0],c[1][0],c[2][0])+2),y0=floor(min(c[0][1],c[1][1],c[2][1])-2),y1=Math.ceil(max(c[0][1],c[1][1],c[2][1])+2),e=pad/abs(bx||cx);
    for(let y=max(0,y0);y<=min(S-1,y1);y++)for(let x=max(0,x0);x<=min(S-1,x1);x++){let v=((x-c[0][0])*cy-(y-c[0][1])*cx)/d,w=(bx*(y-c[0][1])-by*(x-c[0][0]))/d,u=1-v-w;if(u<-e||v<-e||w<-e)continue;
      // which of the 64 small triangles
      let i=t;for(let l=0;l<3;l++){i*=4;if(u>=.5){u=2*u-1;v*=2;w*=2}else if(v>=.5){i+=1;v=2*v-1;u*=2;w*=2}else if(w>=.5){i+=2;w=2*w-1;u*=2;v*=2}else{i+=3;const a=1-2*u,b=1-2*v,g=1-2*w;/* middle: corners y,z,x face u,v,w */u=a;v=b;w=g}}
      const[a,b,g]=sub[i],I3=(A,j)=>A[a*3+j]*u+A[b*3+j]*v+A[g*3+j]*w,X=I3(H,0),Y=I3(H,1),Z=I3(H,2),h=[0,0,0];let s=0;
      const one=(k,q,lo)=>{const p=pr(k,X,Y,Z),M=move[k];col(k,p[0]+M[a*2]*u+M[b*2]*v+M[g*2]*w,p[1]+M[a*2+1]*u+M[b*2+1]*v+M[g*2+1]*w,o);s+=q;for(let j=0;j<3;j++)h[j]+=q*(o[j]-I3(FL[k],j)-(lo?I3(LOW[k],j):0))};
      if(eye){one(0,1,false);for(let j=0;j<3;j++)o[j]=h[j]}
      else{for(let k=0;k<C;k++){const q=min(wp[k][a],wp[k][b],wp[k][g])>0?wp[k][a]*u+wp[k][b]*v+wp[k][g]*w:0;if(q>1e-12)one(k,q,true)}for(let j=0;j<3;j++)o[j]=I3(mix,j)+(s?clamp(h[j]/s,-1.6,.5):0)}
      const p=(y*S+x)*4;for(let j=0;j<3;j++)out[p+j]=255*min(1,max(0,Math.exp(o[j])-.002)**(1/2.2));out[p+3]=255}}
  return out}
return{build,fitPose,moved}})();
if(typeof module!=='undefined')module.exports=SW;
else self.onmessage=e=>{let last=0;try{const r=SW.build(e.data,v=>{if(v-last>.01){last=v;postMessage({at:v})}});postMessage({done:{...r,P:Float32Array.from(r.P)}},r.tex?[r.tex.buffer]:[])}catch(x){postMessage({bad:String(x&&x.stack||x)})}};
