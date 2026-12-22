<div align="center">

# 早点睡觉 · Zaodian Shuijiao

**面向深夜高频创作与 AI 心流人群的 Windows 极简暗夜防熬夜锁屏工具**

<p>
  <strong>简体中文</strong> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.en.md">English</a> ·
  <a href="./README.ja.md">日本語</a>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-5C7CFA?style=flat-square&logo=windows" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/Version-v1.2.1-73DACA?style=flat-square" alt="v1.2.1" />
  <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest"><img src="https://img.shields.io/github/v/release/FunkyTaff/zaodian-shuijiao?style=flat-square&color=7AA2F7&label=Release" alt="Latest Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-E0AF68?style=flat-square" alt="MIT License" /></a>
</p>

<a href="https://github.com/FunkyTaff/zaodian-shuijiao/raw/main/promo-video/output/zaodian-shuijiao-x-promo.mp4">
  <img src="./promo-video/output/readme-cover.jpg" alt="早点睡觉 v1.2.0 × 大睡理论演示视频封面" width="100%" />
</a>

<p>
  <sub>
    点击封面播放 49 秒「早点睡觉 × 大睡理论」产品演示视频（1080p MP4） ·
    <a href="./promo-video/output/zaodian-shuijiao-x-promo.mp4">查看仓库视频文件</a> ·
    <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest">免安装下载 Windows 版</a>
  </sub>
</p>

</div>

---

不追求「绝对越不了狱的电子牢笼」，而是通过 **倒推三段预警 → 5 分钟冷静期（灵感卸载 + 中文正念呼吸引导 + 轻音乐铺底）→ 清醒拷问 → 闹钟式阶梯贪睡与单任务承诺 → 白天中场休整 → 诚实睡眠账本与次日静置结算**，打断深夜「再跑一轮就睡」的成瘾循环，防止连续熬夜直至生病。

> 👉 **免安装直接下载**：前往 [GitHub Releases](https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest) 下载 Windows 便携版 `.exe` 或绿色解压版 `.zip`（无需安装、无需管理员权限、不修改系统注册表，始终保留 `Ctrl+Alt+Del` 与物理音量键安全兜底）。
>
> 📖 完整产品与跨端架构设计文档见 [docs/DESIGN.md](./docs/DESIGN.md)。

---

## 核心特性

- **像素夜班场景 & 「大睡理论」隐藏彩蛋（V1.2 新增）**：
  - **可互动的像素夜班陪伴**：新增可跳过/重看的 2.35 秒像素夜景开场封面；主面板内嵌呼呼大睡的像素橘猫（点击会睁眼冒爱心）与值守屏幕的夜班 Agent 机器人（点击会笑着招手）；冷静期完成与定时电源护航自动切换角色陪伴状态，静置 12 秒后自动渐暗并停止全部动画，窗口隐藏或移出视口自动暂停零空耗。偏好设置支持 **动态 / 静态 / 关闭** 三档及独立的启动封面与月亮轻音开关。
  - **五连点月亮彩蛋与防误触保护**：连续点击左上角月亮 Logo **5 次**响起五声琴音，弹出《大睡理论 · 桌面端践行认证》像素插画证书（按真实账本动态评定从「高危熬夜样本」到「大睡理论首席院士」称号、展示睡眠红利与大睡箴言）；拷问题库新增 3 道大睡理论灵魂拷问；彩蛋与白天「现在就睡」均带二次确认防误触锁死。
- **目标入睡时间倒推（默认提前 1 小时）**：设置工作日 / 周末目标入睡时间与睡前缓冲时长，自动倒推关电脑时间；进入 30 分钟预警窗口后自动锁定当晚时间表，防止临阵改表。
- **三段式非侵入预警**：
  - 剩余 30 分钟：屏幕边缘极轻暖色滤镜 + 角落轻提示（停止开新坑）。
  - 剩余 10 分钟：右下角交互卡片，内置快捷灵感框（`Ctrl+Enter` 直接存盘）。
  - 剩余 5 分钟：顶部居中常驻秒级倒数条，平滑收尾。
