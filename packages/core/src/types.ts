export type NightPhase =
  | 'IDLE'
  | 'WARN_30M'
  | 'WARN_10M'
  | 'WARN_5M'
  | 'COOLING'
  | 'LOCKED_READY'
  | 'INTERROGATING'
  | 'SNOOZE_CONFIG'
  | 'SNOOZING'
  | 'SNOOZE_WARN'
  | 'SNOOZE_LOCKED'
  | 'SLEEP_MONITORING'
  | 'MORNING_SETTLEMENT';

export type CoolingSubPhase = 'UNLOAD' | 'BREATHE';

export type PowerActionType = 'sleep' | 'hibernate' | 'shutdown';

export type AppLanguage = 'zh-CN' | 'en-US';

export type SettlementTier =
  | 'perfect'
  | 'recovered'
  | 'overdraft'
  | 'interrupted'
  | 'missed';

export type BreathingPresetId = '4-4-6' | '4-7-8' | '4-2-6';

export type CoolingAudioTrackId =
  | 'piano_gymnopedie'
  | 'mandarin_breathing'
  | 'mandarin_bodyscan'
  | 'synth_chime'
  | 'custom';

export interface CoolingAudioTrackMeta {
  id: CoolingAudioTrackId;
  label: string;
  badge: string;
  description: string;
  fileName?: string;
  /** 按界面语言覆盖的音频文件名（如英文版自动切 UCLA 英语原声） */
  fileNameByLang?: Partial<Record<AppLanguage, string>>;
  loop: boolean;
  /** 非循环引导语音的完整时长（秒）；若大于默认呼吸阶段时长，冷静期会自动延长以保证完整放完 */
  durationSec?: number;
  /** 按界面语言覆盖的非循环引导语音时长（秒） */
  durationSecByLang?: Partial<Record<AppLanguage, number>>;
}

export interface BreathingPattern {
  id: BreathingPresetId;
  label: string;
  inhaleSec: number;
  holdSec: number;
  exhaleSec: number;
  description: string;
}

export interface TimeOfDay {
  hour: number; // 0-23
  minute: number; // 0-59
}

export interface AudioAutomationSettings {
  /** 进入冷静期时自动取消静音并设为引导音量 */
  autoSetCoolingVolume: boolean;
  /** 冷静期引导目标系统音量 (0-100) */
  coolingVolumePercent: number;
  /** 冷静期结束或进入睡眠静置时自动将系统静音 */
  autoMuteOnSleep: boolean;
  /** 次日唤醒结算或正常退出后恢复进入冷静期前的系统音量 */
  autoRestoreVolumeOnWake: boolean;
  /** 呼吸引导轻提示音/引导音频开关 */
  enableBreathingAudio: boolean;
  /** 冷静期引导音频曲目选择 */
  coolingAudioTrack: CoolingAudioTrackId;
  /** 自定义本地音频文件名（存储在本地应用数据 custom-audio 目录） */
  customAudioFileName?: string | null;
  /** 自定义本地音频原始展示名 */
  customAudioLabel?: string | null;
  /** 柔和环境白噪音开关 */
  enableAmbientNoise: boolean;
}

export interface LockStrengthSettings {
  /** 平衡模式：锁屏时启用 Win32 键盘钩子屏蔽 Win / Alt+Tab / Alt+Esc / Ctrl+Esc */
  enableKeyboardHook: boolean;
  /** 多显示器全屏覆盖 */
  coverAllDisplays: boolean;
  /** 30 分钟预警时启用轻度屏幕暖色滤镜 */
  enableWarmTint: boolean;
  /** 开机静默自启 */
  launchAtLogin: boolean;
}

export type DaytimeBreakDisplayMode = 'overlay' | 'mini';

export type DaytimeBreakKind = 'short' | 'long';

export type DaytimeBreakPhase =
  | 'WORKING'
  | 'DUE_PROMPT'
  | 'RESTING'
  | 'PAUSED_DND'
  | 'PAUSED_NIGHT';

