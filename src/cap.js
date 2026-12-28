// ================= Ascolto continuo: registra, legge nota e colpi con l'orologio dell'audio =================
const CAP_CODE=`class C extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0;this.t=0}
process(i){const x=i[0]&&i[0][0];if(!x)return true;if(!this.n)this.t=currentTime;this.b.set(x,this.n);this.n+=x.length;if(this.n>=1024){this.port.postMessage({t:this.t,x:this.b});this.n=0}return true}}registerProcessor('cap',C)`;
const CAP={sr:0,ring:null,w:0,tEnd:0,fr:[],pit:null,on:null,ons:[],q:[],node:null,src:null,stream:null,ready:false,next:0};
async function capNode(stream,cb){ // collega un microfono a una funzione che riceve pezzi {t,x}
  const src=ac.createMediaStreamSource(stream),z=ac.createGain();z.gain.value=0;let node;
  try{if(!ac.audioWorklet)throw 0;if(!CAP.ready){await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([CAP_CODE],{type:'text/javascript'})));CAP.ready=true}
    node=new AudioWorkletNode(ac,'cap');node.port.onmessage=e=>cb(e.data)}
  catch{node=ac.createScriptProcessor(1024,1,1);node.onaudioprocess=e=>cb({t:ac.currentTime-1024/ac.sampleRate,x:new Float32Array(e.inputBuffer.getChannelData(0))})}
  src.connect(node);node.connect(z).connect(ac.destination);return()=>{try{src.disconnect();node.disconnect();z.disconnect()}catch{}if(node.port)node.port.onmessage=null}}
async function capStart(){if(!ac||!micStream||CAP.stream===micStream)return;capStop();CAP.stream=micStream;const me=micStream,sr=ac.sampleRate;
  if(CAP.sr!==sr||!CAP.ring){CAP.sr=sr;CAP.ring=new Float32Array(Math.round(sr*60))}
  CAP.w=0;CAP.fr=[];CAP.ons=[];CAP.q=[];CAP.pit=new KD.Pitch(sr);CAP.on=new KD.Onset(sr);CAP.next=CAP.pit.size;CAP.lin=new Float32Array(CAP.pit.size+4096);
  const off=await capNode(me,capIn);if(CAP.stream!==me){off();return}CAP.off=off;wake(true)}
// lo schermo resta acceso mentre canti o suoni
let wkL=null;async function wake(on){try{if(on){if(!wkL&&navigator.wakeLock&&document.visibilityState==='visible'){const w=await navigator.wakeLock.request('screen');if(!CAP.stream){await w.release();return}wkL=w;w.addEventListener('release',()=>{if(wkL===w)wkL=null})}}else if(wkL){const w=wkL;wkL=null;await w.release()}}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&CAP.stream){wake(true);if(ac&&ac.state!=='running')ac.resume().catch(()=>{})}});
function capStop(){wake(false);if(CAP.off)CAP.off();CAP.off=null;CAP.stream=null}
function capIn({t,x}){const R=CAP.ring,N=R.length,sr=CAP.sr,n=x.length;
  for(let i=0;i<n;i++)R[(CAP.w+i)%N]=x[i];CAP.w+=n;CAP.tEnd=t+n/sr;
  const P=CAP.pit,L=CAP.lin;L.copyWithin(0,n);L.set(x,L.length-n);
  const hop=Math.round(sr*0.01);while(CAP.next<=CAP.w){const end=L.length-(CAP.w-CAP.next);if(end>=P.size){const tc=CAP.tEnd-(CAP.w-CAP.next)/sr-P.size/2/sr,r=P.read(L,end,tc);CAP.fr.push(r)}CAP.next+=hop}
  while(CAP.fr.length>6000)CAP.fr.splice(0,500);
  for(const o of CAP.on.push(x,t)){CAP.ons.push(o);CAP.q.push(o)}if(CAP.ons.length>600)CAP.ons.splice(0,200);if(CAP.q.length>200)CAP.q.splice(0,100)}
