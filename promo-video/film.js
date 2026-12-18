'use strict';
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
const W=1920,H=1080,PI=Math.PI,TAU=PI*2, C='#7aa2f7', B='#a8c8ff', T='#73daca', A='#e0af68', R='#f7768e', F='#f1f5ff', M='#a4b2cc', dim='#77859f', K='#0b0d12', panel='#121620', border='#ffffff20';
const ui='"Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif',mono='"Cascadia Mono","Microsoft YaHei UI",monospace';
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
function chip(x,y,w,h,str,c=B,bg=c+'16',stroke=c+'55',sz=25,id=''){box(x,y,w,h,Math.min(h/2,16),bg,stroke);if(id)ico(id,x+33,y+h/2,sz,c);mid(str,x+w/2+(id?17:0),y+h/2,sz,c,550,ui,w-(id?62:20))}
function card(x,y,w,h,r=30,b=border,bg=panel){g.save();g.shadowBlur=52;g.shadowOffsetY=23;g.shadowColor='#00000044';box(x,y,w,h,r,bg);g.restore();box(x,y,w,h,r,null,b,2)}
function type(s,str,x,y,sz,c=F,d=1.5){let k=Math.floor(str.length*sat(s/d)),w=text(str.slice(0,k),x,y,sz,c,450);if(s<d||Math.sin(s*7)>0)box(x+w+5,y-sz*.47,3,sz,1,c)}
function star(x,y,r,col=F){tx(x,y,r,()=>{g.beginPath();g.moveTo(0,-1.3);for(let i=0;i<4;i++){g.quadraticCurveTo(.07,-.07,1.3,0);g.rotate(PI/2)}g.fillStyle=col;g.fill()})}
let seed=32;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const stars=Array.from({length:192},()=>[rnd()*W,rnd()*H,rnd()*1.7+.35,rnd()*6.28]);
function night(c=C,v=1){
 box(0,0,W,H,0,K);glow(1420+Math.sin(time*.28)*130,404,1060,c,.119*v);glow(120,1060,850,'#375492',.105*v);
 withA(v,()=>{for(const [x,y,r,k] of stars){let px=(x+time*(.85+r*.5))%W,py=y+Math.sin(time*.35+k)*4;withA(.37+.21*Math.sin(time*1.25+k*4),()=>{if(k>6.05)star(px,py,r*2.2,B);else cir(px,py,r,'#abcaff')})}})
}
// Continuous parametric wave field. Lines travel independently, like a slowly turning record.
function sea(y,c=C,opacity=1){withA(opacity,()=>{for(let i=0;i<39;i++){
 let f=i/38; g.beginPath();for(let x=-8;x<=W+12;x+=12){const v=x/W;
 let yy=y+f*183+Math.sin(v*5.5+f*2.7+time*.32)*56+Math.cos(v*8.3-f*2.3-time*.25)*36+Math.sin(v*3+f*3.2)*42;
 g.lineTo(x,yy)}g.lineWidth=i%8===0?1.55:1;g.strokeStyle=c+(i%8===0?'47':'26');g.stroke()}})}
