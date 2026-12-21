// Capture real UI under a deterministic clock. This does not start Electron, its hooks or its native helper.
const path=require('node:path'),fs=require('node:fs'),esbuild=require('esbuild')
const {chromium}=require('playwright-core'),{Scanner}=require('@tailwindcss/oxide'),{compile}=require('tailwindcss')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
process.chdir(__dirname)
const dir='preview/ui',renderer='../apps/desktop/renderer/src'
const read=f=>fs.readFileSync(f,'utf8')
const inputs=['views/MainPanelView.tsx','views/LockscreenView.tsx','views/WarningOverlays.tsx','components/SystemVolumeControl.tsx'].map(f=>renderer+'/'+f)
const sources=[...inputs,renderer+'/index.css','../packages/core/src/defaults.ts','../packages/core/src/ledger/ledger.ts','../packages/core/src/state-machine/nightMachine.ts']
const sourceHashes=()=>Object.fromEntries(sources.map(f=>[f,crypto.createHash('sha256').update(read(f)).digest('hex')]))
async function bundle(){
 const candidates=new Scanner({sources:[]}).scanFiles(inputs.map(file=>({extension:'tsx',content:read(file)})))
 const tw=await compile(read('node_modules/tailwindcss/index.css'))
 const css=tw.build(candidates)+'\n'+read(renderer+'/index.css').replace('@import "tailwindcss";','')
 const result=await esbuild.build({entryPoints:['fixture.tsx'],write:false,bundle:true,minify:true,
   alias:{'@zaodian/core':path.resolve('../packages/core/src/index.ts'),react:path.resolve('node_modules/react'),
    'react-dom':path.resolve('node_modules/react-dom'),'lucide-react':path.resolve('node_modules/lucide-react')},
   define:{'process.env.NODE_ENV':'"production"'},platform:'browser'})
 return {css,js:result.outputFiles[0].text}
}
async function capture(){
 fs.mkdirSync(dir,{recursive:true})
 const {css,js}=await bundle(),assets={},checks={sources:sourceHashes()}
 const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:1080,height:900},deviceScaleFactor:3,timezoneId:'Asia/Shanghai'})
 page.setDefaultTimeout(4500)
 page.on('pageerror',e=>console.error(e))
 await page.setContent('<!doctype html><meta charset=utf-8><body class="mode-solid"><div id=root></div></body>')
 await page.addStyleTag({content:css})
 await page.addScriptTag({content:js})
 await page.evaluate(()=>document.fonts.ready)
 const mount=(kind,days=0,sec=0)=>page.evaluate(a=>window.stage(...a),[kind,days,sec])
 const txt=s=>page.getByText(s,{exact:true}).first(), btn=s=>page.getByRole('button',{name:s,exact:true}).first()
 const bounds=async el=>el?.x!=null?el:await el.boundingBox()
 async function take(id,el,locs={},extra={}){
  const target=await bounds(el)
  assert(target,'missing view '+id)
  const {x,y,width:w,height:h}=target
  const box={x:Math.floor(x),y:Math.floor(y),width:Math.ceil(x+w)-Math.floor(x),height:Math.ceil(y+h)-Math.floor(y)}
  assert(box.x>=0&&box.y>=0,'negative capture '+id)
  const points={}
  for(const [key,loc] of Object.entries(locs)){
    const b=await bounds(loc)
    assert(b,id+' '+key)
    points[key]=[(b.x+b.width/2-box.x)/box.width,(b.y+b.height/2-box.y)/box.height,b.width/box.width,b.height/box.height]
  }
  const data=await page.screenshot({path:dir+'/'+id+'.png',clip:box,animations:'disabled',caret:'hide',...extra})
  assert(Math.abs(data.readUInt32BE(16)-box.width*3)<2&&Math.abs(data.readUInt32BE(20)-box.height*3)<2,'clipped '+id)
  assets[id]={w:box.width,h:box.height,points}
 }
 await mount('power')
 const power=txt('AI 还在后台卷？设个定时电源，你先去睡').locator('../../..')
 const points={hibernate:btn('休眠'),sixty:btn('60 分钟'),go:power.getByRole('button',{name:/静音锁屏，到点/})}
 await take('power',power,points)
 await points.hibernate.click();await take('hibernate',power,points)
 await points.sixty.click();await take('sixty',power,points)
 assert((await power.innerText()).includes('23:37 自动休眠'))
 await points.go.click()
 for(let sec=0;sec<=3;sec++){
   await mount('monitor',0,sec)
   const section=page.locator('main > div').first()
   const bounds=await section.boundingBox(),end=await btn('取消定时').boundingBox()
   await take('monitor'+sec,{...bounds,height:end.y+end.height+15-bounds.y})
 }
 await mount('quiz')
 const quiz=txt('清醒拷问').locator('../../..')
 const qb=await quiz.boundingBox(),answer=page.locator('textarea').first(),ab=await answer.boundingBox()
 assert((await quiz.innerText()).includes('你现在是在做真正不可替代的创造'))
 await take('quiz',{...qb,height:ab.y+ab.height+35-qb.y},{back:btn('算了，回去睡觉'),answer})
 await btn('算了，回去睡觉').click()
 for(const [kind,width,height] of [['w30',344,96],['w10',390,250],['w5',376,62]]){
   await page.setViewportSize({width,height})
   const card=page.locator('#root > div > div').first()
   await mount(kind)
   if(kind==='w10'){
     const field=page.locator('textarea')
     await take('w10',card,{field})
     await field.fill('明天让 AI 给登录页补一组测试。')
     for(let sec=0;sec<3;sec++){
       await mount(kind,0,sec)
       await take('typed'+sec,card,{field})
     }
     await field.press('Control+Enter')
     await txt('已安全写入本地 Markdown 灵感箱').waitFor()
     await mount(kind,0,3);await take('saved',card);await mount(kind,0,4);await take('saved4',card)
   }else{
     await take(kind,card)
     if(kind==='w5')for(let sec=1;sec<=2;sec++){await mount(kind,0,sec);await take(kind+sec,card)}
   }
 }
 await page.setViewportSize({width:1024,height:786})
 await page.mouse.move(900,750)
 checks.before=await mount('main')
 const moon=page.locator('header button').first()
 const crop={x:0,y:0,width:1024,height:304}
 await take('home',crop,{moon:moon.locator('svg')})
 async function openEgg(record){
  // Choose a reproducible starting maxim for this take, then use the actual "换一句" control.
  await page.evaluate(()=>{window.realRng=Math.random;Math.random=()=>.375})
  for(let n=1;n<=5;n++){
    await moon.click()
    if(n>1&&n<5){
      await txt('大睡信号 '+n+'/5').waitFor()
      if(record)await take('signal'+n,{x:0,y:0,width:495,height:38},{moon:moon.locator('svg')})
    }
  }
  await page.evaluate(()=>{Math.random=window.realRng})
  await txt('大睡理论 · 桌面端践行认证').waitFor()
 }
 const egg=txt('大睡理论 · 桌面端践行认证').locator('../../..')
 const actions={again:btn('换一句'),sleep:btn('立刻践行大睡'),rank:txt('当前践行评级').locator('..')}
 await openEgg(true)
 assert((await egg.innerText()).includes('高危熬夜样本'))
 await take('late',egg,actions)
 await page.keyboard.press('Escape')
 await btn('睡眠账本').click()
 const ledger=page.locator('section').filter({hasText:'月度打卡日历'}).first()
 for(let days=0;days<=7;days++){
   checks.after=await mount('main',days)
   await take('ledger'+days,ledger)
 }
 await btn('今晚概览').click()
 await openEgg(false)
 assert((await egg.innerText()).includes('大睡理论首席院士'))
 await take('early',egg,actions)
 await actions.again.click()
 assert((await egg.innerText()).includes('后台 Agent 继续跑'))
 await take('quote',egg,actions)
 await actions.sleep.click()
 checks.calls=await page.evaluate(()=>window.calls)
 assert(checks.calls.some(([fn,d,_,a])=>fn==='scheduleSleepAfter'&&d===60&&a==='hibernate'))
 assert(checks.calls.some(([fn,str,src])=>fn==='addInspiration'&&src==='warn_10m'))
 assert(checks.calls.some(([fn])=>fn==='sleepNow'))
 assert.deepEqual(sourceHashes(),checks.sources,'UI changed during capture. Re-run the capture.')
 fs.writeFileSync(dir+'/manifest.json',JSON.stringify({assets,checks},null,2))
 console.log(Object.entries(assets).map(([k,a])=>k+' '+a.w+'x'+a.h).join(', '),checks.before,checks.after,checks.calls)
 }finally{await browser.close()}
}
if(require.main===module)capture().catch(e=>{console.error(e);process.exitCode=1})
module.exports={capture,sourceHashes}
