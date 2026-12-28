// Robot che canta e suona dentro il browser con errori noti: si inserisce al posto del microfono.
// Serve a controllare che l'app misuri davvero quello che succede.
window.ROBOT={bias:0,scoop:0,late:0,jitter:0,drift:0,vib:0,mute:null,log:[]};
(()=>{const R=window.ROBOT;let C=null,out=null;const f=m=>440*2**((m-69)/12);
 const init=()=>{if(C)return;C=new AudioContext();out=C.createMediaStreamDestination();const n=C.createBuffer(1,C.sampleRate*2,C.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()-.5)*0.001;const s=C.createBufferSource();s.buffer=n;s.loop=true;s.connect(out);s.start();
  const a=[0,1,.8,.6,.5,.35,.25,.15,.1];R.w=C.createPeriodicWave(new Float32Array(a.length),Float32Array.from(a))};
 navigator.mediaDevices.getUserMedia=async()=>{init();await C.resume();return out.stream.clone()};
 R.sing=(m,t,d,o={})=>{init();const p={...R,...o},os=C.createOscillator(),g=C.createGain();os.setPeriodicWave(R.w);t=Math.max(C.currentTime+0.01,t);const c=x=>f(m+x/100);
  const N=Math.max(2,Math.round(d*100)),cu=new Float32Array(N);for(let i=0;i<N;i++){const u=i/(N-1)*d;cu[i]=c(p.bias-p.scoop*Math.exp(-u/0.07)+p.drift*(u/d)+(p.vib?p.vib*Math.sin(34.56*u)*Math.min(1,u/.3):0))}os.frequency.setValueCurveAtTime(cu,t,d);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.12,t+0.03);g.gain.setValueAtTime(0.12,t+d-0.05);g.gain.linearRampToValueAtTime(0,t+d);os.connect(g).connect(out);os.start(t);os.stop(t+d+.01)};
 R.ta=t=>{init();const n=C.createBuffer(1,C.sampleRate*.05,C.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()-.5)*Math.exp(-i/(C.sampleRate*.008))*.5;const s=C.createBufferSource();s.buffer=n;s.connect(out);s.start(Math.max(C.currentTime,t))};
 const ks={};R.pluck=(m,t,v=.3,dec=1)=>{init();const sr=C.sampleRate;let b=ks[m];if(!b){const N=sr*2|0,P=sr/f(m)-.5,D=P|0,fr=P-D,n=D+2,L=new Float32Array(n);let lp=0;for(let i=0;i<n;i++){lp+=.5*(Math.random()*2-1-lp);L[i]=lp}b=C.createBuffer(1,N,sr);const x=b.getChannelData(0);let p=0;for(let i=0;i<N;i++){const a=L[p],q=L[(p+1)%n],r=L[(p+2)%n];x[i]=a;L[p]=.998*.5*(a*fr+q*(1-fr)+q*fr+r*(1-fr));p=(p+1)%n}ks[m]=b}
  const s=C.createBufferSource(),g=C.createGain();s.buffer=b;t=Math.max(C.currentTime+.01,t);g.gain.setValueAtTime(v,t);g.gain.setTargetAtTime(0,t+.01,dec);s.connect(g).connect(out);s.start(t)};
 R.strum=(fr,t,v=.3,mute=[])=>{[67,60,64,69].forEach((o,i)=>R.pluck(o+fr[i],t+i*.01,v,mute.includes(i)?.02:.8))};R.now=()=>{init();return C.currentTime};
 // canta o batte da solo quando l'app apre un giro
 window.__kpass=({ac,kind,N,tg})=>{if(kind==='listen'||R.quiet)return;init();const off=C.currentTime-ac.currentTime,j=()=>R.late+(Math.random()*2-1)*R.jitter*1.73;if(N)N.forEach(n=>R.sing(n.m,n.a+off+j(),Math.max(.12,(n.b-n.a)*.97)));else tg.forEach(x=>{const t=x.t+off+j();x.d?R.strum([0,0,0,3],t,x.d==='U'?.2:.3):R.ta(t)})}})();
