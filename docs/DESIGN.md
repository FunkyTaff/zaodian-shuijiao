# 「早点睡觉」产品与技术架构设计文档（V1.0）

## 1. 产品定位与设计哲学

**产品名称**：早点睡觉  
**首发平台**：Windows 桌面端（优先本机落地，核心层跨端解耦，后续拓展至 Android）  
**视觉气质**：纯极简暗夜工具风（克制、冷静、低刺激；V1.0 聚焦睡眠账本、日历打卡与连续熬夜预警，养成玩法延后至 V2.0，但底层数据模型提前预留）

### 核心问题与设计原则
深夜高频创作或深度使用 AI 时，普通定时锁屏容易被肌肉记忆一键跳过，导致连续多晚熬夜直至身体生病。本工具遵循四条原则：

1. **高摩擦而非死牢笼**：不追求“绝对不可破解”，而是把“继续熬夜”变成一件高摩擦、需要直面现实数据的理性决策；任何情况下保留系统安全兜底（`Ctrl+Alt+Del` 与紧急逃生口）。
2. **保护心流着陆，消除借口**：通过 30/10/5 分钟阶梯预警避免突然断电式的逆反心理；锁屏内嵌免解锁「灵感投递箱」，直接拆掉“我就解开记一下点子”的借口。
3. **阻断连续熬夜连击**：允许通过受控「贪睡」救急收尾，但以递进门槛和连续熬夜警告死守底线，避免单次破戒演变成连续通宵。
4. **夜间极简，次日结算**：睡前不提供任何会让人上头的复杂交互；电脑实际静置/休眠达标后，次日打开再呈现睡眠账本与打卡结算。

---

## 2. 核心状态机与每晚主流程

```mermaid
stateDiagram-v2
    [*] --> IDLE: 白天正常使用
    IDLE --> WARN_30M: 距离关机时间 ≤ 30min
    WARN_30M --> WARN_10M: 距离关机时间 ≤ 10min
    WARN_10M --> WARN_5M: 距离关机时间 ≤ 5min
    WARN_5M --> COOLING: 到达关机时间（触发全屏锁屏）

    IDLE --> COOLING: 手动立即进入冷静期

    COOLING --> LOCKED_READY: 5分钟冷静期完成
    COOLING --> INTERROGATING: 冷静期内点击「退出锁屏」
    LOCKED_READY --> INTERROGATING: 冷静期后点击「退出锁屏」
    LOCKED_READY --> SLEEP_MONITORING: 保持锁屏 / 一键休眠 / 关机

    INTERROGATING --> COOLING: 放弃解锁（返回冷静期）
    INTERROGATING --> LOCKED_READY: 放弃解锁（冷静期已过）
    INTERROGATING --> SNOOZE_CONFIG: 拷问通过
    SNOOZE_CONFIG --> SNOOZING: 选定短时档位 + 写下单任务承诺

    SNOOZING --> SNOOZE_WARN: 剩余 ≤ 2min 轻量倒数
    SNOOZE_WARN --> SNOOZE_LOCKED: 贪睡到期（再次全屏锁屏 + 贴脸追问承诺）

    SNOOZE_LOCKED --> INTERROGATING: 再次申请续命（门槛升级）
    SNOOZE_LOCKED --> SLEEP_MONITORING: 确认收手 / 一键休眠 / 关机

    SLEEP_MONITORING --> MORNING_SETTLEMENT: 静置/休眠达标且次日唤醒
    MORNING_SETTLEMENT --> IDLE: 结算完成，归档至睡眠账本
```

---

## 3. V1.0 核心功能模块详细规格

### 3.1 时间倒推与作息调度
- **倒推公式**：`关电脑时间 = 目标入睡时间 - 睡前缓冲时长`（缓冲默认 60 分钟 / 1 小时，支持 15–120 分钟调节）。
- **作息规则**：
  - 支持区分「工作日」与「周末」两套入睡时间。
  - 支持「今晚临时提前/延后一次」（仅限未进入预警前修改，一旦进入 `WARN_30M` 锁定当晚时间表，防止临阵改表绕过）。
  - 支持托盘一键「现在就睡」（直接进入冷静期）。

### 3.2 三段式着陆预警（30 / 10 / 5 分钟）
所有提醒均采用自定义置顶非抢焦点浮窗（避免 Windows 原生 Toast 被一键忽略），按阶段逐级增强存在感：

