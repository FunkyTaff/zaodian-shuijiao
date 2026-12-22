<div align="center">

# Zaodian Shuijiao · 早点睡觉

**A minimalist dark-mode bedtime lock screen for Windows — built for late-night builders, coders, and AI flow-state addicts.**

<p>
  <a href="./README.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <strong>English</strong> ·
  <a href="./README.ja.md">日本語</a>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-5C7CFA?style=flat-square&logo=windows" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/Version-v1.2.1-73DACA?style=flat-square" alt="v1.2.1" />
  <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest"><img src="https://img.shields.io/github/v/release/FunkyTaff/zaodian-shuijiao?style=flat-square&color=7AA2F7&label=Release" alt="Latest Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-E0AF68?style=flat-square" alt="MIT License" /></a>
</p>

<a href="https://github.com/FunkyTaff/zaodian-shuijiao/raw/main/promo-video/output/zaodian-shuijiao-x-promo.mp4">
  <img src="./promo-video/output/readme-cover.jpg" alt="Zaodian Shuijiao v1.2.0 × Great Sleep Theory Demo Video Cover" width="100%" />
</a>

<p>
  <sub>
    Click cover to watch the 49-second "Great Sleep Theory" product demo (1080p MP4) ·
    <a href="./promo-video/output/zaodian-shuijiao-x-promo.mp4">View video file in repo</a> ·
    <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest">Download Portable Windows Build</a>
  </sub>
</p>

</div>

---

Instead of building a brittle "inescapable digital jail", **Zaodian Shuijiao** breaks the *"just one more build"* doom loop through **reverse bedtime scheduling & 3-stage gentle warnings → 5-minute full-screen cooling period (idea dropbox + guided breathing + soft piano) → high-friction interrogation → escalating alarm-style snooze with single-task commitment → daytime break rhythm → honest morning sleep ledger**.

> 👉 **Zero-install download**: Grab the portable `.exe` or unpacked `.zip` from [GitHub Releases](https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest) (no installer, no admin privileges, no registry edits; `Ctrl+Alt+Del` and physical volume keys always stay accessible).
>
> 📖 Full product & cross-platform architecture specification: [docs/DESIGN.md](./docs/DESIGN.md) (Chinese).

---

## Key Features

- **Pixel Night-Shift Companions & "Great Sleep Theory" Easter Egg (New in V1.2)**:
  - **Interactive Pixel Night Shift**: Includes a skippable/replayable 2.35s pixel midnight opening cover, a breathing orange tabby cat on your keyboard (pet it to wake it up with pixel hearts), and an overnight AI Agent robot (click to wave back). Automatically reflects scheduled sleep/hibernate guard status, smoothly dims to zero active animations after 12s in sleep monitoring, and pauses whenever hidden or off-screen. Settings offer **Animated / Static / Off** plus independent cover & chime toggles.
  - **5-Click Moon Certificate & Accidental-Lock Guard**: Click the top-left moon logo 5 times to play a 5-note chime and unlock the illustrated *Great Sleep Theory Certificate* (dynamically ranked from your real sleep ledger with rotating quotes). Adds 3 new Great Sleep interrogation prompts plus two-step confirmation guards so you never accidentally hard-lock yourself out during the daytime.
- **Reverse Bedtime Scheduling (1-Hour Buffer by Default)**: Configure separate weekday & weekend target bedtimes plus wind-down buffers to calculate your shutdown deadline automatically. Once the 30-minute warning window starts, tonight's schedule locks so you cannot move the goalposts at the last minute.
- **3-Stage Non-Intrusive Wind-Down Warnings**:
  - **30 min left**: Subtle warm edge vignette + corner nudge (stop starting new rabbit holes).
  - **10 min left**: Bottom-right interactive card with an inline quick idea box (`Ctrl+Enter` saves straight to disk).
  - **5 min left**: Persistent top-center per-second countdown bar for clean wrap-up.
- **Full-Screen Cooling Period + Built-In Audio + Always-On Idea Dropbox**:
  - **100% Multi-Monitor Coverage**: Covers every connected display, hides primary/secondary Windows taskbars, and runs a balanced user-mode keyboard hook (`Win`, `Alt+Tab`, `Alt+Esc`, `Ctrl+Esc` intercepted; hardware volume keys & `Ctrl+Alt+Del` always allowed, backed by pipe + parent-process watchdogs so your keyboard can never freeze).
  - **Offline Guided Audio & Piano Underlay**: Ships with UCLA Mindful Mandarin *Breathing Meditation* (5:33) and *Body Scan* (4:09) layered gently over Erik Satie's *Gymnopédie No. 1*; automatically adapts cooling duration to finish long tracks smoothly and supports custom local `.mp3 / .ogg / .wav / .m4a / .flac`.
  - **Always-Available Idea Dropbox**: Capture midnight sparks from the bottom-left corner at any stage of the lock screen — saved directly to local `inspirations/YYYY-MM-DD.md` so you never need to unlock your PC or grab your phone.
- **Two-Way Windows System Volume Sync & Auto-Mute on Sleep**:
  - Real-time bidirectional sync with Windows master volume via native Core Audio COM from both the lock screen and main panel.
  - Entering cooling unmutes and sets a gentle guidance volume → finishing cooling auto-mutes overnight to block notification pings → morning settlement restores your pre-sleep volume.
