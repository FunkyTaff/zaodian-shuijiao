<div align="center">

# 早点睡觉 · Zaodian Shuijiao

**深夜のコーディングや AI 作業のフロー状態から抜け出すための、Windows 向けミニマル・ダーク夜更かし防止ロック画面ツール**

<p>
  <a href="./README.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.en.md">English</a> ·
  <strong>日本語</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-5C7CFA?style=flat-square&logo=windows" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/Version-v1.2.1-73DACA?style=flat-square" alt="v1.2.1" />
  <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest"><img src="https://img.shields.io/github/v/release/FunkyTaff/zaodian-shuijiao?style=flat-square&color=7AA2F7&label=Release" alt="Latest Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-E0AF68?style=flat-square" alt="MIT License" /></a>
</p>

<a href="https://github.com/FunkyTaff/zaodian-shuijiao/raw/main/promo-video/output/zaodian-shuijiao-x-promo.mp4">
  <img src="./promo-video/output/readme-cover.jpg" alt="Zaodian Shuijiao v1.2.0 × 大睡理論 デモ動画カバー" width="100%" />
</a>

<p>
  <sub>
    カバーをクリックして 49 秒の「大睡理論」製品デモ動画を再生（1080p MP4） ·
    <a href="./promo-video/output/zaodian-shuijiao-x-promo.mp4">リポジトリ内の動画ファイルを見る</a> ·
    <a href="https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest">Windows ポータブル版をダウンロード</a>
  </sub>
</p>

</div>

---

「絶対に抜けられない電子の牢獄」を目指すのではなく、**就寝時刻からの逆算と 3 段階のやさしい予告 → 5 分間のクールダウン（アイデア書き出し＋呼吸ガイド＋静かなピアノ）→ 冷静さを問うセルフ尋問 → 段階的スヌーズと単一タスク宣言 → 日中の休憩リズム → ごまかしのない睡眠ログと翌朝の自動精算**によって、「あと 1 回ビルドしたら寝る」のループを断ち切ります。