| 阶段 | 触发时机 | 视觉形态 | 核心交互 |
| :--- | :--- | :--- | :--- |
| **一段预警** | 剩余 30 分钟 | 屏幕边缘极轻暖色滤镜（可开关）+ 角落细条浮窗（8 秒后自动收起为微小角标） | 提示「停止开新坑，准备规划收尾」 |
| **二段预警** | 剩余 10 分钟 | 屏幕右下角中等卡片，**内嵌快捷灵感输入框** | 提示保存代码/进度；支持直接输入未完灵感并按 `Ctrl+Enter` 存盘 |
| **三段预警** | 剩余 5 分钟 | 屏幕顶部居中极简常驻倒数条（不可关闭，可半透明防遮挡） | 实时精确到秒倒数，进入最终保存与提交阶段 |

### 3.3 5 分钟冷静期全屏锁屏
到达关电脑时间后，自动在**所有已连接显示器**上铺开全屏暗夜锁屏层（主屏显示交互，副屏显示极简暗夜呼吸光晕/时间，避免分心）：

1. **阶段一：思维卸载（默认前 60 秒，可提前跳过进入呼吸）**
   - 屏幕中央展示极简「灵感投递箱」输入框。
   - 输入内容实时持久化为本地 Markdown（如 `inspirations/YYYY-MM-DD.md`）并写入数据库，次日可一键在默认编辑器或主界面查看，彻底消除“解开电脑记一下”的理由。
2. **阶段二：神经降频（后 240 秒，长语音自动完整播完）**
   - 极简低亮度视觉呼吸环（默认 `吸气 4s - 屏息 4s - 呼气 6s` 节拍，可调）。
   - 内置 3 套离线音频 + 自定义本地音频导入：
     - UCLA 正念官方普通话《呼吸引导》（5 分 33 秒）
     - UCLA 正念官方普通话《身体扫描放松》（4 分 09 秒）
     - 萨蒂《吉诺佩蒂第一号》公共领域钢琴轻音乐（3 分 03 秒循环）
     - 极简合成呼吸提示音 / 自定义本地音频（MP3/OGG/WAV/M4A/FLAC）
   - 播放中文语音引导时底层自动叠加低音量钢琴轻音乐铺底，语音静默留白或结束后平滑渐强续接，绝不戛然而止；且冷静期通过锚定 `coolingEndsAt` 自动适配长语音完整时长（切换曲目绝不回缩跳过冷静期），结束后平滑淡出再自动静音。
3. **全程常驻「灵感投递箱」与系统音量微控件**
   - **全程常驻灵感盒子**：除阶段一中央展示外，在呼吸引导、晚安着陆、贪睡追问、静置监控的全程左下角均常驻低调「灵感投递箱」按钮，随时点开记录突发灵感不中断音频（Android 端亦强制保留此能力）。
   - **右上角系统音量条**：常驻极简系统音量滑块 + 一键静音按钮，与 Windows 主音量实时双向同步。
4. **冷静期终点（关键防破功 + 自动静音 + 睡眠/休眠/关机 + 定时电源护航）**
   - 冷静期走完后**不会自动解锁**；若开启「冷静期结束自动静音」（默认开启），自动将系统主音量设为静音。
   - 界面转为「晚安着陆态」，明确区分三种电源状态并提供：
     - **立刻睡眠（Sleep）**：低功耗待机，次日 1–2 秒秒醒并保留全部窗口；
     - **休眠断电（Hibernate）**：内存写盘后彻底断电零耗电，次日开机恢复全部窗口；
     - **保持静音锁屏 / 锁定 Windows**；
     - **彻底关机（Shutdown，带二次确认防误触）**；
     - **后台任务定时电源护航**：面向未跑完的 AI / 构建任务，支持 `15/30/60/90 分钟` 或自定义时长后自动执行「睡眠 / 休眠 / 关机」；倒计时期间启用 `powerSaveBlocker` 防止系统提前中断任务，到点自动释放并执行。
   - 下方保留低调的「仍有急事，申请退出锁屏」入口（依然需要走清醒拷问）。

### 3.4 清醒拷问机制（高摩擦解锁障碍）
当用户在冷静期内、冷静期后或二次锁屏时点击「申请退出锁屏」，进入拷问页：