export interface DaytimeBreakSettings {
  /** 是否开启白天中场休整提醒（护眼 + 起身 + 喝水合三为一） */
  enabled: boolean;
  /** 每轮用屏提醒间隔（分钟），默认 30 分钟 */
  intervalMinutes: number;
  /** 短休息时长（秒），不打断心流：远眺护眼 + 顺手喝水，默认 30 秒 */
  breakDurationSec: number;
  /** 是否启用“几次短休息后升级一次长休息”节律 */
  enableLongBreak: boolean;
  /** 每多少轮触发一次长休息（默认 3，即每 2 次短休后第 3 轮升级为长休息） */
  longBreakEveryRounds: number;
  /** 长休息时长（秒），彻底放松：起身走动 + 活动肩颈 + 接水，默认 300 秒（5 分钟） */
  longBreakDurationSec: number;
  /** 离开键鼠达到该时长（分钟）后自动判定为自然起身休息并静默清零计时，默认 3 分钟 */
  idleResetMinutes: number;
  /** 到点时若正在打字/操作，等待停手多少秒再展开完整提醒卡片（默认 5 秒，保护心流） */
  flowDelaySec: number;
  /** 点击“再忙一会”的延后时长（分钟），默认 5 分钟 */
  snoozeMinutes: number;
  /** 休整时的展示形态：全屏低亮度暗夜遮罩（Esc 秒退）或仅角落小窗倒数 */
  displayMode: DaytimeBreakDisplayMode;
  /** 休整倒计时自然结束时是否播放极轻正弦提示音 */
  enableEndChime: boolean;
  /** 是否在休整中顺带提醒喝水并记录每日杯数 */
  enableHydration: boolean;
  /** 每日饮水目标杯数（每杯约 250ml），默认 8 杯 */
  dailyWaterTargetCups: number;
  /** 距离目标入睡前多少分钟自动停止催喝水（防起夜），默认 90 分钟 */
  hydrationCutoffBeforeBedMinutes: number;
}

export interface DaytimeDailyStats {
  dayKey: string; // YYYY-MM-DD
  completedBreaks: number;
  completedShortBreaks: number;
  completedLongBreaks: number;
  skippedBreaks: number;
  naturalIdleResets: number;
  waterCups: number;
  longestSessionMinutes: number;
  totalActiveMinutes: number;
}

export interface DaytimeBreakState {
  dayKey: string;
  phase: DaytimeBreakPhase;
  /** 当前处于本周期的第几轮（1..longBreakEveryRounds；达到最后一轮即长休息） */
  roundInCycle: number;
  /** 当前即将触发或正在进行的休整类型：短休息 / 长休息 */
  currentBreakKind: DaytimeBreakKind;
  /** 本轮累计活跃用屏秒数（达 intervalMinutes 触发提醒） */
  activeSeconds: number;
  /** 连续久坐总秒数（包含推迟，仅在休整完成/自然离开/跳过时清零） */
  continuousSittingSeconds: number;
  /** 本轮推迟次数（>= 2 时提醒卡片由冰蓝柔和转为琥珀暖黄） */
  snoozeCount: number;
  /** 推迟目标时间戳 */
  snoozeUntilAt: number | null;
  /** 本轮到点时间戳 */
  dueSinceAt: number | null;
  /** 若用户在到点时正在高频打字，先展示轻量胶囊；停手 flowDelaySec 秒后自动展开完整卡片 */
  promptExpanded: boolean;
  /** 当前休整开始与结束时间戳 */
  restStartedAt: number | null;
  restEndsAt: number | null;
  /** 专注免打扰截止时间戳（null 表示未开启） */
  dndUntilAt: number | null;
  /** 本次休整提醒期间是否已顺手点过喝水 */
  hydratedThisBreak: boolean;
  /** 是否为一键体验预览模式（不污染真实连续久坐与统计） */
  isSimulation: boolean;
  /** 今日轻统计 */
  today: DaytimeDailyStats;
}

export interface DaytimeBreakSummary {
  remainingWorkSec: number;
  restRemainingSec: number;
  continuousSittingMinutes: number;
  nextBreakKind: DaytimeBreakKind;
  currentBreakDurationSec: number;
  roundInCycle: number;
  longBreakEveryRounds: number;
  isAmberUrgent: boolean;
  showHydration: boolean;
  hydrationMutedForBedtime: boolean;
  dndRemainingMinutes: number | null;
}