> 👉 **インストール不要で今すぐ利用可能**：[GitHub Releases](https://github.com/FunkyTaff/zaodian-shuijiao/releases/latest) からポータブル版 `.exe` または解凍するだけの `.zip` をダウンロードできます（インストーラー不要・管理者権限不要・レジストリ無変更・`Ctrl+Alt+Del` と物理音量キーは常に有効）。
>
> 📖 製品仕様およびクロスプラットフォーム設計書：[docs/DESIGN.md](./docs/DESIGN.md)（中国語）。

---

## 主な機能

- **ドット絵の夜勤シーン＆「大睡理論」隠しイースターエッグ（V1.2 新機能）**：
  - **触って反応する茶トラ猫＆夜勤エージェント**：スキップ／再再生できる 2.35 秒のオープニングカバー、キーボードで眠る茶トラ猫（クリックすると目を開けてハートで反応）と夜勤ロボット（クリックで手を振る）を収録。予約電源ガード状態に連動し、就寝監視中は 12 秒でゆっくり暗転してアニメーションを完全停止（非表示時は自動停止で省電力）。設定で **動的／静的／オフ** およびカバー・チャイムを個別に切り替え可能。
  - **月ロゴ 5 連打の認定証＆誤ロック防止**：左上の月ロゴを 5 連打すると 5 音のチャイムとともにイラスト入り「大睡理論・実践認定証」が開き、睡眠ログに応じた称号と名言を表示。尋問問題に大睡理論の 3 問を追加し、昼間の誤操作で即ロックされない二段階確認＆リハーサル案内も搭載。
- **目標就寝時刻からの自動逆算（デフォルト 1 時間前）**：平日・週末それぞれの目標就寝時刻と就寝前バッファを設定すると、PC 終了時刻を自動算出します。30 分前警告に入ると今夜のスケジュールがロックされ、直前の先延ばしを防ぎます。
- **集中を邪魔しない 3 段階カウントダウン予告**：
  - 残り 30 分：画面端の淡い暖色フィルター＋隅の控えめな通知（新しい作業を始めない合図）。
  - 残り 10 分：右下にクイック・アイデア入力付きカードを表示（`Ctrl+Enter` で即ローカル保存）。
  - 残り 5 分：画面上部中央に秒単位の常駐カウントダウンバーを表示し、スムーズに区切りをつけます。
- **全画面クールダウン＋オフライン誘導音声＋常駐アイデア投函ボックス**：
  - **マルチモニター 100% フルスクリーン**：接続された全ディスプレイを暗夜 UI で覆い、メイン／サブ画面のタスクバーを非表示に。ユーザーモードのキーボードフックで `Win` / `Alt+Tab` / `Alt+Esc` / `Ctrl+Esc` を抑止しつつ、`Ctrl+Alt+Del` と物理音量キーは常に許可（パイプ＋親プロセス監視ウォッチドッグによりキーボードが固まることはありません）。
  - **内蔵オフライン音声＆ピアノ BGM**：UCLA Mindful の中国語マインドフルネス音声（呼吸ガイド 5:33・ボディスキャン 4:09）とエリック・サティ《ジムノペディ第 1 番》ピアノ独奏を収録。長尺トラックも途中で切らずに完走し、ローカルの `.mp3 / .ogg / .wav / .m4a / .flac` の読み込みにも対応。
  - **常駐アイデア投函ボックス**：ロック中いつでも画面左下からひらめきをメモでき、ローカルの `inspirations/YYYY-MM-DD.md` に即時保存。PC のロックを解除したりスマホを手に取る口実をなくします。
- **Windows システム音量の双方向同期＆就寝時自動ミュート**：
  - ネイティブ Core Audio COM により、ロック画面右上およびメイン画面から Windows のマスター音量をリアルタイム同期。
  - クールダウン突入時にミュート解除＆心地よいガイド音量へ調整 → 終了時に自動ミュートして深夜の通知音を遮断 → 翌朝の精算時に就寝前の音量へ自動復元。
- **冷静さを問う尋問＋段階的スヌーズと単一タスク宣言**：
  - ロックを解除したい場合は、連続夜更かし日数や累計オーバー時間などの現実データを直視したうえで、ランダム出題の質問に回答（貼り付け禁止・連打文字の簡易判定あり。将来的な AI ゲートキーパー向けに `IGatekeeperProvider` を抽象化済み）。
  - 通過しても「今夜ずっと解除」は不可。段階的に短くなる延長（1 回目 `10/15/20分` → 2 回目 `10/15分`＋30 秒強制待機 → 3 回目 `5/10分`＋60 秒強制待機）と「今やる唯一の締め作業」の入力を必須とし、時間切れの再ロック時にその約束をそのまま突きつけます。
- **スリープ／休止状態／シャットダウン＆バックグラウンド処理の電源エスコート**：
  - **スリープ（即復帰・作業維持）**、**休止状態（電力ゼロ・作業維持）**、二重確認付き **シャットダウン** を明確に分離。
  - 実行中の AI 処理やビルドが終わるまで待ちたいときは、`15 / 30 / 60 / 90 分` または任意時間後の電源アクションを予約可能。カウントダウン中は `powerSaveBlocker` で途中スリープを防ぎ、時間到来時に自動実行します。
- **日中のインターバル休憩（目の休息・立ち上がり・水分補給）**：
  - **短休憩／長休憩サイクル**：単一タイマーで通知疲れを防止。デフォルト 30 分ごとに発動（30 秒の短休憩を 2 回 → 3 回目は 5 分間の長休憩で立ち上がりストレッチ）。長休憩待ちの状態で短休憩を選んでも長休憩はスキップされず、通知を閉じた場合も正直に「未休憩」として記録します。
  - **フローに配慮した通知＆ダーク休憩オーバーレイ**：タイピング中は小さなカプセル表示にとどめ、手が止まったタイミングでフォーカスを奪わず展開。マルチモニターの暗夜休憩画面（長休憩ではワンクリックで Windows ロック可能、`Esc` で即終了）や右下ミニタイマーに切り替えられます。
  - **正確な画面連続使用計測＆夜間頻尿対策の水分リマインダー**：ドキュメント閲覧や AI 待機中に誤停止せず、5 分以上の離席で自動リセット。1 日の水分補給チェック（就寝 90 分前から自動停止）、ワンクリック集中モードを備え、夜の `WARN_30M` に入ると静かに退場します。
- **ごまかしのない睡眠ログ・未記録日補完・片方向「夜更かし」下方修正**：
  - アプリを起動しなかった空白日を自動的に **「未記録（欠席）」** として補完し、連続早寝記録を厳密に計算。未記録日の手動補完に加え、自動判定された早寝を正直に「夜更かし」へ下方修正＋メモ記録できます（夜更かし実績の上方改ざんは不可）。
- **毎日の日記＆バイリンガル UI（简体中文 / English）**：ひらめきメモと日記（`journals/YYYY-MM-DD.md` 同期・Markdown 一括エクスポート）を統合し、UI・トレイ・UCLA ガイド音声をリアルタイムで中英切替できます。
- **折りたたみ式の 1:1 リハーサル＆オーバーレイ試用**：ホーム画面下部にすっきり格納されており、実際の睡眠ログを汚さずに夜間フルフローや日中オーバーレイをいつでも試せます。

---

## ディレクトリ構成

```text
zaodian-shuijiao/
├── docs/DESIGN.md              # 製品仕様・クロスプラットフォーム設計書
├── promo-video/                # プロモーション動画制作パイプライン・MP4・カバー・投稿文
├── .github/workflows/          # GitHub Actions CI & Windows 自動リリースワークフロー
├── packages/core/              # 100% プラットフォーム非依存の純 TypeScript コア
│   └── src/
│       ├── schedule/           # 就寝逆算・平日/週末スケジュール・30 分前ロック
│       ├── state-machine/      # 夜間ステートマシン・音声長連動
│       ├── interrogation/      # ランダム出題・不正入力判定・V1.5 IGatekeeperProvider
│       ├── snooze/             # 段階的スヌーズ制約・単一タスク宣言検証
│       ├── audio/              # クールダウン音量・就寝ミュート・翌朝復元ポリシー
│       ├── daytime/            # 日中短/長休憩サイクル・連続使用計測・離席リセット・水分管理
│       ├── ledger/             # 翌朝精算・未記録日補完・連続夜更かし検知・緊急コード
│       └── storage/            # 共通リポジトリ IF・Markdown / SyncEvent プロトコル
├── apps/desktop/               # Windows Electron + React + Tailwind アプリ
│   ├── main/                   # メインプロセス（トレイ・マルチ画面ロック・予告・電源監視）
│   ├── preload/                # セキュア IPC Bridge
│   ├── renderer/               # ミニマル・ダーク React UI ＋ 2 トラッククロスフェード音声エンジン
│   └── native-win/             # .NET 10 C# ヘルパー（WH_KEYBOARD_LL・タスクバー・Core Audio・電源 API）
└── package.json                # npm workspaces 設定
```

---

## ローカル開発とリリース

### 必要環境
- Node.js >= 20（Node 24 推奨）
- .NET SDK 10（`apps/desktop/native-win` のビルドに必要）

### コマンド一覧

```bash
# 依存関係のインストール
npm install

# フルビルド（core + WinLockHelper.exe + Electron + Renderer）
npm run build

# 本番ビルド起動 / 開発ホットリロード
npm start
npm run dev

# 型チェック・単体テスト
npm run typecheck
npm test

# Windows ポータブル版 .exe とグリーン版パッケージの作成
npm run package:win
```

### GitHub Release の自動公開
`v*` 形式のタグをプッシュすると（例：`git tag v1.2.1 && git push origin v1.2.1`）、GitHub Actions（`windows-latest`）が自動でビルド・テスト・パッケージングを行い、ポータブル版 `.exe` と `.zip` を GitHub Releases へ公開します。Actions タブの `Release Windows` から手動実行も可能です。

---

## 音声素材のクレジット

- **Erik Satie – *Gymnopédie No. 1***：パブリックドメインのピアノ独奏録音（Robin Alciatore via Musopen / Wikimedia Commons）。
- **中国語 呼吸ガイド＆ボディスキャン誘導音声**：[UCLA Mindful (MARC)](https://www.uclahealth.org/uclamindful/guided-meditations) 公開の無料マインドフルネス教材（Mandarin Chinese）。

## License

[MIT](./LICENSE)