- **现实状态冲击区（顶部固定）**：
  - 展示客观刺痛数据，例如：`连续熬夜第 3 晚`、`今晚已贪睡 2 次（累计透支 30 分钟）`、`本周总透支 115 分钟`。
  - 若最近 7 天有“生病/极度疲惫时写下的自留警句”，优先高亮置顶。
- **防脱敏题库**：
  - 预置精选默认题库（约 12 题，覆盖创作冲动、明日精力、身体透支等维度）。
  - 用户可在白天清醒或熬夜疲惫时随时增删题目、标记“高冲击题目”。
  - 每次触发解锁从题库**随机抽取 N 题**（默认第 1 次抽 2 题），避免肌肉记忆背答案。
- **防敷衍校验**：
  - 禁用输入框的粘贴（`Ctrl+V` / 右键粘贴 / 拖拽文本）。
  - 限制单题最低有效字数（去除空格、纯重复字符如 `aaaa` / `1111` 校验）。
  - 所有回答永久归档进当晚的「熬夜审讯记录」，白天复盘时可回看自己半夜写下的离谱借口。
- **V1.5 AI 门卫接口预留**：
  - Core 层抽象 `InterrogationProvider` 接口：
    - V1.0 默认实现：`LocalQuestionBankProvider`（本地随机抽题 + 规则校验）。
    - V1.5 可直接扩展：`AiGatekeeperProvider`（把历史熬夜数据 + 用户理由发给 LLM 追问，断网自动回退本地实现）。

### 3.5 闹钟式贪睡续命（阶梯代价 + 单任务承诺）
通过拷问后进入「贪睡配置」，**不提供“今晚彻底放行”选项**：

| 当晚第 N 次贪睡 | 可选延时档位 | 触发本轮所需拷问门槛 | 额外约束 |
| :--- | :--- | :--- | :--- |
| **第 1 次** | `10 / 15 / 20 分钟` | 2 题，每题 ≥ 20 字 | 填写「本次唯一收尾承诺」（≥ 6 字） |
| **第 2 次** | `10 / 15 分钟` | 3 题，每题 ≥ 30 字 | 填写承诺 + 提交后强制 30 秒静默冷静读条 |
| **第 3 次及以上** | `5 / 10 分钟` | 4 题，每题 ≥ 40 字 | 填写承诺 + 提交后强制 60 秒静默冷静读条 + 强红字连熬风险提示 |

- **二次预警**：距离本次贪睡到期还剩 **2 分钟** 时，顶部出现轻量倒数条。
- **承诺贴脸追问**：贪睡时间一到再次全屏锁屏，首屏最显眼处展示用户十几分钟前写下的承诺：
  > 「你刚才说只做这一件事：*“只跑完当前一轮并提交”* —— 做完了吗？」
  > 提供两个选项：**「做完了，立刻去睡（休眠/锁屏）」** / **「还没完，再次申请续命」**。

### 3.6 睡眠账本、次日结算与无痛状态机制
- **静置/睡眠验收判定**：
  - 当进入 `SLEEP_MONITORING` 后，记录锁屏/休眠起始时间 `sleepStartAt`。
  - 监听 Windows 电源休眠（`suspend`）、唤醒（`resume`）、系统锁屏及应用退出重启事件。
  - 次日唤醒/开机时，若 `(wakeAt - sleepStartAt)` 满足最低夜间静置时长（默认 ≥ 4 小时，可配置），且期间无未授权解锁，则判定为有效睡眠并生成当晚记录：
    - **完美早睡（绿）**：零贪睡且完成冷静期。
    - **及时收手（黄）**：贪睡 1 次后按时收手。
    - **熬夜透支（橙/红）**：贪睡 ≥ 2 次、超时超过阈值，或检测到夜间强杀进程。
- **睡眠账本仪表盘（极简工具风）**：
  - **月度打卡日历热力图**：一眼看到本月早睡/熬夜分布。
  - **核心指标卡**：当前连续早睡天数、当前连续熬夜警告天数（连熬 ≥ 2 晚亮橙/红警示）、本周透支总时长。
  - **灵感投递箱回顾**：按日期列出昨晚在 10 分钟预警和冷静期写下的所有灵感，支持一键复制或打开本地 Markdown 文件。
  - **清醒留题快捷入口**：首页常驻「此刻很累？给今晚的自己留一句拷问」快捷卡片。
  - **V2.0 养成预留**：每日结算表预留 `settlementTier`（`perfect` / `recovered` / `overdraft`）与 `rewardClaimed` 字段，未来上线宠物/小岛盲盒时可直接基于历史账本无缝激活。

