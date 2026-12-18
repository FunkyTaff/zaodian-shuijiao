# 早点睡觉 · Windows v1.1.1 宣传视频

成片位于 [output/zaodian-shuijiao-x-promo.mp4](output/zaodian-shuijiao-x-promo.mp4)。[封面](output/thumbnail.png)、[中英文推文](output/x-post-copy.md)、[成片抽帧](output/qa-frames/)和 [ffprobe 数据与帧号索引](output/qa-report.json) 一并保留。

## 复现

在 Windows 上安装 Node.js 20 或更高版本、本机 Chrome、FFmpeg 和 ffprobe。本片使用 Microsoft YaHei UI、Segoe UI 和 Cascadia Mono。在本目录执行下面的命令。若 Chrome 使用非默认路径，将 CHROME 环境变量设为其可执行文件的绝对路径。

```powershell
npm ci
npm run preview
npm run render
npm run qa
```

预览单个时刻可以使用 `node render.cjs preview 21.5 23.8 55`。渲染器按帧号驱动 Canvas，图像经内存管道交给 FFmpeg。音效由 audio.cjs 直接生成双声道 PCM。不会产生整片的逐帧图片。QA 脚本从编码后的 MP4 提取首尾帧及各幕代表帧。使用 `node qa.cjs --sheets` 可另生成检查用拼图。

## 时间轴

| 时间（秒） | 画面 |
| --- | --- |
| 0–5 | 再跑一轮就睡，深夜时钟加速 |
| 5–8.5 | 月牙图形与产品亮相 |
| 8.5–12 | 工作日 23:30 入睡，倒推到 22:30 锁屏 |
| 12–21 | 30、10、5 分钟预警，输入与投递灵感 |
| 21–25.5 | 主副屏锁定，思维卸载与本地 Markdown |
| 25.5–31.5 | 4-4-6 呼吸引导节选、音量与常驻灵感入口 |
| 31.5–35.5 | 自动静音与后台任务定时电源 |
| 35.5–40 | 现实状态与清醒拷问 |
| 40–44.5 | 阶梯贪睡与单任务承诺 |
| 44.5–47.5 | 再次锁屏，追问承诺 |
| 47.5–53 | 白天主动休整与饮水打卡 |
| 53–58 | 月度打卡日历与缺卡补录 |
| 58–64 | GitHub Releases 下载指引 |

## 素材与边界

- 画面依据仓库 Windows 端界面和核心状态机重绘，按信息流阅读距离放大、裁切和编排。非实机录屏。时钟、编辑器、账本和键入内容为示例，操作等待时间经过压缩。未在本机触发锁屏、系统静音或电源操作。
- 按 packages/core/src/defaults.ts 和 state-machine/nightMachine.ts，基础冷静期为 5 分钟。默认普通话引导包含 333 秒录音及 3 秒余韵，加上 60 秒思维卸载，演示总计时从 06:36 开始。成片仅展示引导模式，未使用 UCLA 人声录音。
- 配乐为仓库内 piano-gymnopedie.ogg，Erik Satie《吉诺佩蒂第一号》，Robin Alciatore 演奏。图标来自桌面端 build/icon.ico 与 Lucide。封面及月牙、轨迹、波纹均由 film.js 绘制。
- 该目录自带依赖锁文件，与桌面端构建隔离。发布操作未执行。

## 交付验收

- ffprobe 读到 64.000 秒、1,920 帧、1920 × 1080、恒定 30 fps、H.264 High 4.1、yuv420p、BT.709。AAC-LC 双声道 48 kHz，目标 192 kb/s，实测平均 195,868 b/s。文件共 33,716,697 字节。moov 偏移 36，早于 mdat 的 72,184。
- 已从 MP4 抽取并查看 22 张 PNG，并检查原尺寸封面。首尾均为完整构图，未见文字乱码、溢出、意外重叠或黑屏。卡片展开过程中曾出现的按钮越界已在编码前修正。
- 全片解码完成，未检出黑场。24.70–25.53 秒和 46.20–47.53 秒为投递成功与承诺追问的阅读停留。混音综合响度 -25.5 LUFS，真峰值 -9.0 dBTP。
- 本机 Chrome 159 静音播放并跳转至 0、15、27、38、55、63.5 秒，尾帧正常结束，无媒体错误。可运行 `node playback.cjs` 重测。未在 X 上传或测试平台转码。
- 成片 SHA-256 为 `746AF1133984968E5401B09353E86D1FBCED4F58FA0E47569FE2C6D0B6DA00D3`。

