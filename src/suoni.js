// ================= Suoni guida: nota calda (si sente anche dal telefono) e corde di ukulele =================
let toneW=null,ksC={};
function guideTone(m,at,dur,vol,dest){if(!ac)return;if(!toneW||toneW.c!==ac){const a=[0,1,.55,.42,.28,.2,.12,.08,.05];toneW={c:ac,w:ac.createPeriodicWave(new Float32Array(a.length),Float32Array.from(a))}}
  const o=ac.createOscillator(),g=ac.createGain(),v=vol*1.15,k=Math.min(0.03,dur*0.25);o.setPeriodicWave(toneW.w);o.frequency.value=midiToHz(m);
  g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+k);g.gain.linearRampToValueAtTime(v*0.8,Math.max(at+k+0.005,at+dur-0.08));g.gain.linearRampToValueAtTime(0,at+dur);o.connect(g).connect(dest||ac.destination);o.start(at);o.stop(at+dur+0.02)}
function playTone(m,dur=1.3){if(ac)guideTone(m,ac.currentTime+0.01,dur,0.32)}
// corda pizzicata (Karplus-Strong), calcolata una volta per nota
function ksBuf(m){if(ksC[m]&&ksC[m].sampleRate===ac.sampleRate)return ksC[m];const sr=ac.sampleRate,N=Math.round(sr*1.8),b=ac.createBuffer(1,N,sr),x=b.getChannelData(0),P=sr/midiToHz(m)-0.5,D=Math.floor(P),fr=P-D,L=new Float32Array(D+2);let lp=0;
  for(let i=0;i<D+2;i++){const r=Math.random()*2-1;lp+=0.45*(r-lp);L[i]=lp}let p=0,pk=0;const dc=0.5**(1/(midiToHz(m)*0.45)),n=D+2;
  for(let i=0;i<N;i++){const a=L[p],b1=L[(p+1)%n],c=L[(p+2)%n];x[i]=a;const y1=a*fr+b1*(1-fr),y2=b1*fr+c*(1-fr);L[p]=0;L[(p)%n]=dc*0.5*(y1+y2);p=(p+1)%n;pk=Math.max(pk,Math.abs(a))}
  for(let i=0;i<N;i++)x[i]*=(1/pk)*Math.min(1,(N-i)/2000);return ksC[m]=b}
function pluck(m,at,vol,dest){const s=ac.createBufferSource(),g=ac.createGain();s.buffer=ksBuf(m);g.gain.value=vol;s.connect(g).connect(dest||ac.destination);s.start(at)}