### 3.7 系统音量同步与睡眠静音自动化
兼顾「5 分钟冷静期引导需要清晰柔和的声音」与「睡觉时彻底静音防打扰」的双重诉求：

- **两处音量控制入口（双向同步系统主音量）**：
  1. **主界面设置页 / 托盘快捷面板**：可随时拖动调节当前系统主音量、试听冷静期引导音，并配置自动化策略。
  2. **锁屏冷静期界面角落**：内置极简音量条与一键静音开关，拖动时直接修改 Windows 系统主音量；同时监听外部系统音量变化（如键盘/耳机物理音量键），UI 滑块实时同步。
- **三段自动化策略（均可自由开关）**：
  1. **进入冷静期时**：先快照记录当前系统原始音量与静音状态，然后自动解除静音并将系统音量调整为「冷静期引导音量」（默认 `35%`，可调），确保呼吸引导有声且不刺耳。
  2. **冷静期结束 / 进入睡眠静置时**：自动将系统主音量**静音**（`mute = true`），防止半夜后台软件通知声打断睡眠。
  3. **次日唤醒结算 / 退出锁屏时**：可选择自动恢复进入冷静期前的原始系统音量（默认开启），也可保持静音待白天手动开启。

---

## 4. Windows 平衡模式锁屏与防绕过技术方案

### 4.1 多屏全屏覆盖
- 主进程使用 Electron `screen.getAllDisplays()` 获取所有显示器边界，为每个显示器创建独立的无边框全屏 `BrowserWindow`：
  - `fullscreen: true`、`kiosk: true`、`frame: false`、`skipTaskbar: true`、`closable: false`、`minimizable: false`、`movable: false`、`resizable: true`（Windows 11 下须保持 `resizable: true` 以免窗口被系统限制在任务栏上方）。
  - `setAlwaysOnTop(true, 'screen-saver', 1)` 置顶至最高系统层，并配合 `WinLockHelper` 隐藏主/副屏任务栏，实现 100% 全屏覆盖。
  - 监听 `display-added` / `display-removed` / `display-metrics-changed`，插拔显示器时动态同步补齐锁屏窗口。
  - 屏蔽窗口内 `before-input-event` 中的 `Alt+F4`、`Ctrl+W`、`F11`、`Escape`、`Ctrl+R`、`F12`（非开发模式）。

### 4.2 Win32 低级键盘钩子（可选开关，平衡模式默认开启）
为了拦截 `Win` 键、`Alt+Tab`、`Alt+Esc`、`Ctrl+Esc`，同时**避免依赖繁重的 Visual Studio C++ 编译环境（node-gyp）**：

- 方案：内置一个极轻量的 **C# (.NET) 原生辅助模块 `win-lock-helper`**（本机已安装 `.NET 10` SDK，开发态与打包态都极其稳定），由 Electron 主进程在进入锁屏态时拉起并通过 `stdin/stdout` JSON 协议通信，退出锁屏时立刻优雅释放钩子并退出。
- **安全边界（铁律）**：
  1. 仅使用用户态 `SetWindowsHookEx(WH_KEYBOARD_LL)`，不注入驱动、不改注册表、不破坏系统稳定性。
  2. 永远**不拦截** `Ctrl+Alt+Del`（Windows 内核层安全注意序列，天然兜底），同时**显式放行**多媒体音量键（`VK_VOLUME_UP`、`VK_VOLUME_DOWN`、`VK_VOLUME_MUTE`），锁屏时键盘/耳机物理调音量照常生效。
  3. 看门狗机制：如果 Electron 主进程意外崩溃导致 stdin 管道断开，`win-lock-helper` 在 500ms 内自动卸载键盘钩子并退出，**绝不会导致键盘卡死**。
- **隐藏紧急退出兜底**：
  - 锁屏页右下角提供极隐蔽的紧急逃生入口（连续点击 5 次后需长按 5 秒，并输入屏幕提示的 8 位随机应急码），用于真正的突发急事；触发后会卸载钩子、退出锁屏，并在睡眠账本中标记为「紧急逃生」。

