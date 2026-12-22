<div align="center">

# 早點睡覺 · Zaodian Shuijiao

**面向深夜高頻創作與 AI 心流族群的 Windows 極簡暗夜防熬夜鎖屏工具**

<p>
  <a href="./README.md">简体中文</a> ·
  <strong>繁體中文</strong> ·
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
  <img src="./promo-video/output/readme-cover.jpg" alt="早點睡覺 v1.2.0 × 大睡理論演示影片封面" width="100%" />
</a>

<p>
  <sub>
    點擊封面播放 49 秒「早點睡覺 × 大睡理論」產品演示影片（1080p MP4） ·
    <a href="./promo-video/output/zaodian-shuijiao-x-promo.mp4">檢視儲存庫影片檔</a> ·
    <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest">免安裝下載 Windows 版</a>
  </sub>
</p>

</div>

---

不追求「絕對越不了獄的電子牢籠」，而是透過 **倒推三段預警 → 5 分鐘冷靜期（靈感卸載 + 中文正念呼吸引導 + 輕音樂鋪底）→ 清醒拷問 → 鬧鐘式階梯貪睡與單任務承諾 → 白天中場休整 → 誠實睡眠帳本與次日靜置結算**，打斷深夜「再跑一輪就睡」的成癮循環，防止連續熬夜直到生病。

> 👉 **免安裝直接下載**：前往 [GitHub Releases](https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest) 下載 Windows 可攜版 `.exe` 或綠色解壓版 `.zip`（免安裝、免系統管理員權限、不修改登錄檔，始終保留 `Ctrl+Alt+Del` 與實體音量鍵安全兜底）。
>
> 📖 完整產品與跨端架構設計文件見 [docs/DESIGN.md](./docs/DESIGN.md)。

---

## 核心特色

- **像素夜班場景 & 「大睡理論」隱藏彩蛋（V1.2 新增）**：
  - **可互動的像素夜班陪伴**：新增可跳過/重看的 2.35 秒像素夜景開場封面；主面板內嵌熟睡像素橘貓（點擊會睜眼冒愛心）與值守螢幕的夜班 Agent 機器人（點擊會笑著招手）；冷靜期完成與定時電源護航自動聯動角色狀態，靜置 12 秒後自動漸暗並停止全部動畫，視窗隱藏自動暫停不耗電。偏好設定支援 **動態 / 靜態 / 關閉** 三檔及獨立的啟動封面與月亮輕音開關。
  - **五連點月亮彩蛋與防誤觸保護**：連點左上角月亮 Logo **5 次**響起五聲琴音，彈出《大睡理論 · 桌面端實踐認證》像素插畫證書（依真實帳本動態評定稱號並輪播大睡箴言）；拷問題庫新增 3 道大睡理論靈魂拷問；彩蛋與白天「現在就睡」皆具備二次確認防誤觸鎖死。
- **目標入睡時間倒推（預設提前 1 小時）**：設定平日 / 週末目標入睡時間與睡前緩衝時長，自動倒推關電腦時間；進入 30 分鐘預警視窗後自動鎖定當晚時間表，防止臨陣改表。
- **三段式非侵入預警**：
  - 剩餘 30 分鐘：螢幕邊緣極輕暖色濾鏡 + 角落輕提示（停止開新坑）。
  - 剩餘 10 分鐘：右下角互動卡片，內建快捷靈感框（`Ctrl+Enter` 直接存檔）。
  - 剩餘 5 分鐘：頂部置中常駐秒級倒數條，平滑收尾。
- **全螢幕冷靜期 + 完整引導音訊 + 全程常駐靈感投遞箱**：
  - **100% 全螢幕覆蓋（支援多顯示器）**：隱藏主/副螢幕 Windows 工作列並啟用平衡模式鍵盤鉤子（攔截 `Win`、`Alt+Tab`、`Alt+Esc`、`Ctrl+Esc`，始終放行實體音量鍵與 `Ctrl+Alt+Del`，內建管線 + 父行程看門狗確保永不卡死鍵盤）。
  - **內建離線引導音訊 & 鋼琴鋪底**：內建 UCLA 正念中心官方中文《呼吸引導》（5 分 33 秒）與《身體掃描》（4 分 09 秒），全程疊加低音量薩蒂《吉諾佩蒂第一號》輕音樂鋪底；自動適配長音訊完整播放不掐斷，並支援匯入本機 `.mp3 / .ogg / .wav / .m4a / .flac`。
  - **全程常駐靈感投遞箱**：鎖屏任意階段左下角皆可隨時記錄突發靈感，自動寫入本機 `inspirations/YYYY-MM-DD.md`，不用掏手機或解鎖電腦。
- **雙向同步 Windows 系統音量 & 入睡自動靜音**：
  - 鎖屏右上角與主面板皆可即時拖曳同步 Windows 系統主音量。
  - 進入冷靜期自動取消靜音並調至柔和引導音量 → 冷靜期結束自動靜音防訊息吵醒 → 次日喚醒結算自動恢復睡前音量。
- **清醒拷問 + 鬧鐘式階梯貪睡**：
  - 顯示連續熬夜天數、當晚貪睡次數與累計透支分鐘等現實衝擊數據，隨機抽題、禁貼上、防灌水校驗（架構預留 `IGatekeeperProvider` 供 V1.5 接入 AI 門衛）。
  - 通過後僅提供短時續命（第 1 階 `10/15/20m` → 第 2 階 `10/15m` + 30s 強制冷靜 → 第 3 階 `5/10m` + 60s 強制冷靜），強制填寫「唯一收尾承諾」，到期再次鎖屏首屏貼臉追問。
