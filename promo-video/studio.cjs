const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {sourceHashes,capture}=require('./capture.cjs')
process.chdir(__dirname)
const dir='preview/ui/',url=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64')
async function studio(cb){
 fs.mkdirSync('preview',{recursive:true})
 if(!fs.existsSync(dir+'manifest.json')||JSON.stringify(require('./'+dir+'manifest.json').checks.sources)!==JSON.stringify(sourceHashes()))await capture()
 const manifest=JSON.parse(fs.readFileSync(dir+'manifest.json'))
 const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-gpu','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--font-render-hinting=none']})
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',console.error)
  await page.goto(pathToFileURL(path.resolve('index.html')).href)
  await page.evaluate(async ({logo,assets})=>{
    window.check=true;icon.src=logo;await icon.decode()
    await Promise.all(Object.entries(assets).map(async ([id,s])=>{let img=new Image;img.src=s.src;await img.decode();shots[id]={...s,img}}))
    await document.fonts.ready;g.imageSmoothingQuality='high'
  },{logo:url('icon.png'),assets:Object.fromEntries(Object.entries(manifest.assets).map(([id,a])=>[id,{...a,src:url(dir+id+'.png')}]))})
  const get=async(t,preview=false)=>Buffer.from(await page.evaluate(([t,preview])=>{draw(t);return canvas.toDataURL(preview?'image/png':'image/jpeg',.985).split(',')[1]},[t,preview]),'base64')
  await cb(get,page,manifest)
  const err=await page.evaluate(()=>audit)
  if(err.length)throw Error('Text exceeded budget '+JSON.stringify(err.slice(0,8)))
 }finally{await browser.close()}
}
module.exports=studio
if(require.main===module)studio(async get=>{
 let list=process.argv.slice(2).map(Number);if(!list.length)list=[-1,0,2,5,8,11,14.5,16,18,19.6,21,24,29,33,36,38.8,41.5,43.5,46,49.3]
 for(let t of list)fs.writeFileSync('preview/'+t+'.png',await get(t,true))
}).catch(e=>{console.error(e);process.exitCode=1})
