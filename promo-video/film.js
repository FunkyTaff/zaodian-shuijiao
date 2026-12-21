'use strict'
const mint='#8cf6d8',honey='#ffd588',cream='#fff4d8',ice='#abc5ff',salmon='#ff9a92',haze='#bbc3e3'
const shots={}
function big(str,x,y,size,fill,align='left',max=1800,lean=0){
 g.save();g.translate(x,y);g.transform(1,0,lean,1,0,0)
 text(str,0,size*.061,size,'#151329',950,align,ui,max,-size*.035)
 text(str,0,0,size,fill,950,align,ui,max,-size*.035)
 g.restore()
}
function headingMark(x,y){
 ico('MoonStar',x+21,y,43,honey,2.2)
 text('大睡理论',x+60,y,37,cream,800,'left',ui,430,2)
 line(x+244,y-14,x+244,y+15,'#8185b8',2)
 text('THE GREAT SLEEP THEORY',x+275,y+1,26,'#b2b4de',560,'left',mono,570,1.7)
}
function office(s,mode){
 room.paint(time,'office')
 let end=mode==='end'
 if(!end){
 headingMark(106,183)
 big('AI 负责卷，',99,375,151,mint,'left',850,-.055)
 let u=mode==='cover'?1:pop((s-.22)/.62)
 withA(.95+.05*u,()=>big('人负责睡。',97,574+16*(1-u),151,cream,'left',850,-.055))
 rise(mode==='cover'?2:s,()=>{g.drawImage(icon,102,741,75,75)
 text('早点睡觉',196,775,40,F,750)
 text('Windows 防熬夜锁屏工具',394,778,31,haze,480)},.62,.5,28)
 }else{
 box(0,0,1065,1080,0,grad(555,0,1065,0,['#10132b99','#10132b85','#10132b00']))
 headingMark(104,169)
 big('把更好的身体，',95,333,103,cream,'left',837,-.05)
 big('留给更强的模型。',95,478,103,honey,'left',857,-.05)
 g.drawImage(icon,100,606,73,73)
 text('早点睡觉',193,640,42,F,780);text('Windows  ·  免费开源',396,641,32,ice,580)
 rise(s,()=>{
   box(86,748,904,102,24,'#111632','#8789b4',2)
   ico('Github',140,800,48,cream)
   text('github.com/FunkyTaff/zaodian-shuijiao',188,798,34,cream,550,'left',mono,770)
   text('Releases 下载    ·    免安装 .exe 或 .zip',106,905,30,haze,520)
 },.26,.55,40)
 }
}



