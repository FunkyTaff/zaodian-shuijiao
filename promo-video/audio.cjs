// "Sleep credit" · original 90 BPM score, written in MIDI pitches. No samples or network requests.
module.exports=function soundtrack(seconds){
 const S=48000,N=Math.round(seconds*S),mix=new Float32Array(N*2)
 const {sin,exp,cos,PI,tanh}=Math,tau=2*PI,beat=2/3
 let seed=76
 const noise=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648-1)
 function insert(sec,duration,pan,volume,osc){
   const pos=Math.round(sec*S),n=Math.min(Math.floor(S*duration),N-pos)
   const l=volume*Math.sqrt(1-pan),r=volume*Math.sqrt(1+pan)
   for(let i=0;i<n;i++){
    const a=osc(i/S,i)*Math.min(1,i/58,(n-i)/600),k=2*(pos+i)
    mix[k]+=a*l;mix[k+1]+=a*r
   }
 }
 function note(sec,n,length,vol,pan,voice='keys'){
   const w=tau*440*2**((n-69)/12)
   insert(sec,length,pan,vol,(t)=>{
    const x=t*w,e=t/length
    if(voice==='bass')return (1-exp(-t*84))*exp(-e*3.7)*(sin(x)+.44*sin(2*x)+.075*sin(3*x))
    if(voice==='bell')return (1-exp(-t*243))*exp(-e*5.8)*(sin(x)+.29*sin(x*2.003)*exp(-t*7)+.08*sin(x*4.02)*exp(-t*11))
    if(voice==='pixel')return (1-exp(-t*165))*exp(-e*4.5)*(sin(x)+.14*sin(3*x)+.055*sin(5*x)+.022*sin(7*x))
    const m=.54*exp(-t*8)*sin(x*2.01)
    return (1-exp(-t*135))*exp(-e*3.45)*(.75*sin(x+m)+.24*sin(x*1.0024)+.08*sin(2.003*x)*exp(-t*5))*(.99+.01*cos(t*31))
   })
 }
 function kick(at,v){
   insert(at,.34,0,v,t=>sin(tau*(55*t+1.44*(1-exp(-t*67))))*exp(-t*18))
 }
 function noiseHit(at,kind,v,pan=0){
   let s0=0,s1=0
   insert(at,.21,pan,v,t=>{
     const white=noise()
     s0+=.13*(white-s0);s1+=.55*(white-s1)
     return kind==='tick'?(white-s1)*exp(-70*t):((s1-s0)*.45*exp(-22*t)+sin(208*tau*t)*.34*exp(-42*t))
   })
 }
 // Dmaj9, C#m7, Bm9 and Amaj9. The breathing break drops the drums.
 const D=[38,54,57,61,64],Cs=[37,52,56,59,64],Bm=[35,50,54,57,61],A=[33,52,56,59,61]
 const Fs=[42,52,57,61,68],E=[40,52,56,59,66]
 const chords=[D,Cs,Bm,A,D,Fs,Bm,E,D,Cs,Bm,A,D,E,D,E,A,D,A]
 for(let b=0;b<chords.length;b++){
  const [fund,...notes]=chords[b],at=b*4*beat,soft=[3,8,9,12,18].includes(b)
  const v=soft?.72:1
  notes.forEach((n,i)=>note(at+i*.022,n,3.47,.067*v,(i-2)*.15))
  note(at,fund,2.01,.108*v,0,'bass')
  if(!soft){
    note(at+2.55*beat,fund+12,.96,.059,0,'bass')
    for(const i of [1,2,3])note(at+beat*2.56+i*.017,notes[i],1.49,.036,(2-i)*.21)
    kick(at,.119);kick(at+beat*2.53,.078)
    noiseHit(at+beat*1.02,'clap',.073,.1);noiseHit(at+beat*3.02,'clap',.07,.06)
    for(let e=0;e<8;e++)noiseHit(at+(e*.5+(e%2?.052:0))*beat,'tick',e%2?.026:.011,e%2?.29:-.26)
  }
 }
 const motif=[
  [0,73],[.56,76],[1,81],[2.51,78],[3.04,76],[4.57,73],
  [8,71],[9.5,73],[10,76],[11.55,71],[12,69],[13,64],
  [16,69],[17.5,73],[18.52,76],[20,73],[21,69],[23.04,68],
  [24.54,66],[25,69],[27.55,73],[28,71],[30,68],[31.48,66],
  [33,64],[34.55,69],[36.5,68],[38,64],[40,66],[42,69],[43.5,71],[44,73],[46,71],
  [52.6,71],[54.5,68],[55.6,64],
  [60,68],[62.55,71],[63.5,76],[64,73],[65.5,71],[66,69],[67.5,64],
  [68,73],[68.56,76],[69,81],[70.51,78],[71.04,76],[72,73]
 ]
 motif.forEach(([b,n],i)=>note(b*beat+.035,n,1.7,i%3===0?.066:.052,.14*sin(i*4),'bell'))
 // Score accents, switch clicks, keystrokes and five notes for the hidden moon.
 for(const t of [4.99,6.34,8.333,18.38,30.7,41.28,43.47]){
   note(t,58,.09,.048,.12,'pixel');noiseHit(t,'clap',.057,.17)
 }
 for(let j=0;j<18;j++){
  const sec=16.08+j*.097+noise()*.011
  note(sec,56+noise()*2,.077,.019,.12,'pixel');noiseHit(sec,'tick',.034,-.12)
 }
 for(let [j,n] of [62,66,69,73,76].entries()){
   let sec=(940+[40,52,64,76,88][j])/30
   note(sec,n,.95,.074,.18*j/4-.11,'pixel');note(sec+.024,n+12,.72,.022,.14,'bell');noiseHit(sec,'tick',.021)
 }
 for(let [j,n] of [62,64,66,69,71,73,76].entries())note(1120/30+.209+j*.232,n,.58,.047,.2,'pixel')
 for(let [j,n] of [69,73,76,81].entries())note(1180/30+.05+j*.087,n,1.35,.054,.1*j-.2,'bell')
 // Short cross-channel reflections, slow release on the ending.
 let peak=0
 for(let i=0;i<N;i++)for(let ch=0;ch<2;ch++){
   let k=i*2+ch
   if(i>11520)mix[k]+=.12*mix[(i-11520)*2+1-ch]
   if(i>5412)mix[k]+=.075*mix[(i-5412)*2+ch]
   let edge=Math.min(1,i/(S*.1),(N-i)/(S*1.32))
   mix[k]=tanh(mix[k]*1.32)*Math.sin(.5*PI*edge)
   peak=Math.max(peak,Math.abs(mix[k]))
 }
 if(peak>.97)throw Error('Music headroom too low '+peak)
 return Buffer.from(mix.buffer)
}
if(require.main===module)process.stdout.write(module.exports(1480/30))
