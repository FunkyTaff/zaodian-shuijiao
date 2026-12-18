const fs=require('node:fs'),{execFileSync}=require('node:child_process');
process.chdir(__dirname);
const src='output/zaodian-shuijiao-x-promo.mp4',folder='output/qa-frames',out='output/';
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
const ff=(...args)=>run('ffmpeg',['-hide_banner','-y','-loglevel','error',...args]);
const info=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',src]));
const v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
const frames=[0,113,204,329,409,509,539,614,646,708,835,901,1027,1167,1294,1390,1446,1494,1572,1690,1824,1919];
fs.mkdirSync(folder,{recursive:true});
ff('-i',src,'-vf','select='+frames.map(n=>'eq(n\\,'+n+')').join('+'),'-fps_mode','vfr','-compression_level','5',folder+'/shot-%02d.png');
const frameIndex=frames.map((frame,i)=>({name:'shot-'+String(i+1).padStart(2,'0')+'.png',frame,seconds:+(frame/30).toFixed(4)}));
for(const f of [...frameIndex.map(r=>folder+'/'+r.name),out+'thumbnail.png']){
 const b=fs.readFileSync(f);if(b.readUInt32BE(16)!==1920||b.readUInt32BE(20)!==1080)throw Error('Image dimensions: '+f)
}
const b=fs.readFileSync(src),moov=b.indexOf('moov'),mdat=b.indexOf('mdat');
const result={faststart:moov>0&&moov<mdat,moov,mdat,frames:frameIndex,...info};
fs.writeFileSync(out+'qa-report.json',JSON.stringify(result,null,2)+'\n');
console.log([v.codec_name,v.pix_fmt,v.width,v.height,v.avg_frame_rate,v.nb_frames,a.codec_name,a.sample_rate,a.channels,a.bit_rate,info.format.duration,info.format.size,result.faststart]);
if(!result.faststart||v.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||v.width!==1920||v.height!==1080||v.avg_frame_rate!=='30/1'||Number(v.nb_frames)!==1920||Number(info.format.size)>40000000||a.codec_name!=='aac'||a.sample_rate!=='48000'||a.channels!==2)throw Error('Unexpected encode');
if(process.argv.includes('--sheets')){
 fs.mkdirSync('preview',{recursive:true});
 ff('-i',folder+'/shot-%02d.png','-vf','scale=800:450:flags=lanczos,tile=2x3:padding=4:color=#445068','-q:v','2','preview/final-%d.jpg')
}
