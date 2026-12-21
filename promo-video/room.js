// Original pixel set. The 480 × 270 plane is drawn independently of the HD type and UI.
'use strict'
const room=(()=>{
const surface=document.createElement('canvas')
surface.width=480;surface.height=270
const p=surface.getContext('2d',{alpha:true}),dark='#14132d',shadow='#201b3d'
p.imageSmoothingEnabled=false
const round=Math.round,{sin,cos,abs,PI}=Math
let now=0,seed=0
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
function rect(x,y,w,h,c){p.fillStyle=c;p.fillRect(round(x),round(y),round(w),round(h))}
function dot(x,y,c,w=1){rect(x,y,w,w,c)}
function bar(x,y,u,v,c,w=1){
 x=round(x);y=round(y);u=round(u);v=round(v)
 const dx=u-x,dy=v-y,n=Math.max(abs(dx),abs(dy),1)
 for(let i=0;i<=n;i++)dot(x+i*dx/n,y+i*dy/n,c,w)
}
function path(coords,c,w=1){for(let i=2;i<coords.length;i+=2)bar(coords[i-2],coords[i-1],coords[i],coords[i+1],c,w)}
function poly(points,c){
 let n=points.length,lo=1000,hi=-1000
 for(let i=1;i<n;i+=2){lo=Math.min(lo,points[i]);hi=Math.max(hi,points[i])}
 for(let y=Math.floor(lo);y<=Math.ceil(hi);y++){
  const xs=[]
  for(let i=0;i<n;i+=2){let j=(i+2)%n, a=points[i+1],b=points[j+1];if((a<=y&&b>y)||(a>y&&b<=y))xs.push(points[i]+(y-a)*(points[j]-points[i])/(b-a))}
  xs.sort((a,b)=>a-b)
  for(let k=0;k<xs.length;k+=2)rect(round(xs[k]),y,round(xs[k+1])-round(xs[k])+1,1,c)
 }
}
function oval(x,y,rx,ry,c){
 rx=round(rx);ry=round(ry)
 for(let k=-ry;k<=ry;k++){let w=Math.floor(rx*Math.sqrt(1-k*k/(ry+.24)**2));rect(x-w,y+k,2*w+1,1,c)}
}
function rbox(x,y,w,h,r,c){
 rect(x+r,y,w-2*r,h,c);rect(x,y+r,w,h-2*r,c)
 for(let i of [x+r,x+w-1-r])for(let j of [y+r,y+h-1-r])oval(i,j,r,r,c)
}
function air(x,y,r,c,opacity){
 p.save();p.globalAlpha*=opacity
 const f=p.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,c);f.addColorStop(1,c+'00')
 rect(x-r,y-r,r*2,r*2,f);p.restore()
}
function ramp(x,y,w,h,colors,horizontal=false){
 let r=p.createLinearGradient(x,y,horizontal?x+w:x,horizontal?y:y+h)
 colors.forEach((c,i)=>r.addColorStop(i/(colors.length-1),c));rect(x,y,w,h,r)
}
function spark(x,y,c,size=2){
 bar(x,y-size,x,y+size,c);bar(x-size,y,x+size,y,c);dot(x,y,'#fff8dc')
 if(size>=4)dot(x-1,y-1,c,3)
}
const chars={
 A:['01110','10001','10001','11111','10001','10001','10001'],E:['11111','10000','10000','11110','10000','10000','11111'],
 G:['01111','10000','10000','10111','10001','10001','01111'],N:['10001','11001','11001','10101','10011','10011','10001'],
 T:['11111','00100','00100','00100','00100','00100','00100'],Z:['11111','00001','00010','00100','01000','10000','11111'],
 I:['11111','00100','00100','00100','00100','00100','11111'],'.':['0','0','0','0','0','1','1']
}
function bitmap(str,x,y,size,c){for(const ch of str){const glyph=chars[ch];glyph.forEach((row,j)=>Array.from(row).forEach((k,i)=>{if(k==='1')dot(x+i*size,y+j*size,c,size)}));x+=(glyph[0].length+1)*size}}
function moon(x,y,r){
 air(x,y,r*3.2,'#eabf9f',.36)
 for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
  let a=Math.hypot(i,j),b=Math.hypot(i-r*.38,j+r*.31)
  if(a<=r&&b>=r*.93)dot(x+i,y+j,a>r-1?'#ffd585':j>r*.64?'#ffdda2':'#fff2c6')
 }
 spark(x+r*.34,y-r*.2,'#fef0bf',3);spark(x+r*.94,y+r*.02,'#fbcb8b',1)
}
function skyline(t,wall=false){
 seed=514
 ramp(0,0,480,270,wall?['#141536','#26326b','#545da0','#a16da7','#332850']:['#0d1028','#131a3b','#222957','#554476','#553958'])
 const y0=wall?0:85
 for(let i=0;i<227;i++){
  const x=round(rand()*480),y=round(rand()*(125+y0)),a=rand()*10,f=sin(a+t*1.5)
  if(a>9.36&&f>-.4)spark(x,y,f>.8?'#fff0b8':'#8795ce',f>.8?2:1)
  else dot(x,y,f>.5?'#8e9edc':f<-.1?'#414477':'#5f629f')
 }
 for(let i=0;i<11;i++){
   let x=(rand()*550-50+t*(i%2?1.2:-1.05)+550)%550-45,y=62+round(rand()*64)+y0*.85
   let c=['#c38bc51f','#7986dc45','#889be537'][i%3]
   for(let j=0;j<5;j++)rect(x+rand()*41,y+j*2,10+rand()*42,rand()*3+1,c)
 }
 let f=(t+1.25)%6.4
 if(f<1.2){let x=399-f*69,y=5+f*32;p.save();p.globalAlpha=sin(f/1.2*PI);bar(x,y,x+21,y-10,'#8aa4f1');bar(x,y,x+8,y-4,'#f7f6ff');spark(x,y,'#ffeac0',1);p.restore()}
 if(wall){moon(264,46,25);spark(305,23,'#fbe8a5',3);spark(225,75,'#9dd8fd',3)}
 for(let layer=0;layer<3;layer++){
  const base=[118,137,154][layer]+y0
  let x=-6
  while(x<480){
   const w=round(6+rand()*17),y=base-round(rand()*39),c=['#394484','#282d62','#1b1d47'][layer]
   rect(x,y,w,193+y0-y,c);rect(x,y,w,1,['#7578bc','#54559e','#363a7c'][layer])
   rect(x+1,y+2,2,185+y0-y,'#6070b425');rect(x+w-3,y+1,3,189+y0-y,'#11133938')
   if(rand()>.67){rect(x+3,y-3,w*.52,3,c);rect(x+4,y-10,1,8,c);if(sin(t*2+x)>.1)dot(x+4,y-11,'#fd936e')}
   for(let j=3;j<w-2;j+=4)for(let k=y+5;k<176+y0;k+=6){
    let q=rand()
    if(q>.6)rect(x+j,k,2,rand()>.64?2:1,q>.91?'#fdb47b':q>.83?'#ffd393':q>.76?'#8789d8':'#666eba')
   }
   x+=w+round(rand()*3)
  }
 }
}
function windowFrame(){
 rect(0,0,201,192,'#11122e')
 for(const x of [198,293,452]){
  let w=x===293?6:11
  rect(x,0,w,186,'#181b40');rect(x+w-2,0,2,187,'#5661a2');rect(x+1,0,1,187,'#080f27')
 }
 rect(200,83,274,6,'#1b1e45');rect(202,82,274,1,'#6275b6');rect(200,88,274,1,'#394377')
 rect(195,164,285,23,'#161738');rect(195,164,285,3,'#626aa6');rect(195,167,285,3,'#454575')
 for(let i=0;i<3;i++){
  let x=200+i*121
  poly([x,0,x+29,0,x-52,164,x-66,164],'#d6e6ff08')
 }
 poly([457,0,480,0,480,180,469,180,458,124,466,90,453,54],'#26234e')
 path([455,0,458,48,467,90,459,130,466,162],'#565398',2)
 path([466,0,467,38,474,83,467,132,472,177],'#363363',4)
 // A string of small bulbs across the top edge of the window.
 let last=0
 for(let x=299;x<466;x++){let y=3+round(13*sin((x-299)/167*PI));if(last)bar(x-1,last,x,y,'#231e3f',2);last=y
  if((x-305)%24===0){rect(x-1,y+1,3,4,'#4b3558');air(x,y+6,10,'#f6ad79',.46);oval(x,y+6,2,2,'#f4a663');rect(x-1,y+5,2,3,'#fff0aa')}
 }
}
function table(){
 ramp(0,182,480,88,['#6b4569','#955371','#573755','#281f43'])
 seed=3453
 for(let i=0;i<210;i++){let x=rand()*480,y=182+rand()*77;rect(x,y,rand()*46,1,i%2?'#f7c6ad21':'#32143438')}
 for(let i=0;i<7;i++){let y=185+i*11;bar(120,y,480,y+3,'#3a1f443e');bar(140,y+1,480,y+4,'#fec6a31c')}
 rect(0,240,480,3,'#cb7990');rect(0,243,480,3,'#834b73');rect(0,246,480,19,'#412744')
 rect(0,249,480,2,'#5e3654');rect(0,265,480,5,'#1c1938')
 for(let x=0;x<480;x+=59)rect(x,255,rand()*34+6,1,'#91537544')
}
function robot(x,y,t,rest=false){
 p.save();p.translate(round(x),round(y))
 const dark='#18315a', bright='#c7ffda',mid='#71edce',low='#31acab'
 const blink=rest||((t*1.19)%3.8>3.58),f=round(sin(t*3))
 bar(-1,-22,-1,-15,mid,2);dot(-2,-25,bright,4)
 for(let side of [-1,1]){
  rect(side*25-2,-7,5,12,low);rect(side*25-1,-6,3,9,bright)
  rect(side*24-3,10+side*f*2,6,6,mid);rect(side*24-2,9+side*f*2,5,4,bright)
 }
 rbox(-22,-16,44,34,6,low);rbox(-22,-17,44,31,6,mid);rbox(-19,-14,38,25,5,bright)
 rbox(-16,-11,32,19,4,dark)
 rect(-10,blink?0:-6,5,blink?2:9,mid);rect(5,blink?0:-6,5,blink?2:9,mid)
 if(!blink){dot(-10,-6,bright,2);dot(5,-6,bright,2)}
 rect(-13,3,4,1,'#f2adb5');rect(9,3,4,1,'#f2adb5')
 rect(-10,16,6,4,mid);rect(5,16,6,4,mid)
 p.restore()
}
function computer(t){
 oval(363,191,93,12,'#2a183eaa')
 // The deep case, bevels and vents are built separately from the phosphor.
 poly([293,55,311,37,411,37,432,50,444,143,434,162,397,181,289,168],dark)
 poly([402,45,430,51,441,143,432,160,398,176],'#5e5984')
 poly([419,59,431,57,439,140,425,151,409,158],'#413b65')
 for(let i=0;i<12;i++)bar(420+i*.13,79+i*4,434+i*.29,75+i*4,'#252042',2)
 poly([284,56,312,40,411,40,431,51,402,60],'#b0a4cf')
 for(let i=0;i<6;i++)bar(342+i*8,43,335+i*8,47,'#62577c',2)
 rbox(277,48,142,135,10,dark);rbox(279,49,138,131,9,'#5e5481')
 rbox(280,49,135,126,8,'#998fbf')
 rbox(281,50,132,122,8,'#cbbddd')
 rect(291,49,111,2,'#f0d9da');rect(279,65,2,92,'#a791aa');rect(413,61,2,98,'#8177ab')
 rbox(287,56,119,99,8,'#7c79a2');rbox(288,57,117,97,8,'#3f4267')
 rbox(288,58,115,94,8,'#15132f');rbox(291,61,109,88,7,'#24335d')
 rbox(294,63,104,84,6,'#152744');air(345,108,62,'#29d5bc',.23)
 p.save();p.beginPath();p.rect(295,64,101,81);p.clip()
 for(let y=67;y<145;y+=6)rect(294,y,105,1,'#6dfff90b')
 for(let i=0;i<5;i++){let x=303+i*19;rect(x,137,14,2,'#397479');rect(x,137,round(13*(.5+.5*sin(t*4+i))),2,'#9affd3')}
 for(let i=0;i<6;i++){let x=301+i*15;rect(x,70,10,1,'#519995')}
 robot(345,99+sin(t*3.6)*1.8,t)
 bitmap('AGENT'+'.'.repeat(1+Math.floor(t*3)%3),328,126,1,'#a1ffcd')
 for(let y=63;y<149;y+=3)rect(292,y,109,1,'#0f224b23')
 for(let i=0;i<9;i++){let y=79+i*5
  rect(300,y,round(6+5*cos(i+t*4)),1,'#79e7ca8a')
  rect(381,y,round(7+4*cos(i-t*4)),1,'#80e7cf65')
 }
 poly([296,64,315,64,295,99],'#fff5ff19')
 p.restore()
 rect(300,160,44,3,'#716884');rect(300,163,44,1,'#f3dde5')
 for(let i=0;i<5;i++)rect(355+i*4,160,2,6,'#8d7198')
 rbox(388,157,16,11,3,'#746b94');rect(390,159,12,5,'#443a64');rect(393,160,6,3,'#9affa5')
 air(395,162,9,'#8affbf',.4)
 rect(294,178,107,9,'#3d304e');rect(287,183,121,6,'#9d7c98')
}
function keyboard(){
 oval(349,222,111,12,'#38223e')
 poly([281,185,416,185,441,219,437,226,249,226,249,219],dark)
 poly([281,187,414,187,438,220,251,220],'#d6b7cc')
 rect(252,220,185,4,'#8f7098')
 for(let j=0;j<4;j++)for(let i=0;i<14;i++){
  const x=281-j*7+i*(9.4+j*1.05),y=189+j*7
  rect(x,y,8+j,7,'#4b4165');rect(x,y,8+j,5,i===13||i===0?'#aba0cd':'#f8d9cf');rect(x+2,y+1,3,1,'#766182')
 }
}
function plant(x,y,s){
 p.save();p.translate(x,y);p.scale(s,s)
 oval(0,1,21,4,'#19163099')
 const leaf=(a,b,c,d,col)=>{
  let k=round((a+c)/2),l=round((b+d)/2)
  bar(0,-15,a,b,'#253c54',2);poly([a,b,k-4,l-3,c,d,k+4,l+3,a,b],col)
  bar(a,b,c,d,'#77b592')
 }
 leaf(0,-18,-14,-43,'#35747d');leaf(0,-21,7,-57,'#2d8984');leaf(0,-19,20,-43,'#477e83')
 leaf(-1,-21,-23,-33,'#4d9487');leaf(2,-16,26,-27,'#356971')
 poly([-15,-18,15,-18,11,0,-10,0],dark);poly([-13,-17,13,-17,9,-2,-9,-2],'#ba7579');rect(-11,-16,11,12,'#ed9d86')
 rect(-16,-21,32,7,dark);rect(-15,-20,30,4,'#e9a188');rect(-14,-20,22,2,'#ffd2a1');p.restore()
}
function mug(x,y,t){
 p.save();p.translate(x,y)
 oval(0,2,22,5,'#302042aa')
 rbox(-22,-21,16,16,5,dark);rbox(-21,-20,14,14,4,'#d78278');rbox(-18,-17,10,8,3,'#372242')
 rbox(-14,-26,29,29,5,dark);rbox(-12,-24,25,25,4,'#c26368');rect(-10,-22,16,21,'#f19c70');rect(-9,-22,3,19,'#ffc382')
 oval(0,-24,14,4,dark);oval(0,-24,13,3,'#ffdcac');oval(0,-23,10,2,'#7b4148')
 spark(1,-11,'#fff5ce',3)
 for(let j=0;j<2;j++)for(let i=0;i<27;i++){
  let x=(j?5:-4)+sin((i*.23)+t*2+j)*2.4+i*.1;p.globalAlpha=(1-i/27)*(.5+.2*cos(i*.3+t*3));dot(x,-30-i,'#ffddcc',2)
 }
 p.restore()
}

