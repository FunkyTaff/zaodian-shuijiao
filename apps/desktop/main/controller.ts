import crypto from 'node:crypto';
import { app, dialog, powerMonitor, powerSaveBlocker, shell } from 'electron';
import {
  LocalQuestionBankProvider,
  adjustCoolingForTrackSwitch,
  applyManualBackfillRecord,
  attachVolumeSnapshot,
  backfillMissedNights,
  canModifyTonightOverride,
  cancelInterrogation,
  cancelScheduledSleep,
  completeInterrogationAnswers,
  computeCoolingProgress,
  computeDaytimeSummary,
  computeInitialCoolingTotalSec,
  computeLedgerStats,
  confirmSnooze,
  createDaytimePromptSimulation,
  createFreshSession,
  createInitialDaytimeState,
  endDaytimeRest,
  enterSleepMonitoring,
  expandDaytimePrompt,
  extractDaytimeRuntimeSnapshot,
  formatDateKey,
  generateEmergencyCode,
  getSnoozeTierPolicy,
  isLockscreenPhase,
  isScheduledSleepDue,
  markScheduledSleepTriggered,
  planAudioOnEnterCooling,
  planAudioOnSleepReady,
  planAudioOnWakeOrExit,
  recordWaterCup,
  resolveNightSchedule,
  scheduleDelayedSleep,
  setDaytimeDndUntil,
  settleNightSession,
  skipCoolingUnload,
  skipDaytimePrompt,
  snoozeDaytimePrompt,
  startDaytimeRest,
  startInterrogation,
  tickDaytimeBreak,
  tickNightSession,
  triggerEmergencyEscape,
  type DaytimeBreakKind,
  type DaytimeBreakState,
  type InspirationNote,
  type InterrogationAnswer,
  type NightPhase,
  type NightSession,
  type PersistedAppData,
  type PowerActionType,
  type QuestionItem,
  type SleepDayRecord,
  type SystemVolumeState,
} from '@zaodian/core';
import type {
  ActionResult,
  DesktopAppState,
  DesktopSettings,
  SimulationTarget,
} from '../shared/ipc.js';
import { DesktopJsonRepository } from './storage.js';
import { WindowsNativeBridge } from './nativeBridge.js';
import { WindowManager } from './windowManager.js';
import { AppTrayManager } from './tray.js';

export class DesktopAppController {
  private data!: PersistedAppData;
  private daytimeState!: DaytimeBreakState;
  private lastTickAt: number = Date.now();
  private daytimeRestCompletedAt: number | null = null;
  private daytimePromptAlertAt: number | null = null;
  private realSessionBackup: NightSession | null = null;
  private emergencyCode: string = generateEmergencyCode();
  private lastSettledRecord: SleepDayRecord | null = null;
  private tickTimer: NodeJS.Timeout | null = null;
  private powerSaveBlockerId: number | null = null;
  private readonly gatekeeper = new LocalQuestionBankProvider();

  constructor(
    private readonly repo: DesktopJsonRepository,
    private readonly nativeBridge: WindowsNativeBridge,
    private readonly windows: WindowManager,
    private readonly tray: AppTrayManager,
  ) {}

  async init(): Promise<void> {
    this.data = await this.repo.load();
    this.nativeBridge.start();

    this.nativeBridge.subscribe(() => {
      this.emitState();
    });
    this.nativeBridge.subscribeKeyLock(() => {
      this.emitState();
    });

    // Check abnormal termination or overnight sleep settlement on startup
    const now = Date.now();
    this.lastTickAt = now;
    const todayKey = formatDateKey(new Date(now));
    this.daytimeState = createInitialDaytimeState(
      now,
      this.data.daytimeStats?.[todayKey],
      this.data.daytimeRuntime,
      this.data.settings.daytime,
    );
    await this.reconcileStartupSession(now);
    await this.syncMissedNights(now);

    // Apply login item setting
    this.syncLoginItemSetting();

    // Listen for system sleep/resume to detect next-morning wake
    powerMonitor.on('resume', () => {
      void this.handlePotentialMorningWake();
    });
    powerMonitor.on('unlock-screen', () => {
      void this.handlePotentialMorningWake();
    });

    this.tray.init(this.buildState());
    this.windows.createOrShowMainWindow();
    this.syncSideEffectsForCurrentPhase();

    this.tickTimer = setInterval(() => {
      void this.onTick();
    }, 1000);
  }