function spark(x,y,r,c){glow(x,y,r*5,c,.35);star(x,y,r,c)}
function orbit(x,y,r,k=1,clock=false){
 tx(x,y,k,()=>{
 glow(0,0,r*1.7,C,.19);
 for(let i=0;i<3;i++)cir(0,0,r*(.91+i*.15),null,i===1?'#a8c8ff40':'#a8c8ff22',1.4);
 for(let i=0;i<120;i++){let a=i*TAU/120,b=r*1.06-6,h=i%10===0?22:i%5===0?14:7;line(Math.cos(a)*b,Math.sin(a)*b,Math.cos(a)*(b-h),Math.sin(a)*(b-h),i%10===0?'#b3cfffaa':'#91b2f553',i%10===0?2:1.4)}
 let a=time*.32-2;cir(0,0,r*1.06,null,C,3,a-.85,a);cir(r*1.06*Math.cos(a),r*1.06*Math.sin(a),6,F);glow(r*1.06*Math.cos(a),r*1.06*Math.sin(a),35,C,.68);
 if(clock)return;
 // A crescent cut from intersecting circular arcs, with a moving field of etched contour lines.
 tx(-7,3+8*Math.sin(time*.85),r/340,()=>{
 const p=new Path2D();p.moveTo(19,-235);p.bezierCurveTo(-119,-242,-247,-145,-247,-4);p.bezierCurveTo(-247,133,-143,242,-7,242);p.bezierCurveTo(93,242,184,187,222,96);p.bezierCurveTo(132,154,25,136,-32,65);p.bezierCurveTo(-113,-32,-88,-163,19,-235);p.closePath();
 g.save();g.shadowColor='#548dfc99';g.shadowBlur=58;g.fillStyle=grad(-165,-160,80,236,['#e7f6ff','#92b9ff','#4878d8','#244783']);g.fill(p);g.restore();
 g.save();g.clip(p);for(let i=0;i<65;i++){g.beginPath();for(let x=-255;x<241;x+=6)g.lineTo(x,i*6.3-95+42*Math.cos(x*.014+i*.046+time*.29)+25*Math.sin(x*.023-i*.07));g.strokeStyle='#ffffff39';g.lineWidth=1.15;g.stroke()}g.restore();
 g.strokeStyle='#d6e8ff';g.lineWidth=2;g.stroke(p);
 spark(105,-104,35+3*Math.sin(time*2),F);spark(182,-33,12,B);spark(56,-14,8,B);
 });
 tx(0,0,1,()=>{g.beginPath();g.ellipse(0,0,r*1.37,r*.25,0,.12,3.18);g.strokeStyle=grad(-r,0,r,0,['#7199ff33','#d4e6ff','#8eaffb66']);g.lineWidth=2;g.stroke();let t=1.47+.78*Math.cos(time*.49);spark(r*1.37*Math.cos(t),r*.25*Math.sin(t),9,'#edf8ff')},-.38)
 })
}
function brand(x=104,y=88){g.drawImage(icon,x,y-29,58,58);text('早点睡觉',x+77,y,30,F,650)}
function label(s,x,y,c=C,id=''){if(id){ico(id,x+17,y,32,c);x+=52}text(s,x,y,25,c,550,'left',mono,1700,2)}
function head(s,topic,eyebrow,one,two,lines,c=B,sz=76){
 brand();text(topic,1810,88,23,M,450,'right',mono,810,2);
 const x=112;rise(s,()=>label(eyebrow,x,287,c));
 rise(s,()=>text(one,x,395,sz,F,700),.055);rise(s,()=>text(two,x,500,sz,c,700),.14);
 lines.forEach((v,i)=>rise(s,()=>text(v,x,630+i*59,34,'#bbc7da',400),.24+i*.08));
}
function hero(s,mode){
 night(C,1);sea(900,C,1);let cover=mode==='cover',end=mode==='end';
 orbit(1430,510,331,(cover?1:.95+.055*pop(s/1.2)+.008*Math.sin(time)),false);
 let x=117;const show=(f,d)=>cover?f():rise(s,f,d,.65);
 show(()=>{g.drawImage(icon,x,193,85,85);label('WINDOWS   /   v1.1.1',x+111,237,B)},0);
 show(()=>text('早点睡觉',x-9,416,157,F,700,'left',ui,910,3),.05);
 show(()=>text(end?'今晚，就到这里。':cover?'再跑一轮就睡？':'给深夜写代码的你，一次体面的收尾。',x,584,end?68:cover?72:46,B,600),.17);
 if(end){
 show(()=>{ico('Github',x+24,737,49,F);text('github.com/FunkyTaff/zaodian-shuijiao',x+68,737,38,F,550,'left',mono)},.34);
 show(()=>{text('免费开源   /   Releases 下载   /   免安装 .exe  或  .zip',x,823,33,'#c0cfe5',500);text('无需管理员权限  ·  不修改注册表',x,883,27,M)},.45);
 }else show(()=>{line(x,707,x+57,707,C,4);text('Windows 防熬夜锁屏工具    ·    免费开源',x+80,707,34,'#c3d0e4',500)},.3)
}
function opening(s){
 night();sea(882,C,.82);
 let p=smooth((s-.48)/2.12),n=(23*60+48+Math.floor(209*p))%1440;
 orbit(1400,505,339,1,true);let angle=p*3.55*TAU-PI/2;
 cir(1400,505,313,null,grad(1400,180,1400,820,[B,R]),4,angle-1.25,angle);spark(1400+313*Math.cos(angle),505+313*Math.sin(angle),11,F);
 mid(mmss(n),1400,505,159,p>.89?'#ffacb9':F,450,mono);mid('LOCAL TIME',1400,640,22,M,500,mono,600,6);
 let a=smooth((s-2.13)/.46);
 withA(1-a,()=>tx(0,-a*55,1,()=>{label('AI  CODING    /    深夜',117,295,B,'Terminal');text('再跑一轮',108,442,119,F,700);let w=text('就睡。',108,597,119,B,700);if(Math.cos(s*9)>-.45)box(110+w-28,554,8,102,2,C);text('›  npm run build',119,764,35,M,450,'left',mono);for(let i=0;i<8;i++)box(482+i*23,750,15,31,3,i<=Math.floor(s*6)%9?C:'#283044')}));
 withA(a,()=>tx(0,46*(1-a),1,()=>{label('AI  CODING    /    又一个凌晨',117,301,R,'Clock');text('AI 还在跑。',109,450,101,F,700);text('你还撑得住吗？',109,597,101,'#ff9cb0',700);text('连熬几晚，身体先扛不住了。',118,758,40,M)}))
}


