import type {
  AppSettings,
  CoolingProgress,
  DaytimeBreakKind,
  DaytimeBreakState,
  DaytimeBreakSummary,
  InspirationNote,
  InterrogationAnswer,
  JournalEntry,
  JournalMood,
  LedgerStats,
  NightPhase,
  NightScheduleWindow,
  NightSession,
  PowerActionType,
  QuestionItem,
  SleepDayRecord,
  SleepRecordAdjustmentPayload,
  SnoozeTierPolicy,
  SystemVolumeState,
} from '@zaodian/core';

// Renderer-only preferences travel through the existing settings patch and data.json.
// Older profiles and fresh core defaults omit them, so the renderer supplies defaults.
export interface DesktopSettings extends AppSettings {
  nightScene?: 'animated' | 'still' | 'off';
  showNightIntro?: boolean;
  moonChime?: boolean;
}

export interface DesktopAppState {
  now: number;
  settings: DesktopSettings;
  schedule: NightScheduleWindow;
  canModifyTonight: boolean;
  session: NightSession;
  coolingProgress: CoolingProgress | null;
  nextSnoozeTier: SnoozeTierPolicy;
  stats: LedgerStats;
  questions: QuestionItem[];
  inspirations: InspirationNote[];
  journals: Record<string, JournalEntry>;
  records: Record<string, SleepDayRecord>;
  daytime: DaytimeBreakState;
  daytimeSummary: DaytimeBreakSummary;
  daytimeRestCompletedAt: number | null;
  daytimePromptAlertAt: number | null;
  volume: SystemVolumeState;
  keyboardHookActive: boolean;
  emergencyCode: string;
  lastSettledRecord: SleepDayRecord | null;
  inspirationsDir: string;
  journalsDir: string;
}

export type SimulationTarget =
  | 'WARN_30M'
  | 'WARN_10M'
  | 'WARN_5M'
  | 'COOLING'
  | 'LOCKED_READY'
  | 'SNOOZE_LOCKED'
  | 'MORNING_SETTLEMENT';

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

export interface ZaodianDesktopApi {
  getState(): Promise<DesktopAppState>;
  onStateChange(listener: (state: DesktopAppState) => void): () => void;

  // Settings & Schedule
  updateSettings(patch: Partial<DesktopSettings>): Promise<DesktopAppState>;
  setTonightOverride(hour: number, minute: number): Promise<ActionResult>;
  clearTonightOverride(): Promise<ActionResult>;

  // Volume (bidirectional Windows system volume sync) & custom audio
  setSystemVolume(volumePercent: number): Promise<SystemVolumeState>;
  setSystemMuted(muted: boolean): Promise<SystemVolumeState>;
  pickCustomAudioFile(): Promise<ActionResult & { fileName?: string; label?: string }>;

  // Night flow controls
  sleepNow(): Promise<DesktopAppState>;
  skipUnload(): Promise<DesktopAppState>;
  skipCoolingToReady(): Promise<DesktopAppState>;
  startInterrogation(): Promise<DesktopAppState>;
  cancelInterrogation(): Promise<DesktopAppState>;
  submitInterrogation(answers: InterrogationAnswer[]): Promise<ActionResult>;
  confirmSnooze(durationMinutes: number, commitment: string): Promise<ActionResult>;
  enterSleepMonitoring(markLastCommitmentDone?: boolean): Promise<DesktopAppState>;
  sleepSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult>;
  hibernateSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult>;
  shutdownSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult>;
  scheduleSleepAfter(
    delayMinutes: number,
    markLastCommitmentDone?: boolean,
    powerAction?: PowerActionType,
  ): Promise<ActionResult>;
  cancelScheduledSleep(): Promise<DesktopAppState>;
  lockWorkstationNow(markLastCommitmentDone?: boolean): Promise<ActionResult>;
  wakeAndSettle(): Promise<ActionResult>;
  dismissMorningSettlement(): Promise<DesktopAppState>;
  triggerEmergencyEscape(inputCode: string): Promise<ActionResult>;

  // Inspirations, Daily Journals & Question Bank
  addInspiration(
    content: string,
    source: InspirationNote['source'],
  ): Promise<ActionResult>;
  deleteInspiration(id: string): Promise<ActionResult>;
  exportInspirationsMarkdown(): Promise<ActionResult & { filePath?: string }>;
  openInspirationsFolder(): Promise<void>;
  saveJournal(
    dayKey: string,
    content: string,
    mood?: JournalMood | null,
  ): Promise<ActionResult>;
  deleteJournal(dayKey: string): Promise<ActionResult>;
  openJournalsFolder(): Promise<void>;
  addQuestion(
    text: string,
    category: QuestionItem['category'],
    highImpact: boolean,
    source?: QuestionItem['source'],
  ): Promise<ActionResult>;
  updateQuestion(
    id: string,
    patch: Partial<Pick<QuestionItem, 'text' | 'highImpact' | 'category'>>,
  ): Promise<ActionResult>;
  deleteQuestion(id: string): Promise<ActionResult>;
  backfillNightRecord(
    nightKey: string,
    tier: 'perfect' | 'overdraft' | 'missed',
  ): Promise<ActionResult>;
  adjustNightRecord(
    nightKey: string,
    payload: SleepRecordAdjustmentPayload,
  ): Promise<ActionResult>;

  // Daytime break (eye-rest + stretch + hydration, short & long cycle)
  startDaytimeRest(kind?: DaytimeBreakKind): Promise<DesktopAppState>;
  snoozeDaytimePrompt(): Promise<DesktopAppState>;
  skipDaytimePrompt(): Promise<DesktopAppState>;
  expandDaytimePrompt(): Promise<DesktopAppState>;
  endDaytimeRest(markCompleted?: boolean): Promise<DesktopAppState>;
  addWaterCup(delta?: number): Promise<DesktopAppState>;
  setDaytimeDnd(preset: number | 'today' | null): Promise<DesktopAppState>;
  lockWorkstationForDaytime(): Promise<ActionResult>;
  previewDaytimePrompt(kind?: DaytimeBreakKind): Promise<DesktopAppState>;
  previewDaytimeRest(kind?: DaytimeBreakKind): Promise<DesktopAppState>;

  // Simulation / Drill Mode for daytime testing
  startSimulation(target: SimulationTarget): Promise<DesktopAppState>;
  stopSimulation(): Promise<DesktopAppState>;
  hideWarningWindow(): Promise<void>;
}

declare global {
  interface Window {
    zaodianApi: ZaodianDesktopApi;
  }
}

export type WindowViewMode =
  | 'main'
  | 'warn-30m'
  | 'warn-10m'
  | 'warn-5m'
  | 'warm-tint'
  | 'lock-primary'
  | 'lock-secondary'
  | 'daytime-prompt'
  | 'daytime-rest'
  | 'daytime-rest-secondary';