  private async reconcileStartupSession(now: number): Promise<void> {
    const lockInfo = this.repo.readActiveSessionLock();
    const existing = this.data.activeSession;

    if (existing && !existing.isSimulation) {
      if (existing.phase === 'SLEEP_MONITORING' && existing.sleepStartedAt) {
        const idleMs = now - existing.sleepStartedAt;
        if (idleMs >= this.data.settings.minSleepHours * 3600_000) {
          const settled = settleNightSession(
            existing,
            now,
            this.data.settings.minSleepHours,
          );
          this.data.records[settled.nightKey] = settled;
          this.lastSettledRecord = settled;
          this.repo.clearActiveSessionLock();
          this.data.activeSession = {
            ...existing,
            phase: 'MORNING_SETTLEMENT',
            wokeAt: now,
          };
          await this.applyAudioRestore(existing);
          await this.saveAndLog('SLEEP_RECORD_SETTLED', { nightKey: settled.nightKey, tier: settled.settlementTier });
          return;
        }
      } else if (lockInfo && isLockscreenPhase(existing.phase)) {
        // Process was force-killed during active lockscreen! Record transparently.
        const interruptedSession: NightSession = {
          ...existing,
          abnormallyInterrupted: true,
        };
        const settled = settleNightSession(
          interruptedSession,
          now,
          this.data.settings.minSleepHours,
        );
        this.data.records[settled.nightKey] = settled;
        this.lastSettledRecord = settled;
        this.repo.clearActiveSessionLock();
        this.data.activeSession = createFreshSession(this.data.settings, now);
        await this.repo.save(this.data);
        return;
      }
    }

    if (!this.data.activeSession || this.data.activeSession.isSimulation) {
      this.repo.clearActiveSessionLock();
      this.data.activeSession = createFreshSession(this.data.settings, now);
      await this.repo.save(this.data);
    }
  }

  private getSession(): NightSession {
    if (!this.data.activeSession) {
      this.data.activeSession = createFreshSession(this.data.settings, Date.now());
    }
    return this.data.activeSession;
  }

  buildState(): DesktopAppState {
    const now = Date.now();
    const session = this.getSession();
    const schedule = resolveNightSchedule(this.data.settings, now);
    const coolingProgress =
      session.phase === 'COOLING'
        ? computeCoolingProgress(session, this.data.settings, now)
        : null;
    const stats = computeLedgerStats(this.data.records, this.data.questions, now);
    const daytimeSummary = computeDaytimeSummary(
      this.daytimeState,
      this.data.settings.daytime,
      now,
      schedule.bedtimeAt,
    );

    return {
      now,
      settings: this.data.settings,
      schedule,
      canModifyTonight: canModifyTonightOverride(this.data.settings, now),
      session,
      coolingProgress,
      nextSnoozeTier: getSnoozeTierPolicy(session.snoozeCount),
      stats,
      questions: this.data.questions,
      inspirations: this.data.inspirations,
      records: this.data.records,
      daytime: this.daytimeState,
      daytimeSummary,
      daytimeRestCompletedAt: this.daytimeRestCompletedAt,
      daytimePromptAlertAt: this.daytimePromptAlertAt,
      volume: this.nativeBridge.getCachedVolume(),
      keyboardHookActive: this.nativeBridge.isKeyboardHookActive(),
      emergencyCode: this.emergencyCode,
      lastSettledRecord: this.lastSettledRecord,
      inspirationsDir: this.repo.inspirationsDir,
    };
  }

  private emitState(): void {
    const state = this.buildState();
    this.windows.syncOverlayForState(state);
    this.tray.update(state);
  }

  private async onTick(): Promise<void> {
    const now = Date.now();
    const deltaSec = Math.max(0, Math.round((now - this.lastTickAt) / 1000));
    this.lastTickAt = now;

    const current = this.getSession();
    const { session: next, previousPhase, phaseChanged } = tickNightSession(
      current,
      this.data.settings,
      now,
    );

    this.data.activeSession = next;

    if (phaseChanged) {
      await this.handlePhaseTransition(previousPhase, next.phase);
      await this.repo.save(this.data);
    }

    // Backfill missed nights automatically when a new night cycle starts
    if (!next.isSimulation && next.nightKey !== current.nightKey) {
      await this.syncMissedNights(now);
    }

    // Advance daytime break rhythm (short eye/water breaks + long stretch breaks)
    const sched = resolveNightSchedule(this.data.settings, now);
    const idleSec = powerMonitor.getSystemIdleTime();
    const prevPromptExpanded =
      this.daytimeState.phase === 'DUE_PROMPT' && this.daytimeState.promptExpanded;
    const daytimeTick = tickDaytimeBreak(
      this.daytimeState,
      this.data.settings.daytime,
      {
        now,
        deltaSec,
        idleSec,
        nightPhase: this.getSession().phase,
        plannedBedtimeAt: sched.bedtimeAt,
      },
    );
    this.daytimeState = daytimeTick.state;
    const nextPromptExpanded =
      this.daytimeState.phase === 'DUE_PROMPT' && this.daytimeState.promptExpanded;
    if (nextPromptExpanded && !prevPromptExpanded) {
      this.daytimePromptAlertAt = now;
    }
    if (daytimeTick.restJustCompleted) {
      this.daytimeRestCompletedAt = now;
    }
    if (daytimeTick.statsChanged) {
      this.persistDaytimeTodayStats();
      await this.repo.save(this.data);
    }

    // Check if scheduled delayed power action countdown has elapsed
    const latest = this.getSession();
    if (isScheduledSleepDue(latest, now)) {
      const action: PowerActionType = latest.scheduledPowerAction ?? 'sleep';
      this.data.activeSession = markScheduledSleepTriggered(latest);
      this.syncPowerSaveBlocker();
      await this.repo.save(this.data);
      this.emitState();
      if (!latest.isSimulation) {
        this.executePowerAction(action);
      }
      return;
    }

    this.emitState();
  }