function schedule(s){
 night();sea(920,C,.6);
 head(s,'01   /   WIND DOWN','今晚作息    ·    工作日夜','先定几点睡，','倒推何时锁屏。',['默认提前 1 小时锁屏。','想 23:30 睡，就在 22:30 收工。'],B,74);
 rise(s,()=>{let x=825,y=240;card(x,y,970,574,33,'#93b6ff33');
 ico('Moon',x+60,y+65,37,C);text('今晚作息（工作日夜）',x+100,y+66,31,F,600);
 text('目标入睡 23:30    缓冲 60 分钟',x+917,y+66,25,M,400,'right');
 line(x+45,y+124,x+925,y+124,border,2);
 text('倒推关电脑时间',x+49,y+197,29,M);text('距离锁屏冷静期还有',x+528,y+197,29,M);
 let v=Math.round(1410-60*pop((s-.48)/1.35));
 text(mmss(v),x+44,y+285,90,B,600,'left',mono);
 text('00:30:'+pad(4-Math.floor(s)),x+524,y+285,69,F,500,'left',mono);
 line(x+477,y+179,x+477,y+343,border,2);
 chip(x+49,y+384,870,79,'现在就睡（进入 5 分钟冷静期）',K,C,null,32,'Moon');
 text('今晚一次性临时调整目标入睡时间（进入 30 分钟预警前有效）',x+50,y+518,24,M)
 },.08,.66,58)
}
function editor(s){
 let x=804,y=190,w=995,h=705;
 card(x,y,w,h,25,'#8199bf48','#0e121b');g.save();g.beginPath();g.roundRect(x,y,w,h,25);g.clip();
 withA(.74,()=>{box(x,y,w,75,0,'#1b2130');ico('CodeXml',x+48,y+37,35,B);text('render.ts',x+92,y+38,26,F,500,'left',mono);ico('X',x+288,y+37,20,dim);line(x+15,y+74,x+319,y+74,C,3);
 for(let i=0;i<3;i++)ico(['Minus','Square','X'][i],x+w-159+i*61,y+37,21,M);
 let lines=['import { render } from "./scene"','','async function build() {','  const frames = await render({','    width: 1920, height: 1080,','    fps: 30,','    format: "mp4"','  })','','  return frames','}','','await build()'];
 lines.forEach((v,i)=>{let yy=y+123+i*42-16*s; if(yy<y+96)return;text(pad(i+1),x+42,yy,22,dim,400,'left',mono);
 let cx=x+115;for(let k of v.split(/(async|const|from|return|import|function|await|"[^"]+"|[0-9]+|render|build)/g))cx+=text(k,cx,yy,26,/^(async|const|from|return|import|function|await)$/.test(k)?'#d191e7':/^("|\d)/.test(k)?T:/^(render|build)$/.test(k)?B:'#bdc9e3',400,'left',mono)});
 box(x,y+h-108,w,108,0,'#121925');line(x,y+h-108,x+w,y+h-108,border);text('TERMINAL     OUTPUT',x+51,y+h-78,19,M,500,'left',mono);text('›  npm run build',x+51,y+h-34,23,T,500,'left',mono);if(Math.cos(s*9)>0)box(x+290,y+h-45,4,24,1,T)
 });box(x,y,w,h,0,'#0b0d123c');
 let edge=grad(x,y,x,y+h,[A+'38',A+'05',A+'04',A+'09',A+'32']);box(x,y,w,h,0,edge);box(x,y,w,h,0,grad(x,y,x+w,y,[A+'27',A+'05',A+'04',A+'02',A+'27']));g.restore()
}
function warnings(s){
 night(A,.74);sea(944,A,.42);brand();text('01   /   WIND DOWN',1810,88,23,M,450,'right',mono,810,2);editor(s);
 let marks=[0,2.5,6.5],idx=s<2.5?0:s<6.5?1:2, u=s-marks[idx];
 const tf=['30','10','05'],xs=[115,301,487];
 line(144,282,660,282,'#ffffff27',2);
 for(let j=0;j<3;j++){let x=xs[j],sel=j===idx;box(x,252,160,60,30,sel?'#352a1f':'#141822',sel?A:border);mid(tf[j]+' min',x+80,282,29,sel?'#ffc878':M,sel?600:400,mono)}
 const desc=[['别再开新坑。','屏幕边缘泛起暖光。','当晚时间表自动锁定。'],['灵感先存下。','在右下角写下明天的思路。','Ctrl + Enter  直接存盘。'],['最后五分钟。','顶栏按秒倒数。','保存进度，准备离开。']][idx];
 rise(u,()=>text(desc[0],107,461,83,'#ffca82',700),0,.38);rise(u,()=>{text(desc[1],114,611,38,F,500);text(desc[2],114,681,38,M)},.08,.43);
 if(idx===0)rise(u,()=>{let x=842,y=652;card(x,y,923,202,30,A+'66');box(x+31,y+49,95,95,26,A+'1f');ico('Moon',x+78,y+97,43,A);text('距离关电脑还有 30 分钟',x+160,y+66,33,'#fcd578',600);text('停止开新坑，开始规划手头这一轮的收尾节奏。',x+160,y+133,30,F);ico('X',x+868,y+55,27,dim)},0,.6,64);
 if(idx===1)rise(u,()=>{let x=878,y=370;card(x,y,878,488,32,A+'70');ico('Feather',x+53,y+57,34,A);text('收尾提醒 · 剩余 '+mmss(600-Math.floor(u)),x+86,y+56,32,'#ffda87',600);ico('X',x+825,y+53,26,dim);text('保存当前进度，把脑子里没跑完的灵感先封存给明天的自己：',x+38,y+128,26,'#d2daeb');
 box(x+37,y+177,805,170,19,K,A+'80');if(u<2.88)type(u-.35,'明早先试试新的转场。',x+63,y+234,35,F,1.62);else text('写下明早第一条 Prompt 或待续思路…',x+63,y+234,30,dim);
 text(u>=2.88?'已安全写入本地 Markdown 灵感箱':'同步写入 inspirations/',x+38,y+411,25,T);
 chip(x+617,y+375,223,73,'封存灵感',K,u>=2.88?'#867044':'#fabe55',null,29,'Send');
 },0,.6,71);
 if(idx===2)rise(u,()=>{let x=808,y=207;card(x,y,986,115,58,A+'80','#141722');ico('Clock',x+57,y+56,39,A);text('最后收尾保存 · 即将进入 5 分钟冷静期',x+102,y+56,34,F,500);box(x+755,y+22,206,71,36,A+'22');mid(mmss(300-Math.floor(u)),x+858,y+57,46,'#ffda86',650,mono)},0,.54,-86)
}
function vol(x,y,pct){box(x,y,319,64,25,'#ffffff08',border);ico(pct?'Volume2':'VolumeX',x+39,y+32,30,pct?C:R);box(x+74,y+28,143,8,4,'#303644');box(x+74,y+28,143*pct/100,8,4,C);cir(x+74+143*pct/100,y+32,10,C,K,3);mid(pct?pct+'%':'静音',x+264,y+32,23,F,500)}
function lockTop(s,mute=false){
 box(0,0,W,H,0,'#07090e');glow(960,450,900,C,.072);box(72,52,66,66,20,'#ffffff08',border);ico('Moon',105,85,34,C);
 text('早点睡觉',160,68,27,F,600);chip(297,47,192,43,'平衡锁护已开启',M,'#ffffff08',border,21);
 text('当前时间  '+(mute?'22:48':'22:'+pad(s<4.5?30:31)),160,109,22,dim);
 vol(1530,55,mute?0:35);
 text('Ctrl+Alt+Del 始终保留系统兜底  ·  物理音量键照常生效',73,1024,21,dim);
 if(s>=4.5||mute)chip(74,899,265,72,'灵感投递箱',B,'#131a28','#7aa2f74d',28,'Feather')
}
function unload(s){
 lockTop(s);rise(s,()=>{mid('到点，多屏一起锁住。',960,219,70,F,670);mid('平衡模式拦截 Win 和 Alt + Tab  ·  冷静期默认 5 分钟，长引导自动延长',960,314,34,M)},0,.55);
 rise(s,()=>{let x=351,y=401;card(x,y,1218,484,34,'#bcd4ff30','#10141f');chip(x+44,y+38,352,53,'冷静期 · 阶段一：思维卸载',B,C+'14',C+'55',25);text('本阶段剩余 '+mmss(60-Math.floor(s))+'  ·  总剩余 '+mmss(396-Math.floor(s)),x+1171,y+65,23,M,400,'right');
 text('把脑子里还在打转的点子倒出来',x+43,y+157,40,F,600);
 box(x+46,y+220,1126,125,17,K,C+'78');if(s<3.22)type(s-.92,'先把片头的时钟，变成一弯月亮。',x+76,y+279,34,F,1.8);else text('写下下一条 Prompt、想调的参数或突发灵感…',x+76,y+279,31,dim);
 text(s<3.22?'投递后立刻落盘保存':'今晚已安全投递 1 条灵感',x+44,y+410,25,T);chip(x+585,y+376,348,68,'已清空，进入呼吸引导',F,'#ffffff09',border,26);chip(x+957,y+376,214,68,'投递灵感',K,s<3.22?C:'#405a90',null,26,'Send')
 },.1,.59,50);rise(s,()=>mid('自动保存到本地   inspirations/YYYY-MM-DD.md',960,945,26,B,450,mono),.42)
}
function breathe(s){
 lockTop(4.5+s);const u=smooth(s/4),r=159+62*u;
 mid('冷静期  ·  神经降频  ·  4-4-6 舒缓降频',960,181,29,M,500,ui,1300,3);
 glow(960,487,r*2.1,C,.23);
 for(let i=0;i<4;i++){let k=(s*.18+i*.25)%1;withA((1-k)*.36,()=>cir(960,487,r+100*k,null,C,1.5))}
 cir(960,487,r,'#101625e9',C+'90',2.3);let a=-PI*.5+TAU*(s/14);cir(960,487,r,null,'#b3d6ffdf',3,-PI*.5,a);spark(960+Math.cos(a)*r,487+Math.sin(a)*r,8,F);
 mid(s<4?'缓慢吸气':'轻柔屏息',960,466,49+u*4,F,500);mid((s<4?4:8)-Math.floor(s)+' 秒',960,550,33,B,500,mono);
 mid(mmss(336-Math.floor(s)),960,790,56,F,350,mono,500,5);
 rise(s,()=>mid('吸气 4 秒    ·    屏息 4 秒    ·    呼气 6 秒',960,878,34,'#d7e5ff',500),.12);
 rise(s,()=>mid('UCLA 普通话正念引导  +  萨蒂钢琴    /    长音频会完整播完',960,950,27,M),.28);
}
function power(s){
 night(C,.6);sea(908,C,.65);
 head(s,'02   /   POWER','定时电源    ·    任务护航','AI 继续跑，','你先睡。',['倒计时内防止电脑提前睡眠。','时间一到，执行选定的操作。'],B,84);
 rise(s,()=>{let x=780,y=304;card(x,y,1023,456,32,'#8eacdd4d','#10141f');ico('Timer',x+54,y+62,34,C);text('后台还有未跑完的任务？定时电源动作',x+87,y+61,26,F,500);
 for(let i=0;i<3;i++)chip(x+650+i*111,y+34,101,55,['睡眠','休眠','关机'][i],i===0?B:M,i===0?C+'30':'#090d15',i===0?C+'70':border,25);
 text('立刻静音锁屏，预计 '+(s>1.4?'23:37':'23:07')+' 自动睡眠（低功耗待机，明天秒醒保留全部窗口）。',x+40,y+151,24,M);
 [15,30,60,90].forEach((n,i)=>{let hit=n===(s>1.4?60:30);chip(x+40+i*187,y+218,167,72,n+' 分钟',hit?B:F,hit?C+'25':'#080a10',hit?C:border,27)});
 chip(x+790,y+218,190,72,(s>1.4?'60':'30')+'    分钟',M,'#080a10',border,27);chip(x+40,y+337,941,76,'静音锁屏，到点睡眠',K,C,null,30,'Timer');
 },.06);
 rise(s,()=>{vol(1483,154,Math.round(35*(1-smooth((s-.74)/.53))));text('双向同步 Windows 音量  ·  冷静期结束自动静音',1444,186,26,M,500,'right')},.19)
}
function questions(s){
 night(R,.9);sea(944,R,.48);head(s,'03   /   REALITY CHECK','申请退出    ·    清醒拷问','还想继续？','先回答自己。',['随机抽题，逐题亲手写。','禁粘贴，也不接受重复灌水。'],'#ff9bb0',79);
 const x=777,y=189,w=1030;
 rise(s,()=>{box(x,y,w,132,26,'#29181f',R+'5e');ico('Flame',x+47,y+42,30,R);text('现实状态提示',x+74,y+43,26,'#ff9fb2',650);
 text('连续熬夜',x+37,y+94,26,F);text('3 晚',x+156,y+94,29,'#ff97ad',650);
 text('今晚已贪睡',x+308,y+94,26,F);text('0 次（透支 0 分钟）',x+457,y+94,26,A,600);
 text('本周累计透支',x+706,y+94,26,F);text('75 分钟',x+882,y+94,26,A,600);
 text('示例记录',x+w-36,y+42,21,M,400,'right')},.04);
 rise(s,()=>{card(x,y+152,w,526,30,border,'#10141f');text('清醒拷问',x+40,y+215,39,F,600);chip(x+778,y+189,210,57,'算了，回去睡觉',M,'#ffffff05',border,23);
 text('必须逐题亲手输入回答（每题至少 20 个有效字，已禁用复制粘贴与重复灌水）。',x+41,y+290,23,M);
 box(x+39,y+341,w-78,293,21,'#090c12',border);
 const a='因为我总是舍不得停手今晚只想保住刚跑完的测试结果',p=sat((s-1.14)/2.35),cnt=Math.floor(a.length*p);
 text('1.',x+68,y+406,32,C,500,'left',mono);text('今天白天清醒时的自己，为什么特意把这道锁装在电脑上？',x+115,y+406,28,F,500);text('你现在正在替谁辩护？',x+115,y+455,28,F,500);
 text(cnt+'/20 字',x+958,y+458,24,cnt>=20?T:dim,450,'right',mono);
 box(x+71,y+504,895,98,17,'#0f131c',C+'68');type(s-1.14,a,x+99,y+553,28,'#cbd8f4',2.35)
 },.16)
}
const promise='只保存这轮测试结果，然后关电脑';
function snooze(s){
 night(A,.95);sea(920,A,.55);head(s,'03   /   ONE LAST THING','阶梯贪睡    ·    限时解锁','再给十分钟，','只做一件事。',['第 2 阶，答完再冷静 30 秒。','第 3 阶，等待加到 60 秒。'],'#ffce87',77);
 rise(s,()=>{let x=790,y=194;card(x,y,1018,695,38,border,'#10141f');
 chip(x+50,y+47,532,55,'第 1 阶贪睡续命（不提供整晚放行）','#ffda94',A+'15',A+'60',25,'Sparkles');
 text('设定下一次锁屏倒计时与唯一收尾目标',x+49,y+168,41,F,600);
 text('选择本次续命时长',x+50,y+254,26,M);
 [10,15,20].forEach((n,i)=>{chip(x+50+i*311,y+295,290,90,n+' 分钟',!i?'#ffdc97':F,!i?A+'26':'#090c12',!i?A:border,34)});
 text('写下本次唯一收尾承诺（到期再次锁屏时将首屏追问）',x+50,y+445,26,M);
 box(x+50,y+482,912,80,18,'#090c12',A+'99');type(s-.82,promise,x+72,y+522,32,F,2.03);
 chip(x+50,y+600,289,63,'放弃续命，现在就睡',M,'#ffffff08',border,25);chip(x+636,y+600,327,63,'确认并解锁 10 分钟',K,'#ffca65',null,26);
 if(s>2.93)withA(1-smooth((s-3.42)/.8),()=>{let k=pop((s-2.93)/.52);tx(1700-77*k,975-139*k,1,()=>{g.fillStyle=F;g.strokeStyle=K;g.lineWidth=3;let p=new Path2D('M0 0L6 42L16 31L26 49L35 44L25 26L40 25Z');g.fill(p);g.stroke(p);if(s>=3.46)cir(0,0,66*pop((s-3.46)/.56),null,F,3)})});
 },.06)
}
function replay(s){
 lockTop(6,true);
 rise(s,()=>{chip(619,185,682,66,'今晚第 1 次贪睡到期 · 累计透支 10 分钟','#ffd290',A+'14',A+'67',28,'TriangleAlert');
 mid('时间到了。十几分钟前你亲手写下只做这一件事：',960,330,37,M,450);
 box(380,405,1160,152,33,'#141722',A+'6f',2);mid('“'+promise+'”',960,481,51,'#ffe2aa',550)},0,.48);
 rise(s,()=>{mid('做完了吗？',960,668,83,F,700);mid('别顺手再开新坑了。',960,765,36,M)},.36,.55,44);
 rise(s,()=>chip(608,849,704,86,'做完了，立刻静音睡眠去睡',K,T,null,33,'Power'),.6)
}
function day(s){
 night(T,.85);sea(940,T,.55);head(s,'04   /   TAKE A BREAK','白天中场休整    ·    默认每 30 分钟','白天，也记得','离开屏幕。',['两次 30 秒短休，一次 5 分钟长休。','睡前 90 分钟，自动停催喝水。'],T,76);
 let p=pop((s-.89)/.65),q=smooth((s-2.93)/.42),x=841,y=208;
 withA(1-q,()=>{let w=mix(625,953,p),h=mix(96,491,p),l=x+953-w,b=y+577-h;
 card(l,b,w,h,48-p*19,C+'57','#121620');ico('Eye',l+62,b+50,39,C);
 text(p<.42?'短休护眼（30 秒）':'短休息 · 不打断心流 30 秒',l+103,b+50,31,B,600);
 withA(1-pop(p/.36),()=>text('停手自动展开',x+906,b+49,24,M,450,'right'));
 withA(smooth((p-.90)/.10),()=>{g.beginPath();g.roundRect(l,b,w,h,28);g.clip();ico('X',x+899,b+51,28,M);text('周期第 1/3 轮',l+104,b+105,25,M);
 ico('Eye',l+62,b+191,34,B);text('抬头远眺窗外或闭眼 20 秒，眨眼放松睫状肌',l+103,b+192,31,F);
 ico('Droplets',l+62,b+277,34,T);text('顺手喝几口水（今日 3/8 杯）',l+103,b+278,31,F);chip(l+701,b+245,195,62,'+1 杯',T,T+'19',T+'52',29);
 chip(l+48,b+367,637,78,'现在休整（30 秒）',K,C,null,32);chip(l+707,b+367,191,78,'暂不休',M,'#ffffff08',border,28)
 })});
 withA(q,()=>tx(0,42*(1-q),1,()=>{card(x,y,953,660,32,'#98bbfc38','#0c1019');glow(x+476,y+294,390,C,.1);
 chip(x+288,y+51,377,58,'短休息 · 第 1/3 轮',B,C+'12',C+'65',28,'Eye');
 mid('把视线从屏幕移开，远眺窗外 20 秒',x+477,y+185,38,F,600);mid(mmss(30-Math.floor(s-3)),x+477,y+311,102,B,450,mono);
 ['远眺护眼','沉肩抬头','顺手喝水'].forEach((v,i)=>{let a=x+177+i*300;ico(['Eye','PersonStanding','Droplets'][i],a,y+427,45,i===2?T:B);mid(v,a,y+481,28,F,550)});
 chip(x+64,y+549,391,66,s<4.22?'顺手喝了一杯（+1）':'已记录喝水（4 杯）',T,T+'19',T+'48',26);chip(x+482,y+549,410,66,'提前结束，回到工作（Esc）',M,'#ffffff07',border,25)
 }));
 rise(s,()=>text(s<3.15?'停手后，提醒自动展开。':'多屏休整，随时按 Esc 返回。',115,818,33,T,550),.25)
}
function ledger(s){
 night(T,.75);sea(946,T,.56);head(s,'05   /   SLEEP LOG','睡眠账本    ·    月度打卡日历','没开软件，','也会记缺卡。',['缺卡可以诚实补录。','自动结算的记录不能改。'],T,77);
 let x=786,y=163,w=1021;
 rise(s,()=>{card(x,y,w,764,33,border,panel);ico('CalendarDays',x+57,y+61,36,T);text('月度打卡日历 · 2026 年 11 月',x+98,y+61,34,F,600);text('示例记录',x+823,y+61,22,M,450,'right');ico('ChevronLeft',x+889,y+61,29,M);ico('ChevronRight',x+951,y+61,29,M);
 let days='001000320001002011002300001022',colors=[T,A,R,'#94a3b8'];
 for(let i=0;i<7;i++)mid('日一二三四五六'[i],x+110+134*i,y+137,24,M);
 for(let i=0;i<30;i++){let a=x+48+134*(i%7),b=y+174+96*Math.floor(i/7),k=+days[i],c=colors[k],p=pop((s-.22-.049*i)/.46);
 box(a,b,122,83,15,'#0d1018',border);withA(p,()=>{g.save();if(k===3)g.setLineDash([6,6]);box(a,b,122,83,15,c+(k===3?'11':'32'),c+(k===3?'a8':'66'),2);g.restore();
 mid(i+1,a+61,b+26,26,F,500,mono);mid(['早睡','延1','延2','缺卡'][k],a+61,b+60,19,c,500)});
 if(i===21&&s>2.05)withA(pop((s-2.05)/.45),()=>box(a-3,b-3,128,89,17,null,B,3))}
 ['完美早睡','及时收手','熬夜透支','未打卡（缺卡）'].forEach((v,i)=>{let a=x+49+i*221;g.save();if(i===3)g.setLineDash([5,4]);box(a,y+684,24,24,6,colors[i]+'3d',colors[i],1.6);g.restore();text(v,a+40,y+697,24,F)});
 },.06);
 rise(s,()=>{ico('Check',133,821,34,T);text('当晚没开电脑，确实早睡了',167,821,31,T,500)},2.18)
}
const scenes=[[0,opening],[5,s=>hero(s,'intro')],[8.5,schedule],[12,warnings],[21,screens],[25.5,breathe],[31.5,power],[35.5,questions],[40,snooze],[44.5,replay],[47.5,day],[53,ledger],[58,s=>hero(s,'end')]];
const outgoing=document.createElement('canvas');outgoing.width=W;outgoing.height=H;
const buffer=outgoing.getContext('2d');let previous=-1;
// A short push-in on the paired monitors establishes the fullscreen transition.
const monitor=document.createElement('canvas');monitor.width=W;monitor.height=H;
const mctx=monitor.getContext('2d');
function screens(s){
 unload(s);if(s>=1.38)return;
 mctx.drawImage(canvas,0,0);
 const p=smooth((s-.64)/.74),z=mix(.58,1,p),x=mix(83,0,p),y=(H-H*z)/2;
 night(C,.75);sea(930,C,.72);
 const sw=W*z,sh=H*z;
 for(const [l,w] of [[x,sw],[x+sw+52,sw*.55]]){
 box(l-10,y-10,w+20,sh+20,16,'#1a2232','#586987',2);
 box(l+w/2-28,y+sh+11,56,54,0,'#283040');box(l+w/2-114,y+sh+62,228,9,5,'#475572')
 }
 g.drawImage(monitor,x,y,sw,sh);
 let cx=x+sw*1.275+52;
 box(x+sw+52,y,sw*.55,sh,0,'#07090e');glow(cx,540,200,C,.13);
 mid('22:30',cx,515,65,F,350,mono);mid('早点睡觉 · 静息锁屏',cx,588,24,M,450,ui,500,3)
}
function draw(t){
 time=t<0?6.8:t;if(t<0){hero(1,'cover');return}
 let n=scenes.findLastIndex(v=>v[0]<=t),s=t-scenes[n][0];let d=n===5?.48:.30;
 if(n>0&&s<d&&previous!==n){
  time=scenes[n][0]-1/30;scenes[n-1][1](time-scenes[n-1][0]);buffer.drawImage(canvas,0,0);previous=n;time=t
 }
 const zoom=[2,3,6,7,8,10,11].includes(n)?1+.018*smooth(s/(scenes[n+1][0]-scenes[n][0])):1;
 tx(960,540,zoom,()=>tx(-960,-540,1,()=>scenes[n][1](s)));
 if(n>0&&s<d){let k=smooth(s/d);withA(1-k,()=>tx(960,540,1+.032*k,()=>g.drawImage(outgoing,-960,-540)))}
}

