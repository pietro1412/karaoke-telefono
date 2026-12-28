// KD: misure musicali (nota, tenuta, attacco, vibrato, colpi, accordi). Nessun accesso alla pagina: si prova anche da sola con Node.
const KD=(()=>{
const hz2m=f=>69+12*Math.log2(f/440),m2hz=m=>440*2**((m-69)/12);
const med=a=>{if(!a.length)return NaN;const b=Array.from(a).sort((x,y)=>x-y),k=b.length>>1;return b.length%2?b[k]:(b[k-1]+b[k])/2};
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sdev=a=>{if(a.length<2)return 0;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/a.length)};
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const ramp=(x,good,bad)=>clamp((bad-x)/(bad-good)); // 1 se x<=good, 0 se x>=bad

// ---------- Nota: YIN in due passi (grezzo a bassa frequenza, poi rifinito), con più candidati ----------
class Pitch{
  constructor(sr,fmin=65,fmax=1100){this.sr=sr;const q=this.q=Math.max(1,Math.round(sr/16000));this.srq=sr/q;
    this.tmax=Math.ceil(this.srq/fmin)+1;this.tmin=Math.max(2,Math.floor(this.srq/fmax));this.W=Math.round(this.srq*0.03);
    const n=this.nt=q*8+1;this.h=new Float32Array(n);let s=0;const c=(n-1)/2,fc=0.42/q;
    for(let i=0;i<n;i++){const x=i-c,w=0.54-0.46*Math.cos(2*Math.PI*i/(n-1));this.h[i]=(x===0?2*fc:Math.sin(2*Math.PI*fc*x)/(Math.PI*x))*w;s+=this.h[i]}for(let i=0;i<n;i++)this.h[i]/=s;
    this.nq=this.W+this.tmax+1;this.size=this.nq*q+n;this.xq=new Float32Array(this.nq);this.d=new Float32Array(this.tmax+2);this.reset()}
  reset(){this.last=null;this.lastT=-9;this.floor=null}
  // campioni: almeno this.size valori che finiscono a "end" (escluso)
  cands(x,end){const{q,nt,h,nq,xq,d,W,tmin,tmax,sr}=this,off=end-this.size;let e=0,mn=0;
    for(let i=0;i<nq;i++){let s=0;const b=off+i*q;for(let j=0;j<nt;j++)s+=h[j]*x[b+j];xq[i]=s;mn+=s}mn/=nq;{let y=0,p=xq[0]-mn;const a=1/(1+2*Math.PI*60/this.srq);for(let i=0;i<nq;i++){const v=xq[i]-mn;y=a*(y+v-p);p=v;xq[i]=y;e+=y*y}}
    const rms=Math.sqrt(e/nq),out=[];if(rms<1e-5)return{rms,c:out};
    let run=0;d[0]=1;for(let t=1;t<=tmax;t++){let s=0;for(let i=0;i<W;i++){const v=xq[i]-xq[i+t];s+=v*v}run+=s;d[t]=run?s*t/run:1}
    for(let t=tmin;t<tmax;t++)if(d[t]<0.55&&d[t]<d[t-1]&&d[t]<=d[t+1]){const a=d[t-1],b=d[t],c=d[t+1],den=a+c-2*b,sh=den?(a-c)/(2*den):0;out.push({tau:(t+sh)*q,d:Math.max(0,b-(a-c)*sh/4)})}
    out.sort((a,b)=>a.d+0.08*Math.log2(a.tau)-b.d-0.08*Math.log2(b.tau));out.length=Math.min(out.length,6);for(const c of out)this.refine(x,off,c);
    const g=out.reduce((m,c)=>Math.min(m,c.d),1),t0=out.reduce((m,c)=>c.d<g+0.12?Math.min(m,c.tau):m,1e9);for(const c of out)c.p=c.d+0.09*Math.max(0,Math.log2(c.tau/t0));
    out.sort((a,b)=>a.p-b.p);return{rms,c:out,off}}
  // periodo esatto e quanto l'onda si ripete davvero (0 = perfetta, 1 = rumore), alla frequenza piena
  refine(x,off,c){const W=Math.round(this.W*this.q),b=off+(this.nt>>1),R=Math.max(2,this.q),t0=Math.max(2,Math.round(c.tau)-R),n=2*R+1,v=[];let m=0;const L=W+t0+n;for(let i=0;i<L;i+=4)m+=x[b+i];m/=Math.ceil(L/4);
    let bi=0,e0=0;for(let i=0;i<W;i++){const u=x[b+i]-m;e0+=u*u}
    for(let k=0;k<n;k++){const t=t0+k;let s=0;for(let i=0;i<W;i++){const y=x[b+i]-x[b+i+t];s+=y*y}v.push(s);if(s<v[bi])bi=k}
    let e1=0;for(let i=0;i<W;i++){const u=x[b+i+t0+bi]-m;e1+=u*u}
    let sh=0,mn=v[bi];if(bi>0&&bi<n-1){const a=v[bi-1],z=v[bi+1],den=a+z-2*v[bi];sh=den?(a-z)/(2*den):0;mn=Math.max(0,v[bi]-(a-z)*sh/4);c.tau=t0+bi+sh}c.d=Math.min(1,mn/(e0+e1+1e-12))}
  // lettura dal vivo: {m (nota midi o null), conf, rms}. t = tempo della lettura
  read(x,end,t){const r=this.cands(x,end);if(this.floor==null)this.floor=Math.min(r.rms,0.0008);
    const loud=r.rms>Math.max(0.0009,this.floor*1.8);
    let best=null,bs=9;const near=this.last!=null&&t-this.lastT<0.12;const d0=r.c.length?r.c[0].d:1;
    if(loud)for(const c of r.c){let s=c.p;
        if(near)s+=0.12*Math.min(1.2,Math.abs(12*Math.log2(this.sr/c.tau/this.last)/12));if(s<bs){bs=s;best=c}}
    const ok=best&&best.d<(near?0.32:0.22);
    this.floor=ok?this.floor*0.9995+Math.min(r.rms,this.floor*1.2)*0.0005:this.floor*0.97+Math.min(r.rms,this.floor*4+1e-4)*0.03;
    if(!ok)return{t,m:null,conf:best?1-best.d:0,rms:r.rms,c:r.c};
    const f=this.sr/best.tau;this.last=f;this.lastT=t;return{t,m:hz2m(f),conf:1-best.d,rms:r.rms,c:r.c}}
}
// Rilettura a freddo (dopo aver cantato): sceglie il percorso migliore tra i candidati -> niente salti d'ottava
function retrace(fr,sr){const N=fr.length;if(!N)return fr;const U=0.30;let prev=null;const bp=[];
  for(const f of fr){const st=(f.c||[]).filter(c=>c.d<0.5).map(c=>({f:Math.log2(sr/c.tau),e:c.p}));if(f.gate)st.length=0;st.push({f:null,e:U});
    const cost=[],back=[];st.forEach((s,j)=>{let b=0,bc=0;if(prev){bc=1e9;prev.st.forEach((p,i)=>{const tr=p.f==null&&s.f==null?0:p.f==null||s.f==null?0.12:Math.min(0.9,Math.abs(p.f-s.f)*1.1);const c=prev.cost[i]+tr;if(c<bc){bc=c;b=i}})}cost.push(bc+s.e);back.push(b)});
    prev={st,cost};bp.push({st,back})}
  let j=prev.cost.indexOf(Math.min(...prev.cost));const out=new Array(N);
  for(let i=N-1;i>=0;i--){const s=bp[i].st[j],f=fr[i];let m=null;if(s.f!=null){m=hz2m(2**s.f);if(f.m!=null&&Math.abs(f.m-m)<0.5)m=f.m}out[i]={...f,m};j=bp[i].back[j]}
  return out}

// ---------- Analisi di una nota tenuta ----------
// fr: [{t,m,rms}] letture a passo regolare; target: nota midi richiesta (o null)
function note(fr,target,o={}){
  const gap=o.gap??0.12;let segs=[],s=null;for(const f of fr){if(f.m==null)continue;if(s&&f.t-s[s.length-1].t<=gap&&Math.abs(f.m-s[s.length-1].m)<(o.jump??5))s.push(f);else{s=[f];segs.push(s)}}
  segs=segs.filter(x=>x.length>=4);if(!segs.length)return null;
  const len=x=>x[x.length-1].t-x[0].t;let S=segs.reduce((a,b)=>len(b)>len(a)?b:a);const dur=len(S);if(dur<0.12)return null;
  const core=S.filter(f=>f.t>S[0].t+dur*0.25&&f.t<S[0].t+dur*0.9).map(f=>f.m),mid=med(core.length?core:S.map(f=>f.m));
  const oct=target==null?0:Math.round((mid-target)/12)*12;
  // arrivo: da quando la voce resta entro 50 centesimi dal centro
  let ai=0;for(let i=0;i<S.length;i++){if(Math.abs(S[i].m-mid)<0.5){let k=i,ok=true;while(k<S.length&&S[k].t-S[i].t<0.08){if(Math.abs(S[k].m-mid)>=0.6)ok=false;k++}if(ok){ai=i;break}}}
  const arrive=S[ai].t-S[0].t;const early=S.filter(f=>f.t-S[0].t>=0.01&&f.t-S[0].t<=0.07).map(f=>f.m);
  const scoop=early.length?(med(early)-mid)*100:0;
  // zona ferma: dopo l'arrivo, senza la coda finale
  const tA=S[0].t+Math.max(arrive+0.05,Math.min(0.18,dur*0.2)),tB=S[S.length-1].t-Math.min(0.12,dur*0.12);
  let Z=S.filter(f=>f.t>=tA&&f.t<=tB);if(Z.length<4)Z=S.slice(ai);
  const T=Z.map(f=>f.t-Z[0].t),M=Z.map(f=>f.m*100),L=T[T.length-1]||0.01;
  const mt=mean(T),mm=mean(M);let sxy=0,sxx=0;for(let i=0;i<T.length;i++){sxy+=(T[i]-mt)*(M[i]-mm);sxx+=(T[i]-mt)**2}const slope=sxx?sxy/sxx:0;
  let R=M.map((v,i)=>v-mm-slope*(T[i]-mt));
  // togli l'andamento lento (>0,4 s) solo per cercare il vibrato
  let vib=null;if(L>=0.7){const H=R.map((v,i)=>{let a=0,n=0;for(let k=i;k>=0&&T[i]-T[k]<=0.2;k--){a+=R[k];n++}for(let k=i+1;k<R.length&&T[k]-T[i]<=0.2;k++){a+=R[k];n++}return v-a/n});
    const P=H.reduce((a,v)=>a+v*v,0);let bp=0,bf=0;const pw=f=>{let c=0,s2=0;for(let i=0;i<H.length;i++){const a=2*Math.PI*f*T[i];c+=H[i]*Math.cos(a);s2+=H[i]*Math.sin(a)}return 2*(c*c+s2*s2)/H.length};
    for(let f=3;f<=9;f+=0.1){const p=pw(f);if(p>bp){bp=p;bf=f}}const hs=sdev(H),reg=P?bp/P:0;
    // ampiezza (±centesimi) e quanto è regolare
    let zc=0;for(let i=1;i<H.length;i++)if(H[i-1]<=0&&H[i]>0)zc++;
    if(hs*1.414>=12&&bf>=3.6&&bf<=8.6&&reg>Math.max(0.3,0.75-0.12*L)&&zc>=2)vib={rate:bf,ext:hs*1.414*1.15,reg:clamp(reg*1.1)}
    if(vib)R=R.map((v,i)=>v-H[i])}
  const wob=sdev(R),db=Z.map(f=>20*Math.log10(Math.max(1e-6,f.rms))),third=Math.max(1,Math.floor(db.length/3));
  let br=0;for(let i=1;i<S.length;i++)if(S[i].t-S[i-1].t>0.05)br++;
  return{on:S[0].t,off:S[S.length-1].t,dur,mid:mid,oct,bias:target==null?null:mm-target*100-oct*100,scoop,arrive,drift:slope*L,slope,wob,vib,vol:sdev(db),fade:mean(db.slice(-third))-mean(db.slice(0,third)),level:mean(db),breaks:br+Math.max(0,segs.length-1),in25:target==null?null:M.filter(v=>Math.abs(v-target*100-oct*100)<=25).length/M.length}}
// voti 0-100 a partire dalle misure
const vote={
  pitch:(c,tol=25)=>Math.round(100*ramp(Math.abs(c),tol*0.4,tol*0.4+75)),            // centesimi di errore
  steady:n=>Math.round(100*(0.55*ramp(n.wob,8,45)+0.45*ramp(Math.abs(n.drift),12,80))),
  attack:n=>Math.round(100*(0.6*ramp(Math.abs(n.scoop),30,220)+0.4*ramp(n.arrive,0.07,0.4))),
  volume:n=>Math.round(100*(0.6*ramp(n.vol,1.5,7)+0.4*ramp(Math.abs(n.fade),2,12))),
  timing:(sd,bias)=>Math.round(100*(0.75*ramp(sd,0.018,0.11)+0.25*ramp(Math.abs(bias),0.03,0.14)))};

// Quando comincia davvero una nota in una melodia: parte la voce, oppure la voce passa dalla nota prima a questa
function noteOn(fr,prev,m,a,b,early=0.25){const F=fr.filter(f=>f.t>=a-early-0.1&&f.t<b);if(F.length<3)return null;const step=F.length>1?med(F.slice(1).map((f,i)=>f.t-F[i].t)):0.01,need=Math.max(3,Math.round(0.05/step));
  const same=prev!=null&&Math.abs(prev-m)<0.5;const on=f=>f.m!=null&&(prev==null||same?Math.abs(f.m-m)<2.5:Math.abs(f.m-m)<Math.abs(f.m-prev)&&Math.abs(f.m-m)<3.5);
  if(same){ // nota ripetuta: cerco la nuova sillaba (buco di voce o calo di volume)
    let bi=null,bv=0;for(let i=1;i<F.length;i++){if(F[i].t<a-early||F[i].t>a+0.35)continue;if(F[i].m!=null&&F[i-1].m==null){return F[i].t}
      let lo=1;for(let k=Math.max(0,i-Math.round(0.08/step));k<i;k++)lo=Math.min(lo,F[k].rms);const hi=Math.max(...F.slice(i,i+Math.max(2,Math.round(0.06/step))).map(f=>f.rms)),g=hi/(lo||1e-6);if(g>bv){bv=g;bi=F[i].t}}return bv>1.6?bi:null}
  for(let i=0;i<=F.length-need;i++){if(F[i].t<a-early)continue;let ok=true;for(let k=0;k<need;k++)if(!on(F[i+k])){ok=false;break}if(ok)return F[i].t}return null}

// ---------- Attacchi (sillabe, battiti di mani, strimpellate) ----------
// Cerco dove lo spettro cresce di colpo: funziona anche se le corde stanno ancora suonando o la sillaba è morbida ("la").
class Onset{constructor(sr,ref=0.1){this.sr=sr;this.ref=ref;const q=sr>30000?1:0;this.N=q?1024:512;this.hop=this.N>>2;this.win=new Float32Array(this.N);for(let i=0;i<this.N;i++)this.win[i]=0.5-0.5*Math.cos(2*Math.PI*i/this.N);
    this.k0=3;this.k1=Math.min(this.N/2-2,Math.round(8000*this.N/sr));this.reset()}
  reset(){this.L=[];this.fx=[];this.nf=null;this.last=-9;this.buf=new Float32Array(0);this.bt=0;this.pos=0}
  // x: campioni, t: tempo del primo. Ritorna [{t,e}] (e = forza del colpo). Decide circa 40 ms dopo il colpo.
  push(x,t){const{N,hop,win,k0,k1,sr}=this;const keep=Math.min(this.buf.length,Math.round(sr*0.12)+N),cut=this.buf.length-keep;const y=new Float32Array(keep+x.length);y.set(this.buf.subarray(cut));y.set(x,keep);this.pos=Math.max(0,this.pos-cut);this.buf=y;this.bt=t-keep/sr;const out=[];
    const re=new Float32Array(N),im=new Float32Array(N);
    while(this.pos+N<=y.length){let en=0;for(let i=0;i<N;i++){re[i]=y[this.pos+i]*win[i];im[i]=0}fft(re,im);const M=new Float32Array(k1+2);const all=[];for(let k=k0-1;k<=k1+1;k++){M[k]=Math.hypot(re[k],im[k])*4/N;en+=M[k]*M[k];if(k%6===0)all.push(M[k])}
      const q=Math.max(1e-5,med(all));this.nf=this.nf==null?Math.min(q,2e-4):q<this.nf?this.nf*0.9+q*0.1:Math.min(this.nf*1.004,0.004);
      const g=1/(3*this.nf),L=M.map(v=>Math.log10(1+v*g));let f=0,fl=0;const kl=Math.round(2800*N/sr);const P=this.L[this.L.length-2];if(P)for(let k=k0;k<=k1;k++){const d=L[k]-Math.max(P[k-1],P[k],P[k+1]);if(d>0){f+=d;if(k<=kl)fl+=d}}f=Math.max(f/(k1-k0+1),0.6*fl/(kl-k0+1));
      this.L.push(L);if(this.L.length>4)this.L.shift();this.fx.push({f,at:this.bt+(this.pos+N/2)/sr,en:Math.sqrt(en)});if(this.fx.length>40)this.fx.shift();this.pos+=hop;
      const n=this.fx.length,c=n-4;if(c<3)continue;const F=this.fx[c];let pk=true;for(let k=Math.max(0,c-3);k<n;k++)if(this.fx[k].f>F.f||(k<c&&this.fx[k].f===F.f))pk=false;if(!pk)continue;
      const base=med(this.fx.slice(0,c-2).map(z=>z.f));if(F.f<0.04+base*1.6||F.at-this.last<this.ref)continue;
      const r=this.fine(F.at);if(r.t-this.last<this.ref*0.9)continue;this.last=r.t;out.push(r)}
    return out}
  fine(at){const{sr,buf,bt}=this,B=Math.round(sr*0.0015),a=Math.max(1,Math.round((at-bt-0.05)*sr)),n=Math.floor(Math.min(buf.length-a,0.075*sr)/B),E=[];for(let k=0;k<n;k++){let e=0;for(let i=0;i<B;i++){const h=buf[a+k*B+i]-0.9*buf[a+k*B+i-1];e+=h*h}E.push(Math.sqrt(e/B))}
    const S=E.map((v,i)=>Math.max(v,E[i+1]||0,E[i+2]||0)),b=med(S.slice(0,Math.round(n*0.25))),mx=Math.max(...S);let i=S.findIndex((v,k)=>k>2&&v>b+(mx-b)*0.22);if(i<0)i=Math.round(n*0.6);
    // ultimo tratto calmo prima della salita
    return{t:bt+(a+(i+(E[i]>b+(mx-b)*0.22?0:E[i+1]>b+(mx-b)*0.22?1:2))*B)/sr,e:mx}}}

// ---------- Colpi: costanza e anticipo/ritardo ----------
function timing(hits,targets,win){const T=targets.map(t=>({t,e:null})),used=new Set(),extra=[];const pairs=[];hits.forEach((h,i)=>T.forEach((x,j)=>{const e=h-x.t;if(Math.abs(e)<=win)pairs.push([Math.abs(e),i,j,e])}));pairs.sort((a,b)=>a[0]-b[0]);
  for(const[,i,j,e]of pairs)if(!used.has(i)&&T[j].e==null){used.add(i);T[j].e=e}hits.forEach((h,i)=>{if(!used.has(i))extra.push(h)});
  const E=T.filter(x=>x.e!=null).map(x=>x.e),bias=E.length?med(E):0,sd=E.length>1?Math.sqrt(mean(E.map(e=>Math.min((e-bias)**2,0.0225)))):0;
  let tr=0;if(E.length>=6){const h=E.length>>1;tr=mean(E.slice(h))-mean(E.slice(0,h))}
  return{T,extra,n:E.length,miss:T.length-E.length,bias,sd,trend:tr}}

// ---------- Spettro ----------
function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let l=2;l<=n;l<<=1){const a=-2*Math.PI/l,wr=Math.cos(a),wi=Math.sin(a),h=l>>1;for(let i=0;i<n;i+=l){let cr=1,ci=0;for(let k=0;k<h;k++){const p=i+k,q=p+h,xr=re[q]*cr-im[q]*ci,xi=re[q]*ci+im[q]*cr;re[q]=re[p]-xr;im[q]=im[p]-xi;re[p]+=xr;im[p]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
function spec(x,from,len,n){const re=new Float32Array(n),im=new Float32Array(n);let ws=0;for(let i=0;i<len;i++){const w=0.5-0.5*Math.cos(2*Math.PI*i/(len-1));re[i]=(x[from+i]||0)*w;ws+=w}fft(re,im);const M=new Float32Array(n>>1);for(let k=0;k<M.length;k++)M[k]=2*Math.hypot(re[k],im[k])/ws;return M}

// ---------- Accordi sull'ukulele ----------
const OPEN=[67,60,64,69];
// forza della nota (fondamentale) nello spettro, con tolleranza di ±45 centesimi
function amp(M,sr,n,midi,c=45){const f=m2hz(midi),k0=Math.max(1,Math.floor(f*2**(-c/1200)*n/sr)),k1=Math.min(M.length-2,Math.ceil(f*2**(c/1200)*n/sr));let b=0;for(let k=k0;k<=k1;k++)if(M[k]>b&&M[k]>=M[k-1]&&M[k]>=M[k+1])b=M[k];return b}
// Controlla una strimpellata: frets = tasti richiesti [G,C,E,A]. Ritorna corde mancanti/sbagliate.
function strum(x,from,sr,frets,o={}){const len=Math.min(x.length-from,Math.round(sr*(o.win||0.4))),n=sr>30000?32768:16384;if(len<sr*0.12)return null;
  const M=spec(x,from,len,n),want=frets.map((f,i)=>OPEN[i]+f);let top=0;const A={};for(let m=58;m<=84;m++){A[m]=amp(M,sr,n,m);top=Math.max(top,A[m])}
  if(top<(o.min||0.0015))return{silent:true,top};
  // note che il suono contiene davvero: tolgo gli armonici di note più gravi già trovate
  const real={};for(let m=58;m<=84;m++){let v=A[m];for(const[iv,k]of[[12,0.9],[19,0.7],[24,0.6]])if(m-iv>=58&&real[m-iv])v-=real[m-iv]*k;real[m]=Math.max(0,v)}
  const rel=m=>real[m]/top,raw=m=>A[m]/top;
  const strings=want.map((m,i)=>{const dup=want.some((w,j)=>j!==i&&w===m),har=want.some((w,j)=>j!==i&&(m-w===12||m-w===19));const lv=raw(m);
    let alt=null,av=0.16;for(let f=0;f<=Math.min(12,Math.max(...frets)+2);f++){const a=OPEN[i]+f;if(a===m||want.includes(a))continue;const v=rel(a);
        // la nota estranea può venire anche da un'altra corda: la do a quella più vicina
        if(v>av){av=v;alt=f}}
    return{i,m,dup,har,lv,ok:lv>(har?0.12:0.035),alt,av}});
  const expl=m=>want.some(w=>m-w===12||m-w===19||m-w===24);const wrong=[];for(let m=58;m<=81;m++)if(!want.includes(m)&&!expl(m)&&rel(m)>0.07)wrong.push({m,v:rel(m)});
  const c=new Float32Array(12);for(let m=58;m<=84;m++)c[m%12]+=Math.sqrt(real[m]/top);let e=0;for(const v of c)e+=v*v;e=Math.sqrt(e)||1;
  const pcs=[...new Set(want.map(m=>m%12))];let sc=0;for(const p of pcs)sc+=c[p];sc/=e*Math.sqrt(pcs.length);
  const missing=strings.filter(s=>!s.ok);return{top,strings,wrong,missing,score:sc,ok:!missing.length&&!wrong.length,A:real}}

// Ritardo casse->microfono: cerca il "bip" noto nella registrazione. Ritorna secondi o null.
function lag(rec,sr,ref,maxLag){let bv=0,bi=0,tot=0,n=0;const R=Math.min(rec.length-ref.length,Math.round(maxLag*sr));for(let k=0;k<R;k++){let s=0;for(let i=0;i<ref.length;i++)s+=rec[k+i]*ref[i];s=Math.abs(s);tot+=s;n++;if(s>bv){bv=s;bi=k}}return n&&bv>8*tot/n?{lag:bi/sr,q:bv/(tot/n)}:null}
return{Pitch,Onset,retrace,note,vote,noteOn,timing,fft,spec,strum,lag,hz2m,m2hz,med,mean,sdev,clamp,ramp,OPEN}})();
if(typeof module!=='undefined')module.exports=KD;
