const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process'),{once}=require('node:events'),{pathToFileURL}=require('node:url');
process.chdir(__dirname);
const output='output/zaodian-shuijiao-x-promo.mp4',music='../apps/desktop/renderer/public/audio/piano-gymnopedie.ogg';
const seconds=64,fps=30;
async function run(){
const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-gpu','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--font-render-hinting=none']});
try {
const page=await browser.newPage({viewport:{width:1920,height:1080}});page.on('pageerror',console.error);
await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.evaluate(async src=>{icon.src=src;await icon.decode();await document.fonts.ready},'data:image/png;base64,'+fs.readFileSync('icon.png').toString('base64'));
const get=async(t,preview)=>Buffer.from(await page.evaluate(([t,preview])=>{draw(t);return canvas.toDataURL(preview?'image/png':'image/jpeg',.99).split(',')[1]},[t,preview]),'base64');
fs.mkdirSync('output/qa-frames',{recursive:true});
fs.writeFileSync('output/thumbnail.png',await get(-1,true));
if(process.argv[2]==='preview'){
 fs.mkdirSync('preview',{recursive:true});await page.evaluate(()=>window.check=true);
 for(const t of process.argv.slice(3).map(Number)){fs.writeFileSync('preview/'+t+'.png',await get(t,true))}
 console.log(await page.evaluate(()=>audit));return
}
const ff=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0','-i',music,'-f','f32le','-ar','48000','-ac','2','-i','pipe:3','-t',String(seconds),'-map','0:v','-map','[mix]','-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-threads','6','-preset','fast','-crf','16','-maxrate','4300k','-bufsize','7000k','-g','60','-profile:v','high','-level','4.1','-c:a','aac','-b:a','192k','-ar','48000','-ac','2','-filter_complex','[1:a]aresample=48000,volume=1.5dB,afade=t=in:st=0:d=1.5,afade=t=out:st=60.5:d=3.5[p];[p][2:a]amix=inputs=2:duration=shortest:normalize=0[mix]','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit','pipe'],windowsHide:true});
ff.stdio[3].on('error',e=>console.error(e.message));ff.stdio[3].end(require('./audio.cjs')(seconds));const done=once(ff,'close'), start=Date.now();ff.stdin.on('error',e=>console.error(e.message));
try{for(let i=0;i<seconds*fps;i++){
 if(ff.exitCode!==null)throw Error('FFmpeg stopped');if(!ff.stdin.write(await get(i/fps,false)))await once(ff.stdin,'drain');
 if(i%90===0)console.log('Frame',i,'elapsed',((Date.now()-start)/1000).toFixed(1));
}}finally{ff.stdin.end()}
if((await done)[0]!==0)throw Error('Encoding failed');
}finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})