- **Sober Interrogation + Escalating Snooze & Single-Task Commitment**:
  - Want to unlock? First face honest stats (late-night streak, tonight's snoozes, cumulative overdraft minutes) and answer randomized reflection prompts with paste disabled and anti-gibberish validation (`IGatekeeperProvider` is abstracted for a future AI gatekeeper).
  - Passing never grants an all-night pass — only short escalating extensions (Tier 1: `10/15/20m` → Tier 2: `10/15m` + 30s mandatory wait → Tier 3: `5/10m` + 60s mandatory wait) with a mandatory **"single wrap-up commitment"** thrown right back at you when the timer expires: *"Did you finish it?"*
- **Sleep / Hibernate / Shutdown & Timed Background-Job Power Escort**:
  - Clearly distinguishes **Sleep** (instant wake, keeps workspace), **Hibernate** (zero power draw, keeps workspace), and double-confirmed **Shutdown**.
  - Waiting on a long AI run or build? Schedule delayed Sleep / Hibernate / Shutdown (`15 / 30 / 60 / 90m` or custom); `powerSaveBlocker` keeps your task alive during the countdown and executes the power action right on time.
- **Daytime Break Rhythm (Eyes + Stand Up + Hydration — One Cadence, Zero Spam)**:
  - **Short / Long Break Cycle**: A single timer fires every 30 minutes by default (two 30s non-disruptive eye/water breaks → third round upgrades to a 5m full stand-up & stretch). Taking a voluntary short break never skips a due long break, and dismissing a prompt honestly records a skipped break without advancing the cycle.
  - **Flow-Friendly Nudges & Dark Break Overlay**: Displays a subtle capsule while typing and expands cleanly once your hands pause; click into a multi-monitor dark rest overlay (one-click Lock Windows on long breaks, instant `Esc` exit) or switch to a compact corner timer.
  - **True Screen-Time Tracking & Night-Safe Hydration**: Tracks continuous & daily screen time without false pauses while reading/waiting on AI, auto-resets after ≥5m idle, tracks daily water intake (silences reminders 90m before bedtime), supports one-click Do Not Disturb, and automatically yields when `WARN_30M` begins.
- **Honest Sleep Ledger, Missed-Night Backfill & One-Way Late-Night Downgrade**:
  - Automatically backfills days when the app was never opened as **`missed`**, enforcing strict consecutive-day streaks. Supports honest manual backfill on missed days plus one-way honest downgrades (with notes) from system-settled early sleep to late night while preventing self-whitewashing.
- **Daily Journal & Bilingual UI (简体中文 / English)**: Combines quick inspiration drops with daily journals (`journals/YYYY-MM-DD.md` sync & combined Markdown export), plus instant Chinese/English switching across the UI, tray, and built-in UCLA Mindful guided audio.
- **Collapsible 1:1 Practice Drill & Overlay Preview**: Tucked neatly at the bottom of the home screen so you can test the full night flow and daytime overlays anytime without polluting your real sleep ledger.

---

## Repository Layout

```text
zaodian-shuijiao/
├── docs/DESIGN.md              # Product & cross-platform architecture design doc
├── promo-video/                # Promo demo video pipeline, final MP4, cover & X post copy
├── .github/workflows/          # GitHub Actions CI & automated Windows release workflow
├── packages/core/              # 100% platform-agnostic pure TypeScript core
│   └── src/
│       ├── schedule/           # Reverse bedtime math, weekday/weekend rules, 30m schedule lock
│       ├── state-machine/      # Night session state machine & track-duration anchoring
│       ├── interrogation/      # Prompt picker, anti-gibberish checks, V1.5 IGatekeeperProvider
│       ├── snooze/             # Escalating snooze tiers & commitment validation
│       ├── audio/              # Cooling volume / sleep auto-mute / morning restore policies
│       ├── daytime/            # Short/long break cycle, active screen timer, idle reset, hydration
│       ├── ledger/             # Morning settlement, missed-night backfill, streaks, emergency code
│       └── storage/            # Repository interface & Markdown/SyncEvent contracts
├── apps/desktop/               # Windows Electron + React + Tailwind desktop app
│   ├── main/                   # Main process (tray, multi-screen lock, warnings, powerMonitor)
│   ├── preload/                # Safe IPC Bridge
│   ├── renderer/               # Minimalist dark React UI + dual-track crossfade audio engine
│   └── native-win/             # .NET 10 C# helper (WH_KEYBOARD_LL + taskbar + Core Audio + power API)
└── package.json                # npm workspaces config
```

---

## Local Development & Release

### Prerequisites
- Node.js >= 20 (Node 24 recommended)
- .NET SDK 10 (to compile `apps/desktop/native-win`)

### Commands

```bash
# Install dependencies
npm install

# Full build (core + WinLockHelper.exe + Electron + Renderer)
npm run build

# Start production build / dev hot-reload mode
npm start
npm run dev

# Typecheck & unit tests
npm run typecheck
npm test

# Package portable Windows .exe and unpacked green edition
npm run package:win
```

### Automated GitHub Releases
Push a `v*` tag (e.g., `git tag v1.2.1 && git push origin v1.2.1`) to trigger GitHub Actions on `windows-latest`, which builds, tests, packages the portable `.exe` and `.zip`, and publishes them to GitHub Releases. You can also trigger `Release Windows` manually from the Actions tab.

---

## Audio Credits

- **Erik Satie – *Gymnopédie No. 1***: Public domain solo piano recording (Robin Alciatore via Musopen / Wikimedia Commons).
- **Bilingual Breathing & Body Scan Guided Meditations**: Free public mindfulness recordings from [UCLA Mindful (MARC)](https://www.uclahealth.org/uclamindful/guided-meditations) (Mandarin Chinese & English by Diana Winston).

## License

[MIT](./LICENSE)