  private persistDaytimeTodayStats(): void {
    if (!this.data.daytimeStats) {
      this.data.daytimeStats = {};
    }
    this.data.daytimeStats[this.daytimeState.today.dayKey] = {
      ...this.daytimeState.today,
    };
    this.data.daytimeRuntime = extractDaytimeRuntimeSnapshot(
      this.daytimeState,
      Date.now(),
    );
  }

  private async handlePhaseTransition(prev: NightPhase, next: NightPhase): Promise<void> {
    const session = this.getSession();

    // Entering COOLING: set comfortable guidance volume & capture original volume snapshot
    if (next === 'COOLING' && prev !== 'COOLING') {
      this.emergencyCode = generateEmergencyCode();
      const action = planAudioOnEnterCooling(
        this.data.settings.audio,
        Boolean(session.volumeSnapshot),
      );
      if (action.type === 'SET_VOLUME_AND_UNMUTE') {
        const currentVol = await this.nativeBridge.getVolume();
        if (action.captureSnapshot) {
          this.data.activeSession = attachVolumeSnapshot(session, {
            volumePercent: currentVol.volumePercent,
            muted: currentVol.muted,
            capturedAt: Date.now(),
          });
        }
        await this.nativeBridge.setMuted(false);
        await this.nativeBridge.setVolume(action.volumePercent);
      }
    }

    // Cooling completed OR entering sleep monitoring: auto-mute system volume for uninterrupted sleep
    if (
      (next === 'LOCKED_READY' && prev === 'COOLING') ||
      (next === 'SLEEP_MONITORING' && prev !== 'SLEEP_MONITORING')
    ) {
      const sleepAudio = planAudioOnSleepReady(this.data.settings.audio);
      if (sleepAudio.type === 'MUTE_SYSTEM') {
        await this.nativeBridge.setMuted(true);
      }
    }

    // Entering SNOOZE_LOCKED: refresh emergency code
    if (next === 'SNOOZE_LOCKED') {
      this.emergencyCode = generateEmergencyCode();
    }

    this.syncSideEffectsForCurrentPhase();

    if (!session.isSimulation) {
      await this.saveAndLog('SESSION_PHASE_CHANGED', { from: prev, to: next });
    }
  }

  private syncSideEffectsForCurrentPhase(): void {
    const session = this.getSession();
    const locked = isLockscreenPhase(session.phase);

    // Always hide Windows taskbar while lockscreen is active so full screen is truly sealed
    this.nativeBridge.setTaskbarHidden(locked);

    if (locked && this.data.settings.lockStrength.enableKeyboardHook) {
      this.nativeBridge.setKeyboardLock(true);
    } else {
      this.nativeBridge.setKeyboardLock(false);
    }

    if (locked && !session.isSimulation) {
      this.repo.writeActiveSessionLock(session.id, session.nightKey);
    } else if (!locked && session.phase !== 'SNOOZING' && session.phase !== 'SNOOZE_WARN') {
      this.repo.clearActiveSessionLock();
    }

    this.syncPowerSaveBlocker();
  }

  /**
   * 定时休眠倒计时期间保持系统不提前自动休眠，护航后台未跑完的 AI/编译任务；
   * 到点或取消时立刻释放，确保 SetSuspendState 顺利休眠。
   */
  private syncPowerSaveBlocker(): void {
    const session = this.getSession();
    const shouldHoldAwake =
      session.phase === 'SLEEP_MONITORING' &&
      session.scheduledSleepAt != null &&
      !session.scheduledSleepTriggered;

    if (shouldHoldAwake && this.powerSaveBlockerId === null) {
      this.powerSaveBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    } else if (!shouldHoldAwake && this.powerSaveBlockerId !== null) {
      if (powerSaveBlocker.isStarted(this.powerSaveBlockerId)) {
        powerSaveBlocker.stop(this.powerSaveBlockerId);
      }
      this.powerSaveBlockerId = null;
    }
  }

  private async applyAudioRestore(session: NightSession): Promise<void> {
    const restore = planAudioOnWakeOrExit(
      this.data.settings.audio,
      session.volumeSnapshot,
    );
    if (restore.type === 'RESTORE_SNAPSHOT') {
      await this.nativeBridge.setVolume(restore.snapshot.volumePercent);
      await this.nativeBridge.setMuted(restore.snapshot.muted);
    }
  }