export interface AppSettings {
  /** 界面语言：简体中文 / English */
  language?: AppLanguage;
  weekdayBedtime: TimeOfDay;
  weekendBedtime: TimeOfDay;
  /** 睡前缓冲时长（分钟），关电脑时间 = 入睡时间 - 缓冲时长 */
  bufferMinutes: number;
  /** 冷静期总时长（秒），默认 300s (5 分钟) */
  coolingTotalSec: number;
  /** 冷静期第一阶段思维卸载时长（秒），默认 60s */
  coolingUnloadSec: number;
  /** 呼吸引导节拍 */
  breathingPreset: BreathingPresetId;
  /** 次日判定为有效静置睡眠的最小时长（小时），默认 4 小时 */
  minSleepHours: number;
  /** 系统音量与睡眠静音自动化设置 */
  audio: AudioAutomationSettings;
  /** Windows 锁屏强度与体验设置 */
  lockStrength: LockStrengthSettings;
  /** 白天中场休整（护眼 + 起身 + 喝水）设置 */
  daytime: DaytimeBreakSettings;
  /** 是否启用提醒阶段 */
  enableWarnings: {
    warn30m: boolean;
    warn10m: boolean;
    warn5m: boolean;
  };
  /** 预留 V1.5 AI 门卫模式配置 */
  gatekeeperMode: 'local' | 'ai';
  /** 今晚一次性临时时间覆盖（仅进入 WARN_30M 前可设） */
  tonightOverride?: {
    nightKey: string;
    bedtime: TimeOfDay;
  } | null;
}

export interface QuestionItem {
  id: string;
  text: string;
  category: 'impulse' | 'health' | 'tomorrow' | 'self_quote';
  highImpact: boolean;
  createdAt: number;
  source?: 'default' | 'user' | 'tired_moment';
}

export interface InterrogationAnswer {
  questionId: string;
  questionText: string;
  answer: string;
}

export interface InterrogationRecord {
  id: string;
  timestamp: number;
  snoozeIndex: number;
  answers: InterrogationAnswer[];
  passed: boolean;
  forcedWaitSec: number;
}

export interface SnoozeEntry {
  index: number;
  startedAt: number;
  durationMinutes: number;
  endsAt: number;
  commitment: string;
  completed?: boolean;
}

export interface InspirationNote {
  id: string;
  nightKey: string;
  createdAt: number;
  source: 'warn_10m' | 'cooling_unload' | 'manual';
  content: string;
  deviceId: string;
}

export type JournalMood = 'energized' | 'steady' | 'tired' | 'anxious';

export interface JournalEntry {
  dayKey: string; // YYYY-MM-DD
  content: string;
  mood?: JournalMood;
  createdAt: number;
  updatedAt: number;
}

export interface VolumeSnapshot {
  volumePercent: number;
  muted: boolean;
  capturedAt: number;
}

export interface SystemVolumeState {
  volumePercent: number; // 0-100
  muted: boolean;
  supported: boolean;
}