### 4.3 电源管理、系统音量同步与进程保护
- **开机自启与托盘常驻**：通过 Electron `app.setLoginItemSettings` 支持开机静默驻留系统托盘；点击主窗口关闭按钮默认最小化到托盘。
- **系统音量原生双向同步（Core Audio COM）**：在 `WinLockHelper` 中直接通过 Windows 内置 Core Audio COM 接口（`IMMDeviceEnumerator` + `IAudioEndpointVolume` + `IAudioEndpointVolumeCallback`）实现零额外依赖的系统主音量读写、静音切换与变更事件实时推送（无须 `node-gyp` 或第三方命令行工具）。
- **主/副屏任务栏显隐**：进入锁屏时隐藏 `Shell_TrayWnd` 与 `Shell_SecondaryTrayWnd`，退出锁屏或主进程异常断开时由看门狗自动恢复显示。
- **一键睡眠 / 休眠 / 关机 / 系统锁屏**：通过 `WinLockHelper` 调用 Win32 `SetSuspendState(false, false, false)`（睡眠）、`SetSuspendState(true, false, false)`（休眠）、`shutdown.exe /s /t 0`（二次确认关机）或 `LockWorkStation()`（系统锁屏）。
- **异常强杀记录**：进入锁屏态时在本地写入 `active_session.lock` 心跳状态；若被任务管理器强杀，下次启动检测到未正常闭环的夜间会话，自动记入账本为「中断/强退」，不做流氓守护进程复活（避免烦人或被杀毒误报），用真实记录形成心理约束。

---

## 5. 跨端演进架构（Windows → Android）

采用 Monorepo 分层设计，将「产品大脑」与「平台外壳」彻底解耦：

```text
早点睡觉/
├── docs/
│   └── DESIGN.md                  # 本设计文档
├── packages/
│   └── core/                      # 100% 平台无关纯 TypeScript 核心
│       ├── schedule/              # 入睡时间倒推、工作日/周末调度、三段预警计算
│       ├── state-machine/         # 每晚状态流转（纯函数，易于单测与时间快进模拟）
│       ├── interrogation/         # 题库抽题、防敷衍校验、IGatekeeperProvider 接口
│       ├── snooze/                # 贪睡阶梯代价策略、单任务承诺模型
│       ├── ledger/                # 睡眠账本计算、连熬检测、次日静置结算（预留 V2.0 养成钩子）
│       ├── audio/                 # 音量自动化策略（冷静期音量 / 睡眠静音 / 次日恢复）与 ISystemAudioBridge 接口
│       └── storage/               # 统一仓储接口（Repository Interface）与同步事件模型
├── apps/
│   ├── desktop/                   # Windows Electron + React + Tailwind 应用
│   │   ├── main/                  # Electron 主进程（托盘、多屏窗口管理、powerMonitor、SQLite/JSON 存储）
│   │   ├── preload/               # 安全 IPC Bridge
│   │   ├── renderer/              # React + TypeScript 暗夜极简 UI（主面板 / 预警浮窗 / 全屏锁屏）
│   │   └── native-win/            # 轻量 .NET C# 辅助程序（WH_KEYBOARD_LL 钩子 + Core Audio 系统音量同步 + 休眠 API + 看门狗）
│   └── android/                   # [后续规划] Android 端
│                                  # 复用 packages/core + 同一套同步 Schema
│                                  # 原生层对接 SYSTEM_ALERT_WINDOW 悬浮锁屏 + AccessibilityService + AudioManager 音量/静音同步
└── package.json                   # npm workspaces 配置
```

### 下一阶段：Android 端对接与复用清单
Windows V1.0 已于 GitHub `v1.0.0` 正式交付。启动 `apps/android` 开发时，以下核心资产与契约已全部就绪：

1. **可直接复用的核心逻辑（`packages/core`）**：
   - `resolveNightSchedule` / `canModifyTonightOverride`（入睡倒推 1 小时、工作日/周末与 30m 临阵锁定）
   - `tickNightSession` / `computeCoolingProgress` / `adjustCoolingForTrackSwitch`（完整夜间状态机与音频时长锚定）
   - `validateInterrogationAnswer` / `pickInterrogationQuestions` / `IGatekeeperProvider`（清醒拷问防灌水与未来 AI 门卫接口）
   - `getSnoozeTierPolicy` / `validateSnoozeCommitment`（阶梯贪睡与单任务承诺）
   - `planAudioOnEnterCooling` / `planAudioOnSleepReady` / `planAudioOnWakeOrExit` / `ISystemAudioBridge`（冷静期音量 / 入睡静音 / 次日恢复策略）
   - `settleNightSession` / `computeLedgerStats` / `IAppRepository` / `SyncEvent`（睡眠账本、连熬警告与双端事件同步模型）
