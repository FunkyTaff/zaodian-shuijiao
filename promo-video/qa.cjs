const fs=require('node:fs'),{execFileSync,spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {fps,frames,seconds,timeline,qaFrames}=require('./timing.cjs'),{sourceHashes}=require('./capture.cjs')
const playback=require('./playback.cjs')
process.chdir(__dirname)
const file='output/zaodian-shuijiao-x-promo.mp4',folder='output/qa-frames'
const opts={encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024}
const run=(exe,args)=>execFileSync(exe,args,opts)
const ff=(...args)=>run('ffmpeg',['-hide_banner','-y','-loglevel','error',...args])
const hash=data=>crypto.createHash('sha256').update(data).digest('hex')
async function verify(){
 const info=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))
 const v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio')
 assert.equal(v.codec_name,'h264');assert.equal(v.pix_fmt,'yuv420p');assert.equal(v.width,1920);assert.equal(v.height,1080)
 assert.equal(v.avg_frame_rate,fps+'/1');assert.equal(Number(v.nb_frames),frames)
 assert.equal(a.codec_name,'aac');assert.equal(a.sample_rate,'48000');assert.equal(a.channels,2)
 assert(Math.abs(Number(v.duration)-seconds)<.001);assert(Math.abs(Number(a.duration)-seconds)<.024)
 assert(Number(info.format.size)<40000000)
 const fileBytes=fs.readFileSync(file),moov=fileBytes.indexOf('moov'),mdat=fileBytes.indexOf('mdat')
 assert(moov>0&&moov<mdat,'moov must precede media for fast start')
 const probe=spawnSync('ffmpeg',['-hide_banner','-nostats','-xerror','-i',file,
  '-vf','blackdetect=d=0.03:pix_th=0.055:pic_th=0.98,freezedetect=n=0.0001:d=1.0',
  '-af','ebur128=peak=true:framelog=verbose','-f','null','-'],opts)
 const log=probe.stderr
 assert.equal(probe.status,0,log)
 const decode={frames:Number(log.match(/frame=\s*(\d+)/)?.[1]),black:log.split(/\r?\n/).filter(l=>l.includes('black_start:')),
  stills:log.split(/\r?\n/).filter(l=>l.includes('freeze_')).map(s=>s.split('lavfi.').at(-1)),
  integratedLUFS:Number(log.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]),truePeakDBTP:Number(log.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])}
 assert.equal(decode.frames,frames);assert.equal(decode.black.length,0);assert(decode.truePeakDBTP<-1)
 if(!fs.existsSync('preview/ui/manifest.json'))await require('./capture.cjs').capture()
 const proof=JSON.parse(fs.readFileSync('preview/ui/manifest.json')).checks
 assert.deepEqual(proof.sources,sourceHashes(),'The product views changed after capture')
 fs.mkdirSync(folder,{recursive:true})
 assert.equal(qaFrames.at(-1),frames-1);assert.equal(qaFrames[0],0)
 ff('-i',file,'-vf','select='+qaFrames.map(n=>'eq(n\\,'+n+')').join('+'),'-fps_mode','vfr','-compression_level','5',folder+'/shot-%02d.png')
 const frameIndex=qaFrames.map((frame,i)=>({name:'shot-'+String(i+1).padStart(2,'0')+'.png',frame,seconds:+(frame/fps).toFixed(4),scene:timeline.findLast(a=>a[0]<=frame)[1]}))
 for(const f of [...frameIndex.map(r=>folder+'/'+r.name),'output/thumbnail.png']){
   const b=fs.readFileSync(f)
   assert.equal(b.readUInt32BE(16),1920);assert.equal(b.readUInt32BE(20),1080)
 }
 if(process.argv.includes('--sheets')){
   ff('-i',folder+'/shot-%02d.png','-vf','scale=780:438:flags=lanczos,tile=2x3:padding=4:color=#34344a','-q:v','2','preview/final-%d.jpg')
 }
 console.log({v:v.codec_name,pix:v.pix_fmt,w:v.width,h:v.height,fps:v.avg_frame_rate,frames:v.nb_frames,
  a:a.codec_name,hz:a.sample_rate,ch:a.channels,bitrate:a.bit_rate,duration:info.format.duration,bytes:info.format.size,moov,mdat,decode})
 const chrome=await playback()
 const result={edition:'大睡理论 · The Great Sleep Theory',faststart:true,moov,mdat,sha256:hash(fileBytes),
  thumbnailSHA256:hash(fs.readFileSync('output/thumbnail.png')),timeline:timeline.map(([start,scene],i)=>({scene,startFrame:start,endFrameExclusive:timeline[i+1]?.[0]??frames})),
  frames:frameIndex,decode,chrome,sourceCapture:proof,scope:'Local Chrome playback. React views with example records and in-memory IPC. No native power operation or upload to X.',...info}
 fs.writeFileSync('output/qa-report.json',JSON.stringify(result,null,2)+'\n')
 console.log('Chrome',chrome,'SHA256',result.sha256)
}
verify().catch(e=>{console.error(e);process.exitCode=1})
