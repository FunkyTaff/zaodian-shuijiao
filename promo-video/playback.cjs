// Play the local MP4 in Chrome, without uploading it or starting Electron.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url'),{seconds}=require('./timing.cjs')
process.chdir(__dirname)
const file='output/zaodian-shuijiao-x-promo.mp4'
async function playback(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  await page.goto(pathToFileURL(path.resolve(file)).href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,null,{timeout:12000})
  const result=await page.evaluate(async duration=>{
   const v=document.querySelector('video');v.pause();v.muted=true
   if(!v.canPlayType('video/mp4; codecs="avc1.640029, mp4a.40.2"'))throw Error('Browser cannot play MP4')
   const event=(name,ms=6000)=>new Promise((ok,no)=>{
     let id=setTimeout(()=>no(Error('video timeout waiting for '+name)),ms)
     v.addEventListener(name,()=>{clearTimeout(id);ok()},{once:true})
   })
   const frame=()=>new Promise((ok,no)=>{
     let id=setTimeout(()=>no(Error('decoder timed out')),5000)
     v.requestVideoFrameCallback((_,m)=>{clearTimeout(id);ok(m.mediaTime)})
   })
   const samples=[]
   for(let t of [0,7.4,10.9,17.2,23.5,29.2,33.98,36.2,41.9,duration-.67]){
     v.pause();const seeker=event('seeked');v.currentTime=t;await seeker
     const after=frame();await v.play();const mediaTime=await after
     if(Math.abs(mediaTime-t)>.28)throw Error('Unexpected media timestamp at '+t)
     samples.push({requested:t,decoded:mediaTime})
   }
   await event('ended')
   const seekTail=v.ended
   const reset=event('seeked');v.currentTime=0;v.playbackRate=1;await reset
   const baseline=v.getVideoPlaybackQuality()
   const finish=event('ended',Math.ceil((duration+16)*1000))
   await v.play();await finish
   const q=v.getVideoPlaybackQuality()
   return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,ended:v.ended,error:v.error?.message||null,
    muted:v.muted,playbackRate:v.playbackRate,continuousPlayback:true,seekTail,samples,
    seeking:{totalVideoFrames:baseline.totalVideoFrames,droppedVideoFrames:baseline.droppedVideoFrames},
    continuous:{totalVideoFrames:q.totalVideoFrames-baseline.totalVideoFrames,droppedVideoFrames:q.droppedVideoFrames-baseline.droppedVideoFrames}}
  },seconds)
  if(!result.ended||!result.seekTail||result.error||Math.abs(result.duration-seconds)>.05)throw Error('Playback failed')
  return {chrome:browser.version(),...result}
 }finally{await browser.close()}
}
if(require.main===module)playback().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1})
module.exports=playback