// Tabby character, in local units. The back rises on the inhale, while the paws stay on the keys.
function cat(x,y,t,s=1,awake=false){
 p.save();p.translate(round(x),round(y));p.scale(s,s)
 const ink='#361d39',aub='#b65042',ginger='#ec8044',sun='#ffaf52',light='#ffcf71',cream='#ffedbf',blush='#ff977a'
 const h=round(1.45*sin(t*2.06)), cx=5
 oval(12,10,75,7,'#29153199')
 // Tail, with the tip flicking independently.
 const tip=round(5*sin(t*1.7)+3*sin(t*3.25)),tail=[]
 for(let j=0;j<=46;j++){
   let b=j/46,theta=b*PI*1.25-.39
   tail.push([54+25*sin(theta)+9*b, -14+18*cos(theta)+tip*b*b])
 }
 for(let i=0;i<47;i+=2)oval(...tail[i],9,9,ink)
 for(let i=0;i<47;i+=2)oval(...tail[i],7,7,i>37?cream:i%14>8?aub:ginger)
 for(let i=23;i<=43;i+=2)dot(tail[i][0]+3,tail[i][1]-3,i>37?'#fff8d9':'#ffd272',3)
 // Loaf and hind paw
 oval(cx,-19+h,60,30+h*-1,ink);oval(cx,-19+h,58,28-h,aub)
 oval(cx-1,-22+h,57,25-h,ginger);oval(cx-3,-24+h,54,22-h,sun)
 oval(cx-3,-28+h,51,19-h,light);oval(cx-2,-24+h,54,19-h,sun)
 for(let i=0;i<4;i++){
  let u=-10+i*15,v=-46+2*h+(i===3?5:i===2?1:0)
  poly([u,v,u+8,v+1,u+12,v+10,u+11,v+18,u+7,v+13,u+5,v+7],i%2?'#db683c':'#d3593d')
 }
 oval(35,-6,23,14,ink);oval(35,-6,21,12,ginger);oval(33,-5,19,10,sun);oval(28,-3,14,8,cream)
 path([46,-11,40,-8,51,-8],aub,2);path([50,-5,42,-3,48,-2],aub,2)
 oval(2,-9,29,13,'#c15941');oval(0,-11,29,12,'#ffd993')
 // Paws lying over the keycaps
 for(let i=0;i<2;i++){
  let a=-47+i*30,b=4+i
  oval(a,b,14,9,ink);oval(a,b,12,7,'#e4966e');oval(a-1,b-2,11,6,cream)
  for(let d of [-5,1])path([a+d,b+1,a+d-1,b+3,a+d,b+5],'#c67a62')
 }
 // Face. Tucked cheeks and ears move very slightly on each breath.
 p.save();p.translate(-31,-16+round(.65*sin(t*2.06+.35)))
 let twitch=t%5>4.55?round(3*sin((t%5-4.55)*13)):0
 for(let k of [-1,1]){
  p.save();p.scale(k,1)
  poly([7,-17,24,-34+twitch,28,-33+twitch,31,-3,12,-7],ink)
  poly([8,-15,24,-31+twitch,26,-31+twitch,29,-5,12,-8],sun)
  poly([14,-14,24,-26+twitch,26,-12,20,-9],'#df7258')
  poly([18,-15,23,-22+twitch,24,-13],'#ffae8c')
  p.restore();twitch=0
 }
 oval(0,0,32,21,ink);oval(0,-1,30,20,sun)
 oval(0,4,30,15,'#ffc077')
 // Ear bases join the forehead.
 poly([-28,-5,-25,-14,-14,-16,-8,-9,9,-9,16,-16,26,-14,28,-4],sun)
 oval(0,-6,23,13,sun)
 for(let u of [-9,0,9])poly([u-3,-18+abs(u)*.1,u+3,-18+abs(u)*.1,u+1,-12,u,-9,u-2,-11],aub)
 oval(-10,9,15,9,cream);oval(10,9,15,9,cream);oval(0,13,10,5,cream)
 for(let side of [-1,1]){
  p.save();p.scale(side,1)
  poly([27,-7,30,-3,21,-3],aub);poly([30,1,27,5,22,2],aub)
  if(awake){oval(12,-1,3,5,ink);dot(11,-4,cream,2)}
  else path([7,-1,9,1,14,1,17,-2],ink,2)
  oval(18,6,4,2,blush)
  bar(25,7,35,6,'#ffd09d');bar(25,9,33,12,'#ffd09d')
  p.restore()
 }
 poly([-3,4,3,4,0,7],'#aa443f');path([-5,8,-4,10,-2,10,0,8,2,10,4,10,5,8],ink)
 p.restore();p.restore()
}
function zeds(x,y,t){
 for(let i=0;i<3;i++){
  let b=(t*.49+i/3)%1
  p.save();p.globalAlpha=Math.min(1,(1-b)*8,b*8)
  let u=x-17*b+3*sin(b*6),v=y-45*b,size=b<.56?1:2
  bitmap('Z',u+1,v+1,size,'#1b1834')
  bitmap('Z',u,v,size,b<.25?'#ffdda8':'#fff0c7')
  p.restore()
 }
}
function bookStack(){
 oval(220,223,39,5,'#26183580')
 for(let j=0;j<3;j++){
  let x=184+(j%2?0:5),y=214-j*8
  rect(x-1,y-1,60,10,dark);rect(x,y,57,8,['#685e9b','#94546d','#375775'][j]);rect(x+7,y+1,50,5,'#dcc1a4')
  rect(x+7,y+4,49,1,'#ad848b');rect(x+10,y+1,24,1,'#ffdaae')
 }
}
function drawRoom(t){
 p.clearRect(0,0,480,270);now=t
 skyline(t,true);windowFrame();table();plant(458,187,1);computer(t);keyboard()
 bookStack();mug(224,196,t)
 cat(337,207,t,1);zeds(268,151,t)
 // A small wired mouse on the desk, cable runs behind the monitor.
 path([452,221,455,213,468,208,476,196,469,193,447,197,428,192],dark,2)
 oval(452,224,13,7,dark);oval(452,222,11,6,'#9384ac');oval(451,221,10,5,'#dbc9d6')
 bar(452,217,452,222,'#625780');dot(451,218,'#443959',2)
 for(const [x,y] of [[242,106],[445,38],[259,173],[369,30],[463,103],[317,23]])if(sin(t*2+x)>.14)spark(x,y,'#ffe6ae',2)
 // The dark wall makes room for editorial type. A little light leaks in from the window.
 ramp(0,0,257,270,['#0e1026','#0e1026','#111330fa','#121530da','#12152e00'],true)
 air(125,45,140,'#29286e',.34)
 seed=1024
 for(let j=0;j<86;j++){let x=rand()*224,y=rand()*270;dot(x,y,sin(t+j)<0?'#2b3157':'#393964')}
 for(let [x,y] of [[16,24],[164,12],[21,240],[174,210],[202,27],[8,152]])spark(x,y,sin(t*1.3+x)>0?'#918ac1':'#595688',2)
}
function paint(t,kind,x=0,y=0,opt=1){
 p.clearRect(0,0,480,270)
 if(kind==='office')drawRoom(t)
 if(kind==='city')skyline(t,false)
 if(kind==='cat')cat(x,y,t,opt)
 if(kind==='robot')robot(x,y,t,opt===0)
 if(kind==='moon')moon(x,y,opt)
 if(kind==='stars'){seed=445;for(let j=0;j<52;j++){let u=rand()*480,v=rand()*265;if(sin(t*1.25+j)<.3||v<33||(u>18&&u<462&&v<238))continue;spark(u,v,j%3?'#7c7eb7':'#ffd49a',j%2?1:2)}}
 g.save();g.imageSmoothingEnabled=false;g.drawImage(surface,0,0,1920,1080);g.restore()
}
return {paint}
})()