function capGet(t0,t1){const sr=CAP.sr,N=CAP.ring.length,a=Math.max(0,CAP.w-N+1,CAP.w-Math.round((CAP.tEnd-t0)*sr)),b=Math.min(CAP.w,CAP.w-Math.round((CAP.tEnd-t1)*sr)),o=new Float32Array(Math.max(0,b-a));for(let i=0;i<o.length;i++)o[i]=CAP.ring[(a+i)%N];return o}
function capFrames(t0,t1){const F=CAP.fr;let i=F.length;while(i>0&&F[i-1].t>=t0)i--;let j=F.length;while(j>i&&F[j-1].t>t1)j--;return KD.retrace(F.slice(i,j),CAP.sr)}
// Linea calma per lo schermo: mediana su ~70 ms e media morbida
let hist=[],smv=null,smJ=0,smLast=0;
function smoothMidi(){const F=CAP.fr,n=F.length;if(!hist.length){hist=[1];smv=null}if(!n||!ac||ac.currentTime-F[n-1].t>0.4)return smv=null;
  const a=[];for(let i=Math.max(0,n-8);i<n;i++)if(F[i].m!=null)a.push(F[i].m);if(a.length<4){if(a.length===0)smv=null;return smv}
  const r=KD.med(a),now=performance.now(),k=1-Math.exp(-Math.min(100,now-smLast)/65);smLast=now;if(smv==null){smJ=0;return smv=r}
  const d=r-smv;if(Math.abs(d)>1.2){if(++smJ>=2){smv=r;smJ=0}}else{smJ=0;smv+=d*k}return smv}
// Attacchi della voce o delle corde (tempo dell'orologio audio)
function getOnsets(){const q=CAP.q;CAP.q=[];return q.map(o=>o.t)}
async function onsetStart(){await capStart();return true}
function odRef(step){if(CAP.on)CAP.on.ref=Math.max(0.07,Math.min(0.2,step*0.6))}
// Misura da solo il ritardo casse -> microfono con 6 bip (senza cuffie). Ritorna secondi o null
async function autoLat(){if(!ac)return null;let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}catch{return null}
  const sr=ac.sampleRate,n=Math.round(sr*0.012),ref=new Float32Array(n);let ph=0;for(let i=0;i<n;i++){const f=1800+2600*i/n;ph+=2*Math.PI*f/sr;ref[i]=Math.sin(ph)*Math.sin(Math.PI*i/n)}
  const parts=[],off=await capNode(st,d=>parts.push({t:d.t,x:Float32Array.from(d.x)}));const b=ac.createBuffer(1,n,sr);b.copyToChannel(ref,0);const t0=ac.currentTime+0.5,T=[];
  for(let i=0;i<6;i++){const s=ac.createBufferSource(),g=ac.createGain();g.gain.value=0.8;s.buffer=b;s.connect(g).connect(ac.destination);s.start(t0+i*0.62);T.push(t0+i*0.62)}
  await new Promise(r=>setTimeout(r,(0.5+6*0.62+0.5)*1000));off();st.getTracks().forEach(t=>t.stop());if(!parts.length)return null;
  const s0=parts[0].t,all=new Float32Array(parts.length*1024);parts.forEach((p,i)=>all.set(p.x,Math.min(all.length-1024,Math.max(0,Math.round((p.t-s0)*sr)))));
  const L=[];for(const t of T){const a=Math.round((t-s0)*sr);if(a<0)continue;const seg=all.subarray(a,a+Math.round(sr*0.55));if(seg.length<n*4)continue;const r=KD.lag(seg,sr,ref,0.5);if(r)L.push(r.lag);await new Promise(r=>setTimeout(r,0))}
  if(L.length<4)return null;const m=KD.med(L),ok=L.filter(v=>Math.abs(v-m)<0.006);return ok.length>=4?KD.mean(ok):null}
