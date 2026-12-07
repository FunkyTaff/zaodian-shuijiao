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

export type SettlementTier = 'perfect' | 'recovered' | 'overdraft' | 'interrupted';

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
  loop: boolean;
  /** 非循环引导语音的完整时长（秒）；若大于默认呼吸阶段时长，冷静期会自动延长以保证完整放完 */
  durationSec?: number;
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

export interface AppSettings {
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
  totalPerfectNights: number;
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

export interface PersistedAppData {
  version: number;
  deviceId: string;
  settings: AppSettings;
  questions: QuestionItem[];
  recentlyUsedQuestionIds: string[];
  inspirations: InspirationNote[];
  records: Record<string, SleepDayRecord>;
  activeSession: NightSession | null;
}