- **睡眠 / 休眠 / 關機 & 背景任務定時電源護航**：
  - 明確區分 **睡眠（秒醒保現場）**、**休眠（斷電零耗電且保現場）** 與二次確認 **關機**。
  - 背景有未跑完的 AI / 建置任務時，可設 `15 / 30 / 60 / 90 分鐘` 或自訂定時睡眠/休眠/關機；倒數期間啟用 `powerSaveBlocker` 護航不提前中斷任務，到點自動執行。
- **白天中場休整（護眼 + 起身 + 喝水 · 單節律不轟炸）**：
  - **短/長休循環**：單一計時器避免頻繁彈窗，預設每 30 分鐘觸發（2 輪 30 秒不打斷心流短休遠眺護眼/喝水 → 第 3 輪 5 分鐘徹底放鬆長休起身伸展）；待還長休時若主動短休不會跳過長休，關閉彈窗如實記為未休而不推進輪次。
  - **溫和低打擾 + 主動休整遮罩**：打字心流間隙先顯示小膠囊、停手後柔和展開非搶焦點卡片並附單音輕提示；點擊進入多螢幕暗夜休整遮罩（主螢幕倒數、副螢幕極簡暗屏、長休支援一鍵鎖定 Windows），隨時按 `Esc` 零阻力退出，也可切換為右下角小視窗倒數。
  - **真實連續用屏與飲水防起夜**：閱讀/等 AI 不誤暫停、離開鍵鼠 ≥5 分鐘自動重置並跨重啟續接、概覽同屏展示「目前連續用屏」與「今日累計用屏」；支援每日飲水杯數打卡（睡前 90 分鐘自動停催防起夜）、一鍵專注免打擾，進入晚間 `WARN_30M` 自動靜默退場。
- **誠實睡眠帳本、漏打卡補錄與次日單向誠實降級**：
  - 自動補齊未開啟軟體的空白日期為 **「未打卡（缺卡）」**，嚴格按連續自然日計算早睡連擊；支援對缺卡日進行**誠實補錄**，並支援將系統判定的早睡單向**如實降級為熬夜**並填寫備註（保留系統原判、禁止將熬夜洗白）。
- **每日日記與雙語介面切換（简体中文 / English）**：整合碎片靈感與每日日記（`journals/YYYY-MM-DD.md` 同步與合併匯出），支援即時切換中/英文介面及 UCLA 雙語正念引導音訊。
- **預設折疊的 1:1 演練與浮窗預覽**：主頁底部預設收起保持介面極簡，展開即可一鍵體驗夜間全流程與白天休整浮窗（不污染真實帳本）。

---

## 目錄結構

```text
早点睡觉/
├── docs/DESIGN.md              # 產品與跨端架構設計文件
├── promo-video/                # 產品宣傳演示影片專案、成品 MP4、封面與推文素材
├── .github/workflows/          # GitHub Actions CI & Windows 自動發版工作流
├── packages/core/              # 100% 平台無關純 TypeScript 核心（跨端解耦）
│   └── src/
│       ├── schedule/           # 入睡時間倒推、平日/週末排程、臨陣改表鎖定
│       ├── state-machine/      # 每晚狀態流轉與音訊時長適配
│       ├── interrogation/      # 隨機抽題、防灌水校驗、預留 V1.5 IGatekeeperProvider
│       ├── snooze/             # 階梯貪睡代價與單任務承諾校驗
│       ├── audio/              # 冷靜期音量 / 睡眠自動靜音 / 次日恢復策略
│       ├── daytime/            # 白天中場休整（短/長休循環、活躍計時、空閒歸零、飲水防起夜）
│       ├── ledger/             # 次日靜置結算、漏打卡自動補全、連熬偵測、應急逃生碼（預留 V2.0 養成欄位）
│       └── storage/            # 跨端倉儲介面與 Markdown/同步事件協議
├── apps/desktop/               # Windows Electron + React + Tailwind 應用
│   ├── main/                   # 主行程（系統匣、多螢幕鎖屏、三段預警、powerMonitor、powerSaveBlocker）
│   ├── preload/                # 安全 IPC Bridge
│   ├── renderer/               # 極簡暗夜 React UI + 雙軌淡入淡出音訊引擎
│   └── native-win/             # .NET 10 C# 輔助模組（WH_KEYBOARD_LL + 工作列顯隱 + Core Audio COM + 電源 API）
└── package.json                # npm workspaces 設定
```

---

## 本機開發與發版

### 前置環境
- Node.js >= 20（建議 Node 24）
- .NET SDK 10（用於編譯 `apps/desktop/native-win` 原生系統輔助模組）

### 常用指令

```bash
# 安裝相依套件
npm install

# 全量建置（core + WinLockHelper.exe + Electron + Renderer）
npm run build

# 啟動正式版 / 開發熱更新模式
npm start
npm run dev

# 型別檢查與單元測試
npm run typecheck
npm test

# 打包 Windows 免安裝可攜版 exe 與綠色資料夾版
npm run package:win
```

### 自動發布 GitHub Release
推送符合 `v*` 格式的 Tag（例如 `git tag v1.2.1 && git push origin v1.2.1`），GitHub Actions 會自動於 `windows-latest` 編譯測試並發布可攜版 `.exe` 與綠色版 `.zip` 至 Releases；亦可於儲存庫 Actions 頁面的 `Release Windows` 工作流中手動觸發。

---

## 音訊素材致謝

- **Erik Satie – *Gymnopédie No. 1***：公有領域鋼琴獨奏錄音（Robin Alciatore via Musopen / Wikimedia Commons）。
- **中文呼吸引導 & 中文身體掃描放鬆**：來自 [UCLA Mindful (MARC)](https://www.uclahealth.org/uclamindful/guided-meditations) 公開免費正念引導音訊（Mandarin Chinese）。

## License

[MIT](./LICENSE)