  private async handlePotentialMorningWake(): Promise<void> {
    const session = this.getSession();
    if (session.phase !== 'SLEEP_MONITORING' || !session.sleepStartedAt) return;

    const now = Date.now();
    const minMs = session.isSimulation
      ? 0
      : this.data.settings.minSleepHours * 3600_000;

    if (now - session.sleepStartedAt >= minMs) {
      await this.settleActiveSleep(now);
    }
  }

  private async settleActiveSleep(wokeAt: number): Promise<void> {
    const session = this.getSession();
    const minHours = session.isSimulation ? 0 : this.data.settings.minSleepHours;
    const settled = settleNightSession(session, wokeAt, minHours);

    this.lastSettledRecord = settled;
    if (!session.isSimulation) {
      this.data.records[settled.nightKey] = settled;
      this.repo.clearActiveSessionLock();
    }

    this.data.activeSession = {
      ...session,
      phase: 'MORNING_SETTLEMENT',
      wokeAt,
    };

    await this.applyAudioRestore(session);
    this.syncSideEffectsForCurrentPhase();
    await this.repo.save(this.data);
    this.windows.createOrShowMainWindow();
    this.emitState();
  }

  private syncLoginItemSetting(): void {
    try {
      if (app.isPackaged) {
        app.setLoginItemSettings({
          openAtLogin: this.data.settings.lockStrength.launchAtLogin,
          openAsHidden: true,
        });
      }
    } catch {
      // ignore in dev mode
    }
  }

  private async saveAndLog(
    type: 'SESSION_PHASE_CHANGED' | 'INSPIRATION_ADDED' | 'SLEEP_RECORD_SETTLED' | 'SETTINGS_UPDATED',
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.repo.save(this.data);
    await this.repo.appendSyncEvent({
      eventId: crypto.randomUUID(),
      deviceId: this.data.deviceId,
      platform: 'windows',
      timestamp: Date.now(),
      type,
      payload,
    });
  }

  // --- Public IPC handlers ---

  private executePowerAction(action: PowerActionType): boolean {
    if (action === 'hibernate') return this.nativeBridge.hibernateSystem();
    if (action === 'shutdown') return this.nativeBridge.shutdownSystem();
    return this.nativeBridge.sleepSystem();
  }

  async updateSettings(patch: Partial<DesktopSettings>): Promise<DesktopAppState> {
    const prevTrack = this.data.settings.audio.coolingAudioTrack;
    const prevAudioEnabled = this.data.settings.audio.enableBreathingAudio;

    this.data.settings = {
      ...this.data.settings,
      ...patch,
      audio: {
        ...this.data.settings.audio,
        ...(patch.audio ?? {}),
      },
      lockStrength: {
        ...this.data.settings.lockStrength,
        ...(patch.lockStrength ?? {}),
      },
      daytime: {
        ...this.data.settings.daytime,
        ...(patch.daytime ?? {}),
      },
      enableWarnings: {
        ...this.data.settings.enableWarnings,
        ...(patch.enableWarnings ?? {}),
      },
    };

    // Safely adjust cooling target end when switching audio track mid-cooling
    const trackChanged =
      this.data.settings.audio.coolingAudioTrack !== prevTrack ||
      this.data.settings.audio.enableBreathingAudio !== prevAudioEnabled;
    if (trackChanged && this.getSession().phase === 'COOLING') {
      this.data.activeSession = adjustCoolingForTrackSwitch(
        this.getSession(),
        this.data.settings,
        Date.now(),
      );
    }

    // Changing the artwork must not touch Windows startup, keyboard hooks or power state.
    const keys = Object.keys(patch);
    const visualOnly = keys.length > 0 &&
      keys.every((key) => ['nightScene', 'showNightIntro', 'moonChime'].includes(key));
    if (!visualOnly) {
      this.syncLoginItemSetting();
      this.syncSideEffectsForCurrentPhase();
    }
    await this.saveAndLog('SETTINGS_UPDATED', { keys });
    this.emitState();
    return this.buildState();
  }