2. **共享音频资源**：
   - 现有 3 套离线音频（`mandarin-breathing.mp3`、`mandarin-bodyscan.mp3`、`piano-gymnopedie.ogg`）位于 `apps/desktop/renderer/public/audio/`，开发 Android 端时可复用同一套音频与双轨钢琴铺底体验。
3. **Android 原生层核心能力映射**：
   - **锁屏覆盖与防逃逸**：`SYSTEM_ALERT_WINDOW` 全屏悬浮窗 + `AccessibilityService`（或 `UsageStatsManager`）监测切出高上头 App 时自动拉回锁屏；保留拨号/紧急呼叫兜底。
   - **音量与静音自动化**：对接 `AudioManager`（`STREAM_MUSIC` 引导音量调节）与 `NotificationManager`（睡后自动勿扰/静音、次日恢复）。
   - **全程常驻灵感投递箱**：锁屏任意阶段保留常驻灵感输入（后续可加语音转文字极速记录），并通过 `SyncEvent` 与 Windows 端双向汇总。
   - **保活与静置验收**：前台通知服务（Foreground Service）+ `BroadcastReceiver` 监听息屏/亮屏时间，次日亮屏自动结算。

---

## 6. 视觉与交互基调（纯极简暗夜风）

- **色彩系统**：
  - 深空炭黑底色（`#0B0D12`）、微灰卡片层（`#131720`）、细边框（`rgba(255,255,255,0.08)`）。
  - 冷静态/呼吸引导：低饱和冰蓝灰（`#7AA2F7` / `#5C7CFA` 柔和渐变）。
  - 预警与透支态：琥珀暖黄（`#E0AF68`）→ 警示赤红（`#F7768E`），只在连熬或多次贪睡时出现，增强对比冲击力。
  - 完美早睡：柔和松石绿（`#73DACA`）。
- **字体排版**：无衬线正文 + 等宽数字（`tabular-nums`）显示所有倒计时与透支统计，防止秒数跳动。

---

## 7. 开发里程碑与当前进度

### Windows V1.0（已完成 · 已发布 GitHub Release `v1.0.0`）
- [x] **Milestone 1：工程底座与 Core 状态机** — npm workspaces、`packages/core` 全模块及 13 项单元测试通过。
- [x] **Milestone 2：桌面端主面板与托盘常驻** — Electron + Vite + React + Tailwind 极简暗夜 UI、睡眠账本日历、灵感 Markdown 投递箱、题库与偏好设置。
- [x] **Milestone 3：三段预警与多屏冷静期** — 30/10/5m 分层浮窗与边缘暖色滤镜、多屏全屏冷静期、内置中文呼吸引导/身体扫描 + 萨蒂钢琴双轨铺底 + 自定义本地音频、全程常驻灵感投递箱。
- [x] **Milestone 4：清醒拷问、阶梯贪睡与 Windows 平衡锁护** — 拷问页（禁粘贴/防灌水/连熬冲击）、阶梯贪睡与单任务承诺回放、`WinLockHelper`（`WH_KEYBOARD_LL` + 任务栏显隐 + Core Audio 双向音量同步 + 睡眠/休眠/关机 API + 管道与父进程看门狗）、`powerSaveBlocker` 后台任务定时护航、次日静置结算。
- [x] **Milestone 5：白天 1:1 完整演练模式与免安装发版** — 1:1 真实体验演练模式、GitHub Actions CI & Windows 自动发版工作流，已输出免安装便携版 `.exe` 与绿色版 `.zip`。

### 下一阶段规划
- [ ] **Android V1.0**：新建 `apps/android`，复用 `packages/core` 状态机与音频策略，落地 Android 悬浮锁屏、应用拦截、音量/勿扰联动、全程灵感投递箱与基础睡眠账本。
- [ ] **PC ↔ Android 双端联动**：基于 `SyncEvent` 协议实现电脑锁屏触发手机门禁、手机灵感次日同步回电脑。
- [ ] **V1.5 / V2.0**：接入 `IGatekeeperProvider` AI 门卫辩论审核；基于预留 `settlementTier` 上线次日开盲盒无痛养成。
