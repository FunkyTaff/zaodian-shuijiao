const fs=require('node:fs'),{spawn}=require('node:child_process'),{once}=require('node:events')
const {fps,frames,seconds,timeline}=require('./timing.cjs'),studio=require('./studio.cjs')
const assert=require('node:assert/strict')
process.chdir(__dirname)
const name='zaodian-shuijiao-x-promo.mp4'
async function render(get,page){
 assert.deepEqual(await page.evaluate(()=>cuts.map(a=>a[0])),timeline.map(a=>a[0]))
 fs.mkdirSync('output/qa-frames',{recursive:true})
 fs.writeFileSync('preview/thumbnail.png',await get(-1,true))
 const score=require('./audio.cjs')(seconds)
 const args=['-hide_banner','-loglevel','error','-y',
  '-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0',
  '-f','f32le','-ar','48000','-ac','2','-i','pipe:3','-map','0:v','-map','1:a',
  '-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
  '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
  '-c:v','libx264','-preset','fast','-threads','6','-crf','15','-maxrate','5450k','-bufsize','8000k','-g','60','-profile:v','high','-level','4.1',
  '-af','volume=2.5dB','-c:a','aac','-b:a','192k','-ar','48000','-ac','2','-movflags','+faststart','preview/'+name]
 const ff=spawn('ffmpeg',args,{stdio:['pipe','inherit','inherit','pipe'],windowsHide:true})
 const done=once(ff,'close')
 const start=Date.now()
 ff.stdio[3].on('error',e=>console.error(e.message));ff.stdio[3].end(score)
 ff.stdin.on('error',e=>console.error(e.message))
 try{
  for(let i=0;i<frames;i++){
   if(ff.exitCode!==null)throw Error('FFmpeg stopped before all frames were rendered')
   const img=await get(i/fps)
   if(!ff.stdin.write(img))await once(ff.stdin,'drain')
   if(i%120===0)console.log('Encoded',i,'of',frames,'frames',((Date.now()-start)/1000).toFixed(1),'s')
  }
 }finally{ff.stdin.end()}
 if((await done)[0]!==0)throw Error('Encoder failed')
}
studio(render).then(()=>{
 fs.copyFileSync('preview/'+name,'output/'+name)
 fs.copyFileSync('preview/thumbnail.png','output/thumbnail.png')
 console.log('Saved',name,fs.statSync('output/'+name).size,'bytes')
}).catch(e=>{console.error(e);process.exitCode=1})
