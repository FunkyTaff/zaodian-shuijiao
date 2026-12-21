'use strict';
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
const W=1920,H=1080,PI=Math.PI,TAU=PI*2, C='#7aa2f7', B='#a8c8ff', T='#73daca', A='#e0af68', R='#f7768e', F='#f1f5ff', M='#a4b2cc', dim='#77859f', K='#0b0d12', panel='#121620', border='#ffffff20';
const ui='Noto Sans SC, Microsoft YaHei UI, sans-serif',mono='Cascadia Mono, Microsoft YaHei UI, monospace';
let time, audit=[], scene;
const icon=new Image;icon.src='icon.png';
const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x)),pop=x=>1-(1-sat(x))**4, mix=(a,b,t)=>a+(b-a)*t, pad=n=>String(n).padStart(2,'0'),mmss=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
const withA=(alpha,fn)=>{if(alpha<=0)return;g.save();g.globalAlpha*=sat(alpha);fn();g.restore()};
function tx(x,y,scale,fn,angle=0){g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);fn();g.restore()}
function rise(s,fn,delay=0,d=.52,dy=34){let p=pop((s-delay)/d);withA(p,()=>tx(0,(1-p)*dy,1,fn))}
function text(str,x,y,sz,col=F,wt=400,align='left',font=ui,max=1910,track=0){
  g.font=wt+' '+sz+'px '+font;g.textAlign=align;g.textBaseline='middle';g.fillStyle=col;g.letterSpacing=track+'px';
  const w=g.measureText(str).width;if(w>max+.1&&window.check)audit.push([time,str,w,max]);
  g.fillText(str,x,y,max);g.letterSpacing='0px';return Math.min(w,max)
}
function mid(s,x,y,size,col=F,wt=400,font=ui,max=1900,track=0){return text(s,x,y,size,col,wt,'center',font,max,track)}
function box(x,y,w,h,r,bg,stroke,sw=1.5){g.beginPath();g.roundRect(x,y,w,h,r);if(bg){g.fillStyle=bg;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke()}}
function line(x,y,u,v,c,l=1){g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=c;g.lineWidth=l;g.stroke()}
function cir(x,y,r,bg,stroke,sw=1,a=0,b=TAU){g.beginPath();g.arc(x,y,r,a,b);if(bg){g.fillStyle=bg;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke()}}
function glow(x,y,r,c,a){let q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c);q.addColorStop(1,c+'00');withA(a,()=>box(x-r,y-r,r*2,r*2,0,q))}
function grad(x,y,x2,y2,stops){let q=g.createLinearGradient(x,y,x2,y2);stops.forEach((v,i)=>q.addColorStop(i/(stops.length-1),v));return q}
function ico(id,x,y,d,c=B,sw=1.7){
  tx(x-d/2,y-d/2,d/24,()=>{g.lineCap='round';g.lineJoin='round';g.strokeStyle=c;g.lineWidth=sw;
  for(const [type,a] of lucide[id]){let p=new Path2D(a.d||'');if(type==='circle')p.arc(+a.cx,+a.cy,+a.r,0,TAU);
  if(type==='ellipse')p.ellipse(+a.cx,+a.cy,+a.rx,+a.ry,0,0,TAU);
  if(type==='rect')p.roundRect(+a.x,+a.y,+a.width,+a.height,+a.rx||0);
  if(type==='line'){p.moveTo(+a.x1,+a.y1);p.lineTo(+a.x2,+a.y2)}
  if(type==='polyline'||type==='polygon'){let vs=a.points.split(/[ ,]+/).map(Number);for(let j=0;j<vs.length;j+=2)p.lineTo(vs[j],vs[j+1]);if(type==='polygon')p.closePath()}g.stroke(p)}})
}