// Elements are keyed to integer frames, 20 frames per beat at 90 bpm.
function frameBase(name,tint=ice,example=false,darkness=.44){
 room.paint(time,'city')
 box(0,0,W,H,0,grad(0,0,0,1080,['#0a102464','#0e102afb','#11132fe0','#14143135']))
 withA(darkness,()=>box(0,0,W,H,0,'#0b0c21'))
 glow(989,469,1100,tint,.076)
 room.paint(time,'stars')
 topLine(name,tint,example)
}
function topLine(name,color,example=false){
 g.drawImage(icon,89,53,60,60)
 text('早点睡觉',164,80,30,'#f4f1fc',740)
 text(' /  Windows',299,82,25,'#a3afd0',500,'left',mono)
 if(example)text('示例记录',493,80,24,'#a5afcd',450)
 text(name,1818,80,28,color,700,'right',ui,825,2)
}
function pointer(x,y,pulse,col=cream){
 if(pulse>=0&&pulse<.52)withA(1-pulse/.52,()=>{
  const r=11+pop(pulse/.52)*61
  cir(x,y,r,null,col,4);glow(x,y,91,col,.3)
 })
 tx(x,y,1-.27*Math.exp(-(((pulse-.028)/.074)**2)),()=>{
  let p=new Path2D('M0 0 L10 55 L22 40 L34 64 L47 57 L33 34 L54 33 Z')
  g.shadowColor='#03041188';g.shadowBlur=11;g.shadowOffsetY=6;g.lineJoin='round';g.strokeStyle='#10152d';g.lineWidth=6;g.stroke(p);g.fillStyle=F;g.fill(p)
 })
}
function track(nodes,t){
 if(t<=nodes[0][0])return nodes[0].slice(1)
 for(let i=1;i<nodes.length;i++)if(t<nodes[i][0]){
  let [a,x,y]=nodes[i-1],[b,u,v]=nodes[i],p=smooth((t-a)/(b-a));return [mix(x,u,p),mix(y,v,p)-sin(p*PI)*Math.min(54,absD(x-u)/6)]
 }
 return nodes.at(-1).slice(1)
}
const absD=Math.abs
function target(key,id,x,y,w){
 const item=shots[key],p=item.points[id];return [x+w*p[0],y+w*item.h/item.w*p[1]]
}
function uiImage(id,x,y,w,rounding=16,shadow=true){
 let {img,h,w:width}=shots[id],height=h*w/width,r=rounding*w/width
 g.save()
 if(shadow){
  g.shadowBlur=42;g.shadowOffsetY=23;g.shadowColor='#05071988'
  box(x,y,w,height,r,'#0b101a')
  g.shadowColor='transparent'
 }
 g.beginPath();g.roundRect(x,y,w,height,r);g.clip();g.drawImage(img,x,y,w,height);g.restore()
 return height
}
function goalPulse(x,y,w,h,t,c,rad=24){
 withA(smooth(t/.16)*(1-smooth((t-.52)/.28)),()=>{
  g.save();g.shadowBlur=28;g.shadowColor=c+'8a';box(x,y,w,h,rad,null,c,3);g.restore()
 })
}
function key(x,y,w,label,s,iconName=''){
 let push=9*Math.exp(-((s/.107)**2)),h=74
 box(x,y,w,h+11,16,'#14162d','#777a9a',2)
 box(x,y+push,w,h,16,s>=-.1&&s<.18?'#ffd488':'#f1edf2','#fff6d6',2)
 if(iconName)ico(iconName,x+32,y+push+38,27,'#1d2241')
 mid(label,x+w/2+(iconName?17:0),y+push+37,34,'#151a35',700,mono)
}
function power(s){
 frameBase('01   /   定时电源',mint)
 const choose=s>=1.66,mins=s>=3.01,id=mins?'sixty':choose?'hibernate':'power'
 let e=pop(s/.62),z=1-.065*(1-e)+.021*smooth(s/6),w=1434*z,x=(1920-w)/2,y=337+72*(1-e)-11*smooth(s/6)
 rise(s,()=>big('AI 还要跑一小时，你要陪吗？',960,211,85,cream,'center',1650,-.03),0,.42)
 withA(e,()=>{
  uiImage(id,x,y,w)
  let [a,b]=target(id,'hibernate',x,y,w),[c,d]=target(id,'sixty',x,y,w),[m,n]=target(id,'go',x,y,w)
  const list=[[.15,1667,910],[1.25,a+23,b+11],[1.85,a+23,b+11],[2.8,c+38,d+14],[3.3,c+38,d+14],[4.64,m+76,n+18],[5.32,m+76,n+18],[5.76,m+99,n+52]]
  const [px,py]=track(list,s)
  withA(pop((s-.26)/.29)*(1-smooth((s-5.43)/.38)),()=>pointer(px,py,s-(s>4.6?5:s>2.35?3.01:1.66),mint))
 })
 // The times refer to the timer, never to completion of a build.
 let a=pop((s-2.85)/.68)
 rise(s,()=>{
   text('22:37',448,946,48,F,600,'left',mono)
   line(626,946,1274,946,'#6c7e98',3);line(626,946,626+648*a,946,mint,4)
   cir(626,946,7,mint);cir(626+648*a,946,8,mint)
   box(799,907,320,78,38,'#151833')
   mid(mins?'60 分钟':'30 分钟',959,944,38,mint,720)
   text(mins?'23:37':'23:07',1324,946,48,mins?mint:F,580,'left',mono)
 },.25)
}
function monitor(s){
 box(0,0,W,H,0,'#07090e')
 withA(.22,()=>room.paint(time,'stars'))
 glow(346,468,417,C,.16);topLine('01   /   定时电源',mint)
 rise(s,()=>big('你先睡。',120,269,119,cream,'left',705,-.035))
 rise(s,()=>{text('现在静音锁屏，',127,411,49,F,700);text('60 分钟后自动休眠。',127,494,49,mint,730)},.12)
 rise(s,()=>text('倒计时内，防止电脑提前睡眠。',128,590,33,haze,450),.25)
 // The awake monitor at right is the desktop renderer’s real scheduled-sleep state.
 withA(pop(s/.4),()=>uiImage('monitor'+Math.min(3,Math.floor(s)),767,244,1096,0,false))
 withA(pop((s-.1)/.58),()=>{box(68,939,770,9,0,'#303253');room.paint(time,'cat',106,220,1)})
}
function strokeMark(x,y,w,t,c){
 let k=pop(t/.45)
 if(k<=0)return
 g.save();g.beginPath();g.rect(x-8,y-15,w*k+10,42);g.clip()
 g.beginPath();g.moveTo(x,y+6);g.quadraticCurveTo(x+w*.38,y-4,x+w,y+4);g.strokeStyle=c;g.lineWidth=6;g.lineCap='round';g.stroke()
 g.restore()
}
function warn(s,idx){
 const j=idx
 frameBase('02   /   三段收尾提醒',honey,false,.29)
 withA(.32,()=>{box(0,0,W,H,0,grad(0,0,W,0,['#e2744169','#e2744100','#e2744100','#e2744100','#e2744169']))})
 if(j<2){
  let x=113
  rise(s,()=>text('距离锁屏还有',x,250,45,haze,580),0,.36)
  rise(s,()=>{text(j===0?'30':'10',x-12,409,214,honey,810,'left',mono);text('分钟',x+280,451,58,cream,720)},0,.52,54)
  if(!j){
   rise(s,()=>{big('先别开新坑。',105,620,79,cream,'left',602);text('当晚时间表自动锁定。',x,740,36,haze,500)},.14)
   let dx=1-pop(s/.6)
   withA(1-dx,()=>{room.paint(time,'robot',319,75+Math.round(Math.sin(time*2)*1.7));uiImage('w30',739,450+65*dx,1060,16)})
  }else{
   rise(s,()=>{big('攒点「技术顺差」',105,600,64,cream,'left',614);text('把下一轮留给明天的 AI。',111,698,36,haze,500)},.12)
   rise(s,()=>{key(112,797,144,'Ctrl',s-3.05);mid('+',293,835,35,F,500,mono);key(342,797,184,'Enter',s-3.05,'CornerDownLeft')},.45)
   const v=pop(s/.48),x=720,y=215+48*(1-v),w=1075,k=w/374
   let part=s<.68?'w10':s<3.05?'typed'+Math.min(2,Math.floor(s)):s<4?'saved':'saved4'
   withA(v,()=>{
     uiImage(part,x,y,w,16)
     if(part.startsWith('typed')){
      let str='明天让 AI 给登录页补一组测试。',n=Math.floor(str.length*sat((s-.68)/1.75))
      g.save();g.font='12px "Segoe UI","Microsoft YaHei",sans-serif'
      const width=g.measureText(str.slice(0,n)).width
      g.restore()
      let offset=30+width
      if(n<str.length)box(x+offset*k,y+72*k,(334-offset)*k,28*k,0,'#0b0d12')
      if(n<str.length||Math.cos(s*8)>0)box(x+offset*k,y+75*k,3,14*k,1,cream)
     }
     if(s>3.05){strokeMark(x+51,y+618,467,s-3.06,mint)}
   })
  }
 }else{
  const w=1204,x=(W-w)/2
  rise(s,()=>uiImage(s<1?'w5':'w51',x,181,w,23),0,.38,-67)
  big('最后五分钟。',960,529,110,cream,'center',1300,-.025)
  mid('把进度存好，手离开键盘。',960,681,48,honey,630)
  // Descent of five pixels into the breathing beat.
  for(let i=0;i<5;i++){let q=smooth((s-.13*i)/.5);box(817+i*65,818-27*sin(q*PI),26,26,3,q>.55?honey:'#51526a')}
 }
}
function breathe(s){
 box(0,0,W,H,0,'#07090e')
 withA(.27,()=>room.paint(time,'stars'))
 let f=smooth(s/4),r=150+64*f,cy=526
 topLine('03   /   全屏冷静期',ice)
 glow(960,cy,r*2.75,C,.234);glow(960,cy,280,'#56d5cc',.095)
 for(let i=0;i<6;i++){
  let k=(s*.24+i/6)%1,rr=r+144*k
  withA((1-k)*.37,()=>cir(960,cy,rr,null,C,1.5))
 }
 for(let i=0;i<56;i++){
  const angle=i/56*TAU+time*.08
  const dr=276+29*sin(angle*3+time*.5)+22*f
  let x=960+dr*cos(angle),y=cy+dr*sin(angle)
  withA(.41+.23*cos(time+i),()=>box(x,y,i%7?3:6,i%7?3:6,0,i%7?ice:cream))
 }
 cir(960,cy,r,'#101625',C+'a3',2)
 let a=TAU*s/14-PI/2
 cir(960,cy,r,null,ice,4,-PI/2,a)
 cir(960+r*cos(a),cy+r*sin(a),8,cream)
 mid('冷静期 · 神经降频 · 4-4-6 舒缓降频',960,143,34,haze,500,ui,1500,4)
 mid(s<4?'缓慢吸气':'轻柔屏息',960,501,51+f*5,F,590)
 mid((s<4?4:8)-Math.floor(s)+' 秒',960,585,33,ice,500,mono)
 mid(mmss(336-Math.floor(s)),960,880,53,cream,480,mono,450,5)
 mid('吸气 4 秒    ·    屏息 4 秒    ·    呼气 6 秒',960,971,33,haze,540)
 rise(s,()=>{text('多屏锁定',150,467,48,F,690);text('灵感随时能记。',151,556,35,haze,490);ico('Feather',180,660,48,ice);text('灵感投递箱',225,661,31,ice,520)},.3)
 rise(s,()=>{text('普通话引导',1434,467,48,F,690);text('冷静期结束，自动静音。',1434,556,34,haze,480);ico('Volume2',1460,664,39,ice)
  for(let i=0;i<32;i++){let a=4+14*(1+cos(i*1.7+s*6))*(.52+.43*sin(i*.53+time*3.2));box(1503+i*9,664-a,5,a*2+2,3,ice)}
 },.55)
}
function quiz(s){
 frameBase('03   /   清醒拷问',salmon,false,.55)
 rise(s,()=>big('还想「再跑一轮」？',960,205,89,cream,'center',1560,-.025))
 const z=1+.037*smooth(s/4.667),w=1520*z,x=960-w/2,y=342-10*smooth(s/4)
 rise(s,()=>{
  uiImage('quiz',x,y,w,23)
  let [a,b]=target('quiz','back',x,y,w)
  strokeMark(x+w*.43,y+w*.192,w*.208,s-1.14,salmon)
  const [px,py]=track([[2,1303,789],[3.48,a+53,b+19],[4.54,a+53,b+19]],s)
  withA(pop((s-2.1)/.38),()=>pointer(px,py,s-4.03,salmon))
 },.05,.44,48)
 rise(s,()=>mid('随机抽题，得亲手答。粘贴和重复灌水都不行。',960,977,36,'#e7dcf0',540),.42)
}
function five(s){
 frameBase('04   /   隐藏彩蛋',honey)
 rise(s,()=>big('左上角的月亮，连点 5 下。',960,216,86,cream,'center',1700,-.024),0,.4)
 let dx=smooth((s-.54)/.61),a=1.53+dx*1.7,x=178,y=356+108*dx,h=456-333*dx,mask=smooth((s-.29)/.24)
 let taps=[1.32,1.73,2.13,2.53,2.93],n=taps.filter(t=>t<=s).length
 // A viewport zoom centred on the title bar, with a feathered edge beyond the selected crop.
 g.save()
 box(x-3,y-3,1573,h+6,28,'#101423','#6c75a3',2)
 g.beginPath();g.roundRect(x,y,1567,h,25);g.clip()
 uiImage('home',x,y,1024*a,0,false)
 withA(mask,()=>box(x,y+38*a,1567,468,0,'#101423'))
 if(n>=2&&n<5)uiImage('signal'+n,x,y,495*a,0,false)
 withA(1-mask,()=>box(x,y+h-130,1567,130,0,grad(0,y+h-130,0,y+h,['#10142300','#101423'])))
 withA(dx,()=>{box(x,y,1567,h,0,grad(1344,0,1745,0,['#10142300','#101423']));box(x,y+156,1567,h-156,0,grad(0,y+156,0,y+315,['#10142300','#101423']))})
 g.restore()
 const [m,b]=target('home','moon',x,y,1024*a)
 const [px,py]=track([[.16,1066,684],[1.18,m+2,b+9],[3.21,m+2,b+9]],s)
 if(n>0)cir(m,b,53+4*cos(time*15),null,honey+'99',3)
 withA(pop(s/.48),()=>pointer(px,py,n?s-taps[n-1]:-1,honey))
 for(let i=0;i<5;i++){
  let v=pop((s-taps[i])/.22)
  let u=960+(i-2)*(104+29*dx),keyY=905-164*dx
  box(u-32,keyY-v*5,64,57,13,i<n?honey:'#191c36',i<n?'#ffffeb':'#565a7a',2)
  mid(String(i+1),u,keyY+28-v*5,30,i<n?'#262242':haze,650,mono)
 }
 if(n===5)withA(.2*(1-smooth((s-2.93)/.4)),()=>glow(m,b,478,honey,1))
}
function confetti(s){
 for(let i=0;i<65;i++){
  let j=i%2,q=s-.003*i,y=610-(540+(i*61)%310)*q+277*q*q
  if(y>1120||q<0)continue
  let x=(j?1690:267)+(i%5-2)*82*q+130*(j?-1:1)*q+sin(q*4+i)*14
  if((x>771&&x<1828)||(x<796&&y>200&&y<733)||(x<530&&y<127))continue
  tx(x,y,1,()=>box(-7,-3,15,7,1,[honey,ice,mint,salmon][i%4]),q*5+i)
 }
}
function egg(s,good){
 let c=good?mint:salmon
 frameBase('04   /   隐藏彩蛋',c,true,.48)
 let p=pop(s/.52),w=884+23*smooth(s/3.8),x=1354-w/2,y=548-w*440/896+(1-p)*72
 let key=good?(s<1.95?'early':'quote'):'late'
 withA(p,()=>{
  uiImage(key,x,y,w,24)
  goalPulse(x+48,y+251,w-96,94,s-.54,c,28)
  if(good){
   const [a,b]=target(key,'again',x,y,w),[u,v]=target(key,'sleep',x,y,w)
   const [px,py]=track([[.55,1829,924],[1.67,a+10,b+6],[2.37,a+10,b+6],[3.78,u+70,v+18],[4.6,u+70,v+18]],s)
   withA(pop((s-.69)/.38),()=>pointer(px,py,s-(s<3?1.95:4.14),mint))
  }
 })
 let label=good?'连续早睡 7 晚':'连续熬夜 2 晚'
 rise(s,()=>{ico(good?'Sparkles':'Flame',136,280,48,c);text(label,176,278,43,c,740)},.07)
 if(!good){
  rise(s,()=>big('高危熬夜样本',99,424,100,cream,'left',784,-.035),.11)
  rise(s,()=>text('连 AI 都在劝你快睡。',109,572,46,salmon,640),.25)
  withA(pop((s-.25)/.42),()=>{glow(404,781,234,salmon,.13);room.paint(time,'robot',102,197+roundP(2*sin(time*2)),0)})
 }else{
  rise(s,()=>big('大睡理论',98,433,105,cream,'left',774,-.026),.1)
  rise(s,()=>big('首席院士',97,583,126,honey,'left',777,-.035),.18)
  strokeMark(105,683,482,s-.48,honey)
  withA(pop((s-.09)/.46),()=>{box(86,963,735,7,0,'#474469');room.paint(time,'cat',101,225,1)})
  confetti(s)
 }
}
function ledger(s){
 frameBase('04   /   睡眠账本',mint,true,.36)
 let j=Math.min(7,Math.floor((s+.03)/.232))
 rise(s,()=>{
  big('从今晚起，早点睡。',945,210,78,cream,'center',1430,-.03)
  const w=1240,x=136,y=326
  uiImage('ledger'+j,x,y,w)
  text('早睡连击',1480,474,45,F,680)
  const bounce=Math.sin(Math.PI*sat(((s+.03)-j*.232)/.232))
  text(String(j),1481,641-13*bounce,207,mint,730,'left',mono)
  text('晚',1640,699,54,cream,660)
  for(let i=0;i<7;i++)box(1482+i*39,839,25,19,3,i<j?mint:'#424968')
 },0,.42)
}
const roundP=Math.round,sin=Math.sin,cos=Math.cos
const cuts=[
 [0,s=>office(s,'start')],
 [100,power],[280,monitor],[380,s=>warn(s,0)],[460,s=>warn(s,1)],[600,s=>warn(s,2)],
 [660,breathe],[800,quiz],[940,five],[1040,s=>egg(s,false)],[1120,ledger],[1180,s=>egg(s,true)],[1320,s=>office(s,'end')]
]
const bridge=document.createElement('canvas');bridge.width=W;bridge.height=H
const bctx=bridge.getContext('2d')
let old=-1
function draw(t){
 time=t<0?1.6:t
 if(t<0){office(2,'cover');return}
 let f=roundP(t*30),i=cuts.findLastIndex(([start])=>f>=start),local=f-cuts[i][0]
 let frames=[0,11,10,9,8,8,14,11,10,8,8,8,14][i]
 if(i&&local<frames&&old!==i){
  time=(cuts[i][0]-1)/30;cuts[i-1][1]((cuts[i][0]-1-cuts[i-1][0])/30)
  bctx.drawImage(canvas,0,0);old=i;time=t
 }
 cuts[i][1](local/30)
 if(i&&local<frames){
   const v=smooth(local/frames)
   if([1,3,7,8,10,12].includes(i)){
    // Each track of the wipe moves on its own pixel boundary.
    g.save()
    g.beginPath()
    for(let y=0;y<1080;y+=36){
     const b=(30-y/36)*5+13*cos(y/22)
     let edge=roundP(((W+270)*v-b-38)/12)*12
     g.rect(edge,y,W+205,36)
    }
    g.clip();g.drawImage(bridge,0,0);g.restore()
   }else withA(1-v,()=>tx(960,540,1+v*.043,()=>g.drawImage(bridge,-960,-540)))
 }
}
