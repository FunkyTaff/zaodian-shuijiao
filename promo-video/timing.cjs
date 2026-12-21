// Integer frames avoid drift between the score, animation, poster and validation passes.
const fps=30,frames=1480
const timeline=[
 [0,'大睡理论 · 像素夜班'],[100,'定时电源 · 选择 60 分钟后休眠'],
 [280,'静音锁屏 · 后台任务护航'],[380,'30 分钟预警'],[460,'10 分钟预警 · 灵感封存'],
 [600,'5 分钟倒数'],[660,'全屏冷静期 · 呼吸引导节选'],[800,'清醒拷问'],
 [940,'主面板左上角月亮 · 连点五下'],[1040,'连熬两晚 · 高危熬夜样本'],
 [1120,'睡眠账本 · 七晚早睡'],[1180,'首席院士 · 换一句与立刻践行大睡'],[1320,'开源下载']
]
const qaFrames=[0,51,134,174,223,255,329,426,483,518,570,639,712,772,864,911,951,1001,1024,1082,1174,1218,1259,1303,1398,1479]
module.exports={fps,frames,seconds:frames/fps,timeline,qaFrames}