  async setTonightOverride(hour: number, minute: number): Promise<ActionResult> {
    const now = Date.now();
    if (!canModifyTonightOverride(this.data.settings, now)) {
      return { ok: false, reason: '已进入睡前 30 分钟预警窗口，今晚时间表已锁定' };
    }
    const sched = resolveNightSchedule(this.data.settings, now);
    this.data.settings.tonightOverride = {
      nightKey: sched.nightKey,
      bedtime: { hour, minute },
    };
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async clearTonightOverride(): Promise<ActionResult> {
    const now = Date.now();
    if (!canModifyTonightOverride(this.data.settings, now)) {
      return { ok: false, reason: '已进入睡前 30 分钟预警窗口，无法修改今晚时间表' };
    }
    this.data.settings.tonightOverride = null;
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async setSystemVolume(volumePercent: number): Promise<SystemVolumeState> {
    const res = await this.nativeBridge.setVolume(volumePercent);
    this.emitState();
    return res;
  }

  async setSystemMuted(muted: boolean): Promise<SystemVolumeState> {
    const res = await this.nativeBridge.setMuted(muted);
    this.emitState();
    return res;
  }

  async toggleSystemMute(): Promise<void> {
    const cur = this.nativeBridge.getCachedVolume();
    await this.setSystemMuted(!cur.muted);
  }

  async pickCustomAudioFile(): Promise<
    ActionResult & { fileName?: string; label?: string }
  > {
    const result = await dialog.showOpenDialog({
      title: '选择睡前冷静期轻音乐或语音引导音频',
      properties: ['openFile'],
      filters: [
        {
          name: '音频文件',
          extensions: ['mp3', 'ogg', 'wav', 'm4a', 'flac', 'aac', 'webm'],
        },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, reason: '已取消选择' };
    }
    try {
      const imported = this.repo.importCustomAudioFile(result.filePaths[0]);
      this.data.settings.audio = {
        ...this.data.settings.audio,
        coolingAudioTrack: 'custom',
        customAudioFileName: imported.fileName,
        customAudioLabel: imported.label,
        enableBreathingAudio: true,
      };
      await this.repo.save(this.data);
      this.emitState();
      return { ok: true, fileName: imported.fileName, label: imported.label };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : '导入音频失败',
      };
    }
  }

  async sleepNow(): Promise<DesktopAppState> {
    const now = Date.now();
    const session = this.getSession();
    const prev = session.phase;
    const init = computeInitialCoolingTotalSec(this.data.settings, false, session.timeScale);
    this.data.activeSession = {
      ...session,
      phase: 'COOLING',
      coolingStartedAt: now,
      coolingEndsAt: now + init.totalSec * 1000,
      coolingCompleted: false,
      unloadSkipped: false,
    };
    await this.handlePhaseTransition(prev, 'COOLING');
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async skipUnload(): Promise<DesktopAppState> {
    this.data.activeSession = skipCoolingUnload(
      this.getSession(),
      Date.now(),
      this.data.settings,
    );
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async startInterrogationAction(): Promise<DesktopAppState> {
    const { session, pickedIds } = startInterrogation(
      this.getSession(),
      this.data.questions,
      this.data.recentlyUsedQuestionIds,
    );
    this.data.activeSession = session;
    this.data.recentlyUsedQuestionIds = [
      ...pickedIds,
      ...this.data.recentlyUsedQuestionIds.filter((id) => !pickedIds.includes(id)),
    ].slice(0, 8);
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async cancelInterrogationAction(): Promise<DesktopAppState> {
    this.data.activeSession = cancelInterrogation(this.getSession());
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async submitInterrogation(answers: InterrogationAnswer[]): Promise<ActionResult> {
    const session = this.getSession();
    if (session.phase !== 'INTERROGATING' || !session.activeInterrogation) {
      return { ok: false, reason: '当前不在清醒拷问阶段' };
    }

    const now = Date.now();
    const stats = computeLedgerStats(this.data.records, this.data.questions, now);
    const evaluation = await this.gatekeeper.evaluate(answers, {
      snoozeCountTonight: session.snoozeCount,
      overdraftMinutesTonight: session.overdraftMinutes,
      minCharsPerAnswer: session.activeInterrogation.minCharsPerAnswer,
      stats,
    });

    if (!evaluation.approved) {
      return { ok: false, reason: evaluation.feedback ?? '请认真完成所有问题' };
    }

    this.data.activeSession = completeInterrogationAnswers(session, answers, now);
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async confirmSnoozeAction(
    durationMinutes: number,
    commitment: string,
  ): Promise<ActionResult> {
    const session = this.getSession();
    const prev = session.phase;
    const res = confirmSnooze(session, durationMinutes, commitment, Date.now());
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    this.data.activeSession = res.session;
    await this.handlePhaseTransition(prev, res.session.phase);
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async enterSleepMonitoringAction(
    markLastCommitmentDone?: boolean,
  ): Promise<DesktopAppState> {
    const session = this.getSession();
    const prev = session.phase;
    this.data.activeSession = enterSleepMonitoring(
      session,
      Date.now(),
      markLastCommitmentDone,
    );
    await this.handlePhaseTransition(prev, 'SLEEP_MONITORING');
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async sleepSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult> {
    await this.enterSleepMonitoringAction(markLastCommitmentDone);
    this.data.activeSession = cancelScheduledSleep(this.getSession());
    this.syncPowerSaveBlocker();
    await this.repo.save(this.data);
    const ok = this.nativeBridge.sleepSystem();
    if (!ok) {
      return { ok: false, reason: '已保持锁屏静音，但系统睡眠调用未执行（请检查电源策略）' };
    }
    return { ok: true };
  }

  async hibernateSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult> {
    await this.enterSleepMonitoringAction(markLastCommitmentDone);
    this.data.activeSession = cancelScheduledSleep(this.getSession());
    this.syncPowerSaveBlocker();
    await this.repo.save(this.data);
    const ok = this.nativeBridge.hibernateSystem();
    if (!ok) {
      return {
        ok: false,
        reason: '本机可能未启用 Windows 休眠（可在管理员终端执行 powercfg /h on），已保持静音锁屏',
      };
    }
    return { ok: true };
  }

  async shutdownSystemNow(markLastCommitmentDone?: boolean): Promise<ActionResult> {
    await this.enterSleepMonitoringAction(markLastCommitmentDone);
    this.data.activeSession = cancelScheduledSleep(this.getSession());
    this.syncPowerSaveBlocker();
    await this.repo.save(this.data);
    const ok = this.nativeBridge.shutdownSystem();
    if (!ok) {
      return { ok: false, reason: '系统关机命令未能启动，请检查系统权限' };
    }
    return { ok: true };
  }

  async scheduleSleepAfter(
    delayMinutes: number,
    markLastCommitmentDone?: boolean,
    powerAction: PowerActionType = 'sleep',
  ): Promise<ActionResult> {
    const session = this.getSession();
    const prev = session.phase;
    const res = scheduleDelayedSleep(
      session,
      delayMinutes,
      Date.now(),
      markLastCommitmentDone,
      powerAction,
    );
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    this.data.activeSession = res.session;
    await this.handlePhaseTransition(prev, 'SLEEP_MONITORING');
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async cancelScheduledSleepAction(): Promise<DesktopAppState> {
    this.data.activeSession = cancelScheduledSleep(this.getSession());
    this.syncPowerSaveBlocker();
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async lockWorkstationNow(markLastCommitmentDone?: boolean): Promise<ActionResult> {
    await this.enterSleepMonitoringAction(markLastCommitmentDone);
    this.nativeBridge.lockWorkstation();
    return { ok: true };
  }

  async wakeAndSettle(): Promise<ActionResult> {
    const session = this.getSession();
    if (session.phase !== 'SLEEP_MONITORING' || !session.sleepStartedAt) {
      return { ok: false, reason: '当前不在夜间静置监控状态' };
    }
    const now = Date.now();
    const minMs = session.isSimulation
      ? 0
      : this.data.settings.minSleepHours * 3600_000;
    const elapsed = now - session.sleepStartedAt;
    if (elapsed < minMs) {
      const remainMin = Math.ceil((minMs - elapsed) / 60_000);
      const h = Math.floor(remainMin / 60);
      const m = remainMin % 60;
      return {
        ok: false,
        reason: `距静置达标还差 ${h > 0 ? `${h} 小时 ` : ''}${m} 分钟；若需提前结束请点击下方「申请退出锁屏」`,
      };
    }
    await this.settleActiveSleep(now);
    return { ok: true };
  }

  async dismissMorningSettlement(): Promise<DesktopAppState> {
    const session = this.getSession();
    if (session.isSimulation) {
      return this.stopSimulation();
    }
    this.lastSettledRecord = null;
    this.data.activeSession = createFreshSession(this.data.settings, Date.now());
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async triggerEmergencyEscapeAction(inputCode: string): Promise<ActionResult> {
    if (inputCode.trim().toUpperCase() !== this.emergencyCode) {
      return { ok: false, reason: '应急码不匹配，请仔细核对屏幕上的 8 位代码' };
    }

    const now = Date.now();
    const session = this.getSession();
    const escaped = triggerEmergencyEscape(session, now);

    if (session.isSimulation) {
      return {
        ok: true,
        ...(await this.stopSimulation(), {}),
      };
    }

    const settled = settleNightSession(escaped, now, this.data.settings.minSleepHours);
    this.data.records[settled.nightKey] = settled;
    this.lastSettledRecord = settled;
    this.repo.clearActiveSessionLock();
    await this.applyAudioRestore(session);

    this.data.activeSession = createFreshSession(this.data.settings, now);
    this.syncSideEffectsForCurrentPhase();
    await this.repo.save(this.data);
    this.windows.createOrShowMainWindow();
    this.emitState();
    return { ok: true };
  }

  async addInspiration(
    content: string,
    source: InspirationNote['source'],
  ): Promise<ActionResult> {
    const trimmed = content.trim();
    if (!trimmed) {
      return { ok: false, reason: '请输入灵感内容' };
    }
    const now = Date.now();
    const session = this.getSession();
    const note: InspirationNote = {
      id: `insp-${now}-${crypto.randomBytes(2).toString('hex')}`,
      nightKey: session.nightKey,
      createdAt: now,
      source,
      content: trimmed,
      deviceId: this.data.deviceId,
    };
    this.data.inspirations.unshift(note);
    await this.repo.appendInspirationMarkdown(note);
    await this.saveAndLog('INSPIRATION_ADDED', { id: note.id, source });
    this.emitState();
    return { ok: true };
  }

  async openInspirationsFolder(): Promise<void> {
    await shell.openPath(this.repo.inspirationsDir);
  }

  async addQuestion(
    text: string,
    category: QuestionItem['category'],
    highImpact: boolean,
    source: QuestionItem['source'] = 'user',
  ): Promise<ActionResult> {
    const trimmed = text.trim();
    if ([...trimmed].length < 4) {
      return { ok: false, reason: '问题内容至少需要 4 个字' };
    }
    const item: QuestionItem = {
      id: `q-user-${Date.now()}`,
      text: trimmed,
      category,
      highImpact,
      createdAt: Date.now(),
      source,
    };
    this.data.questions.unshift(item);
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async updateQuestion(
    id: string,
    patch: Partial<Pick<QuestionItem, 'text' | 'highImpact' | 'category'>>,
  ): Promise<ActionResult> {
    const idx = this.data.questions.findIndex((q) => q.id === id);
    if (idx < 0) return { ok: false, reason: '题目不存在' };
    this.data.questions[idx] = { ...this.data.questions[idx], ...patch };
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  async deleteQuestion(id: string): Promise<ActionResult> {
    if (this.data.questions.length <= 4) {
      return { ok: false, reason: '题库至少保留 4 道题，防止脱敏失效' };
    }
    this.data.questions = this.data.questions.filter((q) => q.id !== id);
    await this.repo.save(this.data);
    this.emitState();
    return { ok: true };
  }

  // --- Daytime Simulation / Drill Mode ---

  async startSimulation(target: SimulationTarget): Promise<DesktopAppState> {
    const now = Date.now();
    const cur = this.getSession();
    if (!cur.isSimulation) {
      this.realSessionBackup = cur;
    }

    const base = createFreshSession(this.data.settings, now, {
      isSimulation: true,
      timeScale: 1, // 1:1 真实完整时长与门槛，真实感受夜间流程（不污染正式账本）
    });

    const prevPhase = cur.phase;

    if (target === 'WARN_30M') {
      base.phase = 'WARN_30M';
      base.plannedShutdownAt = now + 29 * 60_000;
    } else if (target === 'WARN_10M') {
      base.phase = 'WARN_10M';
      base.plannedShutdownAt = now + 9 * 60_000 + 30_000;
    } else if (target === 'WARN_5M') {
      base.phase = 'WARN_5M';
      base.plannedShutdownAt = now + 4 * 60_000 + 45_000;
    } else if (target === 'COOLING') {
      const init = computeInitialCoolingTotalSec(this.data.settings, false, 1);
      base.phase = 'COOLING';
      base.coolingStartedAt = now;
      base.coolingEndsAt = now + init.totalSec * 1000;
    } else if (target === 'LOCKED_READY') {
      base.phase = 'LOCKED_READY';
      base.coolingStartedAt = now - 300_000;
      base.coolingCompleted = true;
    } else if (target === 'SNOOZE_LOCKED') {
      base.phase = 'SNOOZE_LOCKED';
      base.coolingCompleted = true;
      base.snoozeCount = 1;
      base.overdraftMinutes = 15;
      base.snoozes = [
        {
          index: 1,
          startedAt: now - 15 * 60_000,
          durationMinutes: 15,
          endsAt: now,
          commitment: '只跑完当前这轮 AI 生成的测试并提交代码',
        },
      ];
    } else if (target === 'MORNING_SETTLEMENT') {
      base.phase = 'MORNING_SETTLEMENT';
      base.coolingCompleted = true;
      base.sleepStartedAt = now - 7.5 * 3600_000;
      base.wokeAt = now;
      this.lastSettledRecord = settleNightSession(base, now, 4);
    }

    this.data.activeSession = base;
    await this.handlePhaseTransition(prevPhase, base.phase);
    this.emitState();
    return this.buildState();
  }

  async stopSimulation(): Promise<DesktopAppState> {
    const cur = this.getSession();
    if (cur.isSimulation) {
      if (cur.volumeSnapshot) {
        await this.nativeBridge.setVolume(cur.volumeSnapshot.volumePercent);
        await this.nativeBridge.setMuted(cur.volumeSnapshot.muted);
      }
      this.lastSettledRecord = null;
      this.data.activeSession =
        this.realSessionBackup ?? createFreshSession(this.data.settings, Date.now());
      this.realSessionBackup = null;
      this.syncSideEffectsForCurrentPhase();
      this.emitState();
    }
    return this.buildState();
  }

  private async syncMissedNights(now: number): Promise<void> {
    const active = this.data.activeSession;
    const excludeNightKey =
      active &&
      !active.isSimulation &&
      active.phase === 'SLEEP_MONITORING'
        ? active.nightKey
        : undefined;

    const res = backfillMissedNights(
      this.data.records,
      this.data.settings,
      now,
      {
        firstUsedNightKey: this.data.firstUsedNightKey,
        excludeNightKey,
      },
    );

    const firstKeyChanged = this.data.firstUsedNightKey !== res.firstUsedNightKey;
    if (res.addedKeys.length > 0 || firstKeyChanged) {
      this.data.records = res.records;
      this.data.firstUsedNightKey = res.firstUsedNightKey;
      await this.repo.save(this.data);
    }
  }

  async backfillNightRecordAction(
    nightKey: string,
    tier: 'perfect' | 'overdraft' | 'missed',
  ): Promise<ActionResult> {
    const res = applyManualBackfillRecord(
      this.data.records,
      nightKey,
      tier,
      this.data.settings,
    );
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    this.data.records = res.records;
    await this.saveAndLog('SLEEP_RECORD_SETTLED', {
      nightKey,
      tier,
      manualBackfill: tier !== 'missed',
    });
    this.emitState();
    return { ok: true };
  }

  hideWarningWindow(): void {
    this.windows.hideWarningOverlayTemporarily();
  }

  // --- Daytime Break Actions (Short Eye/Water + Long Stretch) ---

  async startDaytimeRestAction(kind?: DaytimeBreakKind): Promise<DesktopAppState> {
    this.daytimeState = startDaytimeRest(
      this.daytimeState,
      this.data.settings.daytime,
      Date.now(),
      { kind },
    );
    this.emitState();
    return this.buildState();
  }

  async snoozeDaytimePromptAction(): Promise<DesktopAppState> {
    this.daytimeState = snoozeDaytimePrompt(
      this.daytimeState,
      this.data.settings.daytime,
      Date.now(),
    );
    this.emitState();
    return this.buildState();
  }

  async skipDaytimePromptAction(): Promise<DesktopAppState> {
    const wasSim = this.daytimeState.isSimulation;
    this.daytimeState = skipDaytimePrompt(
      this.daytimeState,
      this.data.settings.daytime,
    );
    if (!wasSim) {
      this.persistDaytimeTodayStats();
      await this.repo.save(this.data);
    }
    this.emitState();
    return this.buildState();
  }

  async expandDaytimePromptAction(): Promise<DesktopAppState> {
    this.daytimeState = expandDaytimePrompt(this.daytimeState);
    this.emitState();
    return this.buildState();
  }

  async endDaytimeRestAction(markCompleted?: boolean): Promise<DesktopAppState> {
    const res = endDaytimeRest(
      this.daytimeState,
      this.data.settings.daytime,
      Date.now(),
      markCompleted,
    );
    this.daytimeState = res.state;
    if (res.statsChanged) {
      this.persistDaytimeTodayStats();
      await this.repo.save(this.data);
    }
    this.emitState();
    return this.buildState();
  }

  async addWaterCupAction(delta = 1): Promise<DesktopAppState> {
    this.daytimeState = recordWaterCup(this.daytimeState, delta);
    this.persistDaytimeTodayStats();
    await this.repo.save(this.data);
    this.emitState();
    return this.buildState();
  }

  async setDaytimeDndAction(
    preset: number | 'today' | null,
  ): Promise<DesktopAppState> {
    const now = Date.now();
    let untilAt: number | null = null;
    if (preset === 'today') {
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      untilAt = endOfDay.getTime();
    } else if (typeof preset === 'number' && preset > 0) {
      untilAt = now + preset * 60_000;
    }
    this.daytimeState = setDaytimeDndUntil(this.daytimeState, untilAt);
    this.emitState();
    return this.buildState();
  }

  lockWorkstationForDaytimeAction(): ActionResult {
    const ok = this.nativeBridge.lockWorkstation();
    return ok ? { ok: true } : { ok: false, reason: '调用 Windows 锁屏失败' };
  }

  async previewDaytimePromptAction(
    kind: DaytimeBreakKind = 'short',
  ): Promise<DesktopAppState> {
    this.daytimeState = createDaytimePromptSimulation(
      this.daytimeState,
      Date.now(),
      kind,
    );
    this.emitState();
    return this.buildState();
  }

  async previewDaytimeRestAction(
    kind: DaytimeBreakKind = 'short',
  ): Promise<DesktopAppState> {
    this.daytimeState = startDaytimeRest(
      this.daytimeState,
      this.data.settings.daytime,
      Date.now(),
      { kind, isSimulation: true },
    );
    this.emitState();
    return this.buildState();
  }

  dispose(): void {
    if (this.daytimeState && this.data) {
      this.persistDaytimeTodayStats();
      void this.repo.save(this.data);
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.powerSaveBlockerId !== null) {
      if (powerSaveBlocker.isStarted(this.powerSaveBlockerId)) {
        powerSaveBlocker.stop(this.powerSaveBlockerId);
      }
      this.powerSaveBlockerId = null;
    }
    this.nativeBridge.dispose();
    this.tray.dispose();
    this.windows.dispose();
  }
}
