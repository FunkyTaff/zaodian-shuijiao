// Exercise native video playback, seeking and tail decoding without uploading the clip.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
process.chdir(__dirname);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage();await page.goto(pathToFileURL(path.resolve('output/zaodian-shuijiao-x-promo.mp4')).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,null,{timeout:10000});
  const result=await page.evaluate(async()=>{
   const v=document.querySelector('video');v.muted=true;
   await v.play();
   const waitForFrame=()=>new Promise((ok,no)=>{let id=setTimeout(()=>no(Error('decoder timed out')),4000);v.requestVideoFrameCallback((_,m)=>{clearTimeout(id);ok(m.mediaTime)})});
   const samples=[];
   for(let t of [0,15,27,38,55,63.5]){v.currentTime=t;await new Promise(ok=>v.addEventListener('seeked',ok,{once:true}));let ts=await waitForFrame();if(Math.abs(ts-t)>.25)throw Error('Unexpected video time');samples.push(ts)}
   await new Promise((ok,no)=>{let id=setTimeout(()=>no(Error('no end event')),4000);v.onended=()=>{clearTimeout(id);ok()}});
   return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,ended:v.ended,error:v.error?.message||null,samples}
  });
  if(!result.ended||result.error)throw Error('Playback failed');
  console.log(browser.version(),result)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