- **全屏冷静期 + 完整引导音频 + 全程常驻灵感投递箱**：
  - **100% 全屏覆盖（支持多显示器）**：隐藏主/副屏 Windows 任务栏并启用平衡模式键钩（拦截 `Win`、`Alt+Tab`、`Alt+Esc`、`Ctrl+Esc`，始终放行物理音量键与 `Ctrl+Alt+Del`，内置管道 + 父进程看门狗确保永不卡死键盘）。
  - **内置中/英双语离线引导音频 & 钢琴铺底**：内置 UCLA 正念中心官方普通话（《呼吸引导》5 分 33 秒 / 《身体扫描》4 分 09 秒）与英语原声（Diana Winston *Breathing Meditation* 5 分 31 秒 / *Short Body Scan* 2 分 44 秒），随界面语言自动切换；全程叠加低音量萨蒂《吉诺佩蒂第一号》轻音乐铺底，自动适配长音频完整放完并平滑 6 秒慢淡出再切静音，支持导入本地 `.mp3 / .ogg / .wav / .m4a / .flac` 以及「已困跳过引导直接着陆」。
  - **全程常驻灵感与每日日记**：锁屏任意阶段左下角均可随时记录突发灵感，自动写入本地 `inspirations/YYYY-MM-DD.md`；主面板支持「灵感流」与「每日日记（`journals/YYYY-MM-DD.md`，自动保存、状态标签、与睡眠账本日历互链并支持合并导出 Markdown）」。
- **双向同步 Windows 系统音量 & 入睡自动静音**：
  - 锁屏右上角与主面板均可实时拖动同步 Windows 系统主音量。
  - 进入冷静期自动取消静音并调至柔和引导音量 → 冷静期结束自动静音防消息吵醒 → 次日唤醒结算自动恢复睡前音量。
- **清醒拷问 + 闹钟式阶梯贪睡**：
  - 展示连续熬夜天数、当晚贪睡次数与累计透支分钟等现实冲击数据，随机抽题、禁粘贴、防灌水校验（架构预留 `IGatekeeperProvider` 供 V1.5 接入 AI 门卫）。
  - 通过后仅提供短时续命（第 1 阶 `10/15/20m` → 第 2 阶 `10/15m` + 30s 强制冷静 → 第 3 阶 `5/10m` + 60s 强制冷静），强制填写「唯一收尾承诺」，到期再次锁屏首屏贴脸追问。
- **睡眠 / 休眠 / 关机 & 后台任务定时电源护航**：
  - 明确区分 **睡眠（秒醒保现场）**、**休眠（断电零耗电且保现场）** 与二次确认 **关机**。
  - 后台有未跑完的 AI / 构建任务时，可设 `15 / 30 / 60 / 90 分钟` 或自定义定时睡眠/休眠/关机；倒计时期间启用 `powerSaveBlocker` 护航不提前中断任务，到点自动执行。
- **白天中场休整（护眼 + 起身 + 喝水 · 单节律不轰炸）**：
  - **短/长休循环**：单一计时器避免频繁弹窗，默认每 30 分钟触发（2 轮 30 秒不打断心流短休远眺护眼/喝水 → 第 3 轮 5 分钟彻底放松长休起身拉伸）；待还长休时若主动短休不会跳过长休，叉掉弹窗如实记为未休而不推进轮次。
  - **温和低打扰 + 主动休整遮罩**：打字心流间隙先显小胶囊、停手后柔和展开非抢焦点卡片并附单音轻提示；点击进入多屏暗夜休整遮罩（主屏倒计时、副屏极简暗屏、长休支持一键锁定 Windows），随时按 `Esc` 零阻力退出，也可切换为右下角小窗倒数。
  - **真实连续用屏与饮水防起夜**：阅读/等 AI 不误暂停、离开键鼠 ≥5 分钟自动重置并跨重启续接、概览同屏展示「当前连续用屏」与「今日累计用屏」；支持每日饮水杯数打卡（睡前 90 分钟自动停催防起夜）、一键专注免打扰，进入晚间 `WARN_30M` 自动静默退场。
