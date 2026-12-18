// Deterministic stereo foley, generated in memory and streamed as 48 kHz PCM.
module.exports=function mixFoley(seconds){
 const sampleRate=48000,buf=new Float32Array(seconds*sampleRate*2);let seed=1919;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
 function hit(at,hz,dur,vol,pan=0,noise=0){
  let i0=Math.round(at*sampleRate),lp=0;
  for(let i=0;i<dur*sampleRate;i++){
   let t=i/sampleRate,p=Math.PI*2*hz*t,env=Math.min(1,t/(noise?.001:.009))*Math.exp(-6*t/dur)*Math.min(1,(dur-t)/.018);
   lp=lp*.72+(rnd()-.5)*.28;
   let v=vol*env*(Math.sin(p)+.22*Math.sin(p*2.009)+.1*Math.sin(p*3.01)+lp*noise);
   buf[(i+i0)*2]+=v*(1-pan);buf[(i+i0)*2+1]+=v*(1+pan)
  }
 }
 for(let i=0;i<18;i++){let s=.14+2.2*(1-(1-i/18)**1.62);hit(s,i%2?1290:950,.054,.022,.02,4)}
 for(const [start,dur,n] of [[14.85,1.62,10],[21.92,1.8,15],[36.64,2.35,24],[40.82,2.03,15]]){
  for(let i=1;i<=n;i++)hit(start+i*dur/n+rnd()*.021,330+rnd()*190,.09,.011+.009*rnd(),.11,6)
 }
 for(const t of [5.12,12.18,17.38,18.62,24.22,25.75,35.68,44.65,48.72,51.72,58.15]){
  hit(t,587.33,1.56,.022,-.12);hit(t+.133,880,.98,.013,.16)
 }
 for(const t of [14.6,32.92,43.46,50.54])hit(t,300,.125,.032,.07,4);
 return Buffer.from(buf.buffer)
}