export interface NightSession {
  id: string;
  nightKey: string;
  phase: NightPhase;
  plannedBedtimeAt: number;
  plannedShutdownAt: number;
  /** 冷静期开始时间戳 */
  coolingStartedAt?: number;
  /** 冷静期锚定结束时间戳（切换音轨时动态维护，绝不会因切短音轨而瞬间跳结束） */
  coolingEndsAt?: number;
  /** 冷静期是否已走完 5 分钟 */
  coolingCompleted: boolean;
  /** 是否主动跳过前 60 秒卸载阶段 */
  unloadSkipped: boolean;
  /** 当晚贪睡次数 */
  snoozeCount: number;
  /** 当晚累计透支分钟数 */
  overdraftMinutes: number;
  /** 贪睡记录列表 */
  snoozes: SnoozeEntry[];
  /** 当前进行中的拷问信息 */
  activeInterrogation?: {
    returnPhase: 'COOLING' | 'LOCKED_READY' | 'SNOOZE_LOCKED' | 'SLEEP_MONITORING';
    questions: QuestionItem[];
    minCharsPerAnswer: number;
    forcedWaitSec: number;
    waitEndsAt?: number;
    submittedAnswers?: InterrogationAnswer[];
  };
  /** 拷问历史记录 */
  interrogations: InterrogationRecord[];
  /** 进入睡眠静置监控时间戳 */
  sleepStartedAt?: number;
  /** 定时电源动作目标时间戳（后台有未跑完任务时，静音锁屏并在到期后自动执行） */
  scheduledSleepAt?: number;
  /** 定时电源动作类型：睡眠 / 休眠 / 关机 */
  scheduledPowerAction?: PowerActionType;
  /** 定时电源动作是否已触发（防止唤醒后重复触发） */
  scheduledSleepTriggered?: boolean;
  /** 次日唤醒时间戳 */
  wokeAt?: number;
  /** 进入冷静期前的原始系统音量快照 */
  volumeSnapshot?: VolumeSnapshot;
  /** 是否触发过紧急逃生 */
  emergencyEscaped: boolean;
  /** 是否在夜间异常中断（强杀进程） */
  abnormallyInterrupted: boolean;
  /** 是否为演练/调试模式会话（不污染真实账本） */
  isSimulation: boolean;
  /** 演练时间倍速，正常为 1 */
  timeScale: number;
}

export interface SleepDayRecord {
  nightKey: string; // YYYY-MM-DD
  plannedShutdownAt: number;
  actualSleepAt?: number;
  wokeAt?: number;
  idleDurationMinutes: number;
  coolingCompleted: boolean;
  snoozeCount: number;
  overdraftMinutes: number;
  emergencyEscaped: boolean;
  abnormallyInterrupted: boolean;
  settlementTier: SettlementTier;
  /** 系统原本自动结算的档位（用户触发次日诚实降级时保留，撤销时仅能恢复到此档位） */
  systemOriginalTier?: SettlementTier;
  /** 是否为用户事后手动补录（例如当天未开电脑但确实早睡/熬夜） */
  manualBackfill?: boolean;
  /** 是否为用户次日单向诚实降级修正（例如按时关电脑但卧床玩手机熬夜） */
  manualAdjusted?: boolean;
  /** 用户补充的当晚实际情况备注（如：睡前刷手机、临时有事、失眠难入睡） */
  manualNote?: string;
  /** 预留 V2.0 养成系统字段 */
  rewardClaimed: boolean;
  interrogations: InterrogationRecord[];
  commitments: string[];
}

export interface LedgerStats {
  currentEarlyStreak: number;
  currentLateNightStreak: number;
  weeklyOverdraftMinutes: number;
  weeklySnoozeCount: number;
  weeklyMissedNights: number;
  totalPerfectNights: number;
  totalMissedNights: number;
  totalRecordedNights: number;
  latestTiredQuote?: QuestionItem;
}

export interface SyncEvent {
  eventId: string;
  deviceId: string;
  platform: 'windows' | 'android';
  timestamp: number;
  type:
    | 'SESSION_PHASE_CHANGED'
    | 'INSPIRATION_ADDED'
    | 'SLEEP_RECORD_SETTLED'
    | 'SETTINGS_UPDATED';
  payload: Record<string, unknown>;
}

export interface DaytimeRuntimeSnapshot {
  dayKey: string;
  roundInCycle: number;
  activeSeconds: number;
  continuousSittingSeconds: number;
  snoozeCount: number;
  updatedAt: number;
}

export interface PersistedAppData {
  version: number;
  deviceId: string;
  /** 首次开始记录的夜晚键 YYYY-MM-DD（用于自动识别漏打卡日期） */
  firstUsedNightKey?: string;
  settings: AppSettings;
  questions: QuestionItem[];
  recentlyUsedQuestionIds: string[];
  inspirations: InspirationNote[];
  journals?: Record<string, JournalEntry>;
  records: Record<string, SleepDayRecord>;
  daytimeStats?: Record<string, DaytimeDailyStats>;
  daytimeRuntime?: DaytimeRuntimeSnapshot | null;
  activeSession: NightSession | null;
}