- **诚实睡眠账本、漏打卡补录与次日单向诚实降级**：
  - 自动补齐未打开软件的空白日期为 **「未打卡（缺卡）」**，严格按连续自然日计算早睡连击（缺卡自动中断并纳入近 7 天/累计缺卡统计）；支持对缺卡日进行**诚实补录**，并支持对系统判定的早睡记录执行**单向诚实降级为熬夜**与备注（保留系统原判防洗白）。
- **双语界面切换（简体中文 / English）**：主窗口顶栏、偏好设置与系统托盘均可一键实时切换中/英文界面与语音引导。
- **默认折叠的 1:1 演练与浮窗预览**：主页底部默认收起保持界面极简，展开即可一键体验夜间全流程与白天休整浮窗（不污染真实账本）。

---

## 目录结构

```text
早点睡觉/
├── docs/DESIGN.md              # 产品与跨端架构设计文档
├── promo-video/                # 产品宣传演示视频工程、成品 MP4、封面与推文素材
├── .github/workflows/          # GitHub Actions CI & Windows 自动发版工作流
├── packages/core/              # 100% 平台无关纯 TypeScript 核心（跨端解耦）
│   └── src/
│       ├── schedule/           # 入睡时间倒推、工作日/周末调度、临阵改表锁定
│       ├── state-machine/      # 每晚状态流转与音频时长适配
│       ├── interrogation/      # 随机抽题、防灌水校验、预留 V1.5 IGatekeeperProvider
│       ├── snooze/             # 阶梯贪睡代价与单任务承诺校验
│       ├── audio/              # 冷静期音量 / 睡眠自动静音 / 次日恢复策略
│       ├── daytime/            # 白天中场休整（短/长休循环、活跃计时、空闲清零、饮水防起夜）
│       ├── ledger/             # 次日静置结算、漏打卡自动补全、连熬检测、应急逃生码（预留 V2.0 养成字段）
│       └── storage/            # 跨端仓储接口与 Markdown/同步事件协议
├── apps/desktop/               # Windows Electron + React + Tailwind 应用
│   ├── main/                   # 主进程（托盘、多屏锁屏、三段预警、powerMonitor、powerSaveBlocker）
│   ├── preload/                # 安全 IPC Bridge
│   ├── renderer/               # 极简暗夜 React UI + 双轨淡入淡出音频引擎
│   └── native-win/             # .NET 10 C# 辅助模块（WH_KEYBOARD_LL + 任务栏显隐 + Core Audio COM + 电源 API）
└── package.json                # npm workspaces 配置
```

---

## 本地开发与发版

### 前置环境
- Node.js >= 20（推荐 Node 24）
- .NET SDK 10（用于编译 `apps/desktop/native-win` 原生系统辅助模块）

### 常用命令

```bash
# 安装依赖
npm install

# 全量构建（core + WinLockHelper.exe + Electron + Renderer）
npm run build

# 启动生产版 / 开发热更新模式
npm start
npm run dev

# 类型检查与单元测试
npm run typecheck
npm test

# 打包 Windows 免安装便携版 exe 与绿色文件夹版
npm run package:win
```

### 自动发布 GitHub Release
推送符合 `v*` 格式的 Tag（例如 `git tag v1.2.1 && git push origin v1.2.1`），GitHub Actions 会自动在 `windows-latest` 上编译测试并发布便携版 `.exe` 与绿色版 `.zip` 到 Releases；也可在仓库 Actions 页面的 `Release Windows` 工作流中手动触发。

---

## 音频素材致谢

- **Erik Satie – *Gymnopédie No. 1***：公共领域钢琴独奏录音（Robin Alciatore via Musopen / Wikimedia Commons）。
- **中/英双语正念呼吸引导 & 身体扫描放松**：来自 [UCLA Mindful (MARC)](https://www.uclahealth.org/uclamindful/guided-meditations) 公开免费正念引导音频（Mandarin Chinese & English by Diana Winston）。

## License

[MIT](./LICENSE)
