import type {
  DaytimeBreakKind,
  DaytimeBreakSettings,
  DaytimeBreakState,
  DaytimeBreakSummary,
  DaytimeDailyStats,
  DaytimeRuntimeSnapshot,
  NightPhase,
} from '../types.js';
import { formatDateKey } from '../schedule/schedule.js';

export function resolveBreakKindForRound(
  roundInCycle: number,
  settings: DaytimeBreakSettings,
): DaytimeBreakKind {
  if (!settings.enableLongBreak) return 'short';
  const every = Math.max(2, Math.round(settings.longBreakEveryRounds));
  return roundInCycle >= every ? 'long' : 'short';
}

export function resolveDurationSecForKind(
  kind: DaytimeBreakKind,
  settings: DaytimeBreakSettings,
): number {
  if (kind === 'long') {
    return Math.max(30, Math.round(settings.longBreakDurationSec));
  }
  return Math.max(10, Math.round(settings.breakDurationSec));
}

export function advanceCycleRound(
  roundInCycle: number,
  completedKind: DaytimeBreakKind,
  settings: DaytimeBreakSettings,
): number {
  if (!settings.enableLongBreak) return 1;
  const every = Math.max(2, Math.round(settings.longBreakEveryRounds));
  // 只有真正完成了「长休息」才重置周期回第 1 轮；
  // 若已到长休息轮次却主动选了「短休息」，保留在长休息轮次，不跳过待还的长休息！
  if (completedKind === 'long') {
    return 1;
  }
  return Math.min(every, roundInCycle + 1);
}

export function createEmptyDaytimeDailyStats(dayKey: string): DaytimeDailyStats {
  return {
    dayKey,
    completedBreaks: 0,
    completedShortBreaks: 0,
    completedLongBreaks: 0,
    skippedBreaks: 0,
    naturalIdleResets: 0,
    waterCups: 0,
    longestSessionMinutes: 0,
    totalActiveMinutes: 0,
  };
}

export function createInitialDaytimeState(
  now: number,
  savedToday?: DaytimeDailyStats | null,
  savedRuntime?: DaytimeRuntimeSnapshot | null,
  settings?: DaytimeBreakSettings,
): DaytimeBreakState {
  const dayKey = formatDateKey(new Date(now));
  const today =
    savedToday && savedToday.dayKey === dayKey
      ? {
          ...createEmptyDaytimeDailyStats(dayKey),
          ...savedToday,
        }
      : createEmptyDaytimeDailyStats(dayKey);

  const idleResetMs = Math.max(1, settings?.idleResetMinutes ?? 5) * 60_000;
  const canRestoreRuntime =
    savedRuntime != null &&
    savedRuntime.dayKey === dayKey &&
    now >= savedRuntime.updatedAt &&
    now - savedRuntime.updatedAt < idleResetMs;

  const roundInCycle = canRestoreRuntime
    ? Math.max(1, savedRuntime.roundInCycle)
    : 1;
  const currentBreakKind = settings
    ? resolveBreakKindForRound(roundInCycle, settings)
    : 'short';

  return {
    dayKey,
    phase: 'WORKING',
    roundInCycle,
    currentBreakKind,
    activeSeconds: canRestoreRuntime ? Math.max(0, savedRuntime.activeSeconds) : 0,
    continuousSittingSeconds: canRestoreRuntime
      ? Math.max(0, savedRuntime.continuousSittingSeconds)
      : 0,
    snoozeCount: canRestoreRuntime ? Math.max(0, savedRuntime.snoozeCount) : 0,
    snoozeUntilAt: null,
    dueSinceAt: null,
    promptExpanded: false,
    restStartedAt: null,
    restEndsAt: null,
    dndUntilAt: null,
    hydratedThisBreak: false,
    isSimulation: false,
    today,
  };
}

export function extractDaytimeRuntimeSnapshot(
  state: DaytimeBreakState,
  now: number,
): DaytimeRuntimeSnapshot {
  return {
    dayKey: state.dayKey,
    roundInCycle: state.roundInCycle,
    activeSeconds: state.activeSeconds,
    continuousSittingSeconds: state.continuousSittingSeconds,
    snoozeCount: state.snoozeCount,
    updatedAt: now,
  };
}

/**
 * 距离目标入睡前 <= hydrationCutoffBeforeBedMinutes 时，自动隐藏喝水提醒，防止睡前喝水导致半夜起夜
 */
export function isHydrationMutedForBedtime(
  settings: DaytimeBreakSettings,
  now: number,
  plannedBedtimeAt: number,
): boolean {
  if (!settings.enableHydration) return false;
  if (settings.hydrationCutoffBeforeBedMinutes <= 0) return false;
  const msUntilBed = plannedBedtimeAt - now;
  return msUntilBed <= settings.hydrationCutoffBeforeBedMinutes * 60_000;
}

export interface DaytimeTickInput {
  now: number;
  deltaSec: number;
  /** 系统键鼠空闲秒数（来自 Electron powerMonitor.getSystemIdleTime） */
  idleSec: number;
  /** 当前夜间流程阶段（非 IDLE 时白天提醒自动退场） */
  nightPhase: NightPhase;
  plannedBedtimeAt: number;
}

export interface DaytimeTickResult {
  state: DaytimeBreakState;
  restJustCompleted: boolean;
  naturalResetTriggered: boolean;
  statsChanged: boolean;
}

/**
 * 白天中场休整（短休息护眼喝水 + 每 N 轮长休息彻底放松）纯状态机推进函数（每秒调用一次）
 */
export function tickDaytimeBreak(
  prev: DaytimeBreakState,
  settings: DaytimeBreakSettings,
  input: DaytimeTickInput,
): DaytimeTickResult {
  const { now, idleSec, nightPhase } = input;
  const rawDeltaSec = Math.max(0, input.deltaSec);
  const deltaSec = Math.min(60, rawDeltaSec);
  let state = prev;
  let restJustCompleted = false;
  let naturalResetTriggered = false;
  let statsChanged = false;

  // 1. 跨天自动重置今日轻统计
  const currentDayKey = formatDateKey(new Date(now));
  if (state.dayKey !== currentDayKey && !state.isSimulation) {
    state = createInitialDaytimeState(now);
    statsChanged = true;
  }

  const isNightActive = nightPhase !== 'IDLE' && nightPhase !== 'MORNING_SETTLEMENT';

  // 2. 正在休整倒计时（包括演练预览）
  if (state.phase === 'RESTING') {
    if (isNightActive && !state.isSimulation) {
      return {
        state: {
          ...state,
          phase: 'PAUSED_NIGHT',
          restStartedAt: null,
          restEndsAt: null,
          dueSinceAt: null,
          promptExpanded: false,
        },
        restJustCompleted: false,
        naturalResetTriggered: false,
        statsChanged,
      };
    }

    if (state.restEndsAt != null && now >= state.restEndsAt) {
      restJustCompleted = true;
      const doneKind = state.currentBreakKind;
      const nextRound = state.isSimulation
        ? state.roundInCycle
        : advanceCycleRound(state.roundInCycle, doneKind, settings);
      const nextKind = resolveBreakKindForRound(nextRound, settings);

      const nextToday = state.isSimulation
        ? state.today
        : {
            ...state.today,
            completedBreaks: state.today.completedBreaks + 1,
            completedShortBreaks:
              state.today.completedShortBreaks + (doneKind === 'short' ? 1 : 0),
            completedLongBreaks:
              state.today.completedLongBreaks + (doneKind === 'long' ? 1 : 0),
          };
      statsChanged = statsChanged || !state.isSimulation;

      return {
        state: {
          ...state,
          phase: 'WORKING',
          roundInCycle: nextRound,
          currentBreakKind: nextKind,
          activeSeconds: 0,
          // 短休息后保持轻度久坐计数还是清零？短休主打护眼+喝水不离座，长休或离开电脑才彻底清零久坐！
          continuousSittingSeconds:
            doneKind === 'long' ? 0 : state.continuousSittingSeconds,
          snoozeCount: 0,
          snoozeUntilAt: null,
          dueSinceAt: null,
          promptExpanded: false,
          restStartedAt: null,
          restEndsAt: null,
          hydratedThisBreak: false,
          isSimulation: false,
          today: nextToday,
        },
        restJustCompleted,
        naturalResetTriggered,
        statsChanged,
      };
    }
    return { state, restJustCompleted, naturalResetTriggered, statsChanged };
  }

  // 3. 演练预览浮窗时保持不动
  if (state.isSimulation && state.phase === 'DUE_PROMPT') {
    return { state, restJustCompleted, naturalResetTriggered, statsChanged };
  }

  // 4. 夜间流程优先：只要进入 WARN_30M 及之后阶段，白天提醒自动静默退场（次日 MORNING_SETTLEMENT 属于白天，不阻塞白天休整）
  if (isNightActive) {
    if (state.phase !== 'PAUSED_NIGHT') {
      state = {
        ...state,
        phase: 'PAUSED_NIGHT',
        dueSinceAt: null,
        promptExpanded: false,
      };
    }
    return { state, restJustCompleted, naturalResetTriggered, statsChanged };
  }

  // 从夜间恢复到白天 IDLE
  if (state.phase === 'PAUSED_NIGHT') {
    state = {
      ...state,
      phase: 'WORKING',
      roundInCycle: 1,
      currentBreakKind: resolveBreakKindForRound(1, settings),
      activeSeconds: 0,
      continuousSittingSeconds: 0,
      snoozeCount: 0,
      snoozeUntilAt: null,
      dueSinceAt: null,
      promptExpanded: false,
    };
  }

  // 5. 若用户关闭白天提醒，静默归位
  if (!settings.enabled) {
    if (state.phase !== 'WORKING' || state.dueSinceAt != null) {
      state = {
        ...state,
        phase: 'WORKING',
        dueSinceAt: null,
        promptExpanded: false,
        snoozeUntilAt: null,
      };
    }
    return { state, restJustCompleted, naturalResetTriggered, statsChanged };
  }

  // 6. 专注免打扰检查
  if (state.dndUntilAt != null) {
    if (now < state.dndUntilAt) {
      if (state.phase !== 'PAUSED_DND') {
        state = {
          ...state,
          phase: 'PAUSED_DND',
          dueSinceAt: null,
          promptExpanded: false,
        };
      }
      return { state, restJustCompleted, naturalResetTriggered, statsChanged };
    }
    state = {
      ...state,
      phase: 'WORKING',
      dndUntilAt: null,
    };
  }

  // 7. 智能空闲重置：离开键鼠 >= idleResetMinutes 分钟（或系统休眠/暂停超过该时长），判定为自然起身大休息，静默清零久坐与周期
  const idleResetSec = Math.max(60, Math.round(settings.idleResetMinutes * 60));
  if (idleSec >= idleResetSec || rawDeltaSec >= idleResetSec) {
    if (state.continuousSittingSeconds >= 120 || state.phase === 'DUE_PROMPT') {
      naturalResetTriggered = true;
      statsChanged = true;
      state = {
        ...state,
        phase: 'WORKING',
        roundInCycle: 1,
        currentBreakKind: resolveBreakKindForRound(1, settings),
        activeSeconds: 0,
        continuousSittingSeconds: 0,
        snoozeCount: 0,
        snoozeUntilAt: null,
        dueSinceAt: null,
        promptExpanded: false,
        hydratedThisBreak: false,
        today: {
          ...state.today,
          naturalIdleResets: state.today.naturalIdleResets + 1,
        },
      };
    } else if (state.activeSeconds > 0) {
      state = {
        ...state,
        activeSeconds: 0,
        continuousSittingSeconds: 0,
      };
    }
    return { state, restJustCompleted, naturalResetTriggered, statsChanged };
  }

  // 8. 持续用屏计时：只要未达到自然离开阈值（idleSec < idleResetSec），阅读文档、思考、等 AI 输出或看视频都属于持续用屏久坐，不再在 30 秒后误暂停！
  let nextActiveSec = state.activeSeconds;
  let nextSittingSec = state.continuousSittingSeconds;
  let nextToday = state.today;

  if (deltaSec > 0) {
    nextActiveSec += deltaSec;
    nextSittingSec += deltaSec;

    const sittingMin = Math.floor(nextSittingSec / 60);
    const prevActiveMin = Math.floor(state.activeSeconds / 60);
    const curActiveMin = Math.floor(nextActiveSec / 60);

    if (sittingMin > nextToday.longestSessionMinutes || curActiveMin > prevActiveMin) {
      nextToday = {
        ...nextToday,
        longestSessionMinutes: Math.max(nextToday.longestSessionMinutes, sittingMin),
        totalActiveMinutes:
          nextToday.totalActiveMinutes + Math.max(0, curActiveMin - prevActiveMin),
      };
      statsChanged = true;
    }
  }

  const nextPlannedKind = resolveBreakKindForRound(state.roundInCycle, settings);
  state = {
    ...state,
    currentBreakKind: state.phase === 'WORKING' ? nextPlannedKind : state.currentBreakKind,
    activeSeconds: nextActiveSec,
    continuousSittingSeconds: nextSittingSec,
    today: nextToday,
  };

  // 9. 到点判定与心流间隙展开
  const intervalSec = Math.max(60, Math.round(settings.intervalMinutes * 60));
  const snoozeDone = state.snoozeUntilAt != null && now >= state.snoozeUntilAt;
  const inSnooze = state.snoozeUntilAt != null && now < state.snoozeUntilAt;

  if (state.phase === 'WORKING') {
    if (!inSnooze && (snoozeDone || state.activeSeconds >= intervalSec)) {
      const flowDelay = Math.max(0, settings.flowDelaySec);
      const shouldExpandImmediately = flowDelay === 0 || idleSec >= flowDelay;
      state = {
        ...state,
        phase: 'DUE_PROMPT',
        currentBreakKind: resolveBreakKindForRound(state.roundInCycle, settings),
        snoozeUntilAt: null,
        dueSinceAt: now,
        promptExpanded: shouldExpandImmediately,
        hydratedThisBreak: false,
      };
    }
  } else if (state.phase === 'DUE_PROMPT' && !state.promptExpanded) {
    const flowDelay = Math.max(0, settings.flowDelaySec);
    const waitedSec = state.dueSinceAt != null ? (now - state.dueSinceAt) / 1000 : 0;
    if (idleSec >= flowDelay || waitedSec >= 90) {
      state = {
        ...state,
        promptExpanded: true,
      };
    }
  }

  return { state, restJustCompleted, naturalResetTriggered, statsChanged };
}

export function expandDaytimePrompt(state: DaytimeBreakState): DaytimeBreakState {
  if (state.phase !== 'DUE_PROMPT') return state;
  return { ...state, promptExpanded: true };
}

export function startDaytimeRest(
  state: DaytimeBreakState,
  settings: DaytimeBreakSettings,
  now: number,
  options?: {
    kind?: DaytimeBreakKind;
    isSimulation?: boolean;
    durationSecOverride?: number;
  },
): DaytimeBreakState {
  const kind = options?.kind ?? resolveBreakKindForRound(state.roundInCycle, settings);
  const durationSec = Math.max(
    10,
    Math.round(options?.durationSecOverride ?? resolveDurationSecForKind(kind, settings)),
  );
  return {
    ...state,
    phase: 'RESTING',
    currentBreakKind: kind,
    dueSinceAt: null,
    promptExpanded: false,
    snoozeUntilAt: null,
    restStartedAt: now,
    restEndsAt: now + durationSec * 1000,
    isSimulation: options?.isSimulation ?? state.isSimulation,
  };
}

export function snoozeDaytimePrompt(
  state: DaytimeBreakState,
  settings: DaytimeBreakSettings,
  now: number,
): DaytimeBreakState {
  if (state.isSimulation) {
    return {
      ...state,
      phase: 'WORKING',
      dueSinceAt: null,
      promptExpanded: false,
      isSimulation: false,
    };
  }
  const snoozeMs = Math.max(1, settings.snoozeMinutes) * 60_000;
  return {
    ...state,
    phase: 'WORKING',
    snoozeCount: state.snoozeCount + 1,
    snoozeUntilAt: now + snoozeMs,
    dueSinceAt: null,
    promptExpanded: false,
  };
}

export function skipDaytimePrompt(
  state: DaytimeBreakState,
  settings: DaytimeBreakSettings,
): DaytimeBreakState {
  if (state.isSimulation) {
    return {
      ...state,
      phase: 'WORKING',
      dueSinceAt: null,
      promptExpanded: false,
      isSimulation: false,
    };
  }
  // 关闭/跳过弹窗 = 本轮未休息：绝不推进轮次、不打勾、不清零连续用屏，仅重新开始一轮倒计时并记录未休次数
  return {
    ...state,
    phase: 'WORKING',
    currentBreakKind: resolveBreakKindForRound(state.roundInCycle, settings),
    activeSeconds: 0,
    snoozeCount: 0,
    snoozeUntilAt: null,
    dueSinceAt: null,
    promptExpanded: false,
    hydratedThisBreak: false,
    isSimulation: false,
    today: {
      ...state.today,
      skippedBreaks: (state.today.skippedBreaks ?? 0) + 1,
    },
  };
}

export function endDaytimeRest(
  state: DaytimeBreakState,
  settings: DaytimeBreakSettings,
  now: number,
  markCompleted?: boolean,
): { state: DaytimeBreakState; statsChanged: boolean } {
  if (state.phase !== 'RESTING') {
    return { state, statsChanged: false };
  }
  const elapsedSec =
    state.restStartedAt != null ? Math.max(0, (now - state.restStartedAt) / 1000) : 0;
  const minCountSec = state.currentBreakKind === 'long' ? 30 : 12;
  const counted = markCompleted ?? elapsedSec >= minCountSec;
  const shouldIncrement = counted && !state.isSimulation;
  const doneKind = state.currentBreakKind;

  const nextRound =
    counted && !state.isSimulation
      ? advanceCycleRound(state.roundInCycle, doneKind, settings)
      : state.roundInCycle;

  return {
    statsChanged: shouldIncrement,
    state: {
      ...state,
      phase: 'WORKING',
      roundInCycle: nextRound,
      currentBreakKind: resolveBreakKindForRound(nextRound, settings),
      activeSeconds: counted ? 0 : state.activeSeconds,
      continuousSittingSeconds:
        counted && doneKind === 'long' ? 0 : state.continuousSittingSeconds,
      snoozeCount: counted ? 0 : state.snoozeCount,
      snoozeUntilAt: null,
      dueSinceAt: null,
      promptExpanded: false,
      restStartedAt: null,
      restEndsAt: null,
      hydratedThisBreak: false,
      isSimulation: false,
      today: shouldIncrement
        ? {
            ...state.today,
            completedBreaks: state.today.completedBreaks + 1,
            completedShortBreaks:
              state.today.completedShortBreaks + (doneKind === 'short' ? 1 : 0),
            completedLongBreaks:
              state.today.completedLongBreaks + (doneKind === 'long' ? 1 : 0),
          }
        : state.today,
    },
  };
}

export function recordWaterCup(
  state: DaytimeBreakState,
  delta = 1,
): DaytimeBreakState {
  const nextCups = Math.max(0, Math.min(30, state.today.waterCups + delta));
  return {
    ...state,
    hydratedThisBreak: delta > 0 ? true : state.hydratedThisBreak,
    today: {
      ...state.today,
      waterCups: nextCups,
    },
  };
}

export function setDaytimeDndUntil(
  state: DaytimeBreakState,
  dndUntilAt: number | null,
): DaytimeBreakState {
  if (dndUntilAt == null) {
    return {
      ...state,
      phase: state.phase === 'PAUSED_DND' ? 'WORKING' : state.phase,
      dndUntilAt: null,
    };
  }
  return {
    ...state,
    phase: 'PAUSED_DND',
    dndUntilAt,
    dueSinceAt: null,
    promptExpanded: false,
  };
}

export function createDaytimePromptSimulation(
  state: DaytimeBreakState,
  now: number,
  kind: DaytimeBreakKind = 'short',
): DaytimeBreakState {
  return {
    ...state,
    phase: 'DUE_PROMPT',
    currentBreakKind: kind,
    dueSinceAt: now,
    promptExpanded: true,
    hydratedThisBreak: false,
    isSimulation: true,
  };
}

export function computeDaytimeSummary(
  state: DaytimeBreakState,
  settings: DaytimeBreakSettings,
  now: number,
  plannedBedtimeAt: number,
): DaytimeBreakSummary {
  const intervalSec = Math.max(60, Math.round(settings.intervalMinutes * 60));
  let remainingWorkSec = Math.max(0, Math.ceil(intervalSec - state.activeSeconds));
  if (state.snoozeUntilAt != null && state.snoozeUntilAt > now) {
    remainingWorkSec = Math.max(0, Math.ceil((state.snoozeUntilAt - now) / 1000));
  } else if (state.phase === 'DUE_PROMPT') {
    remainingWorkSec = 0;
  }

  const restRemainingSec =
    state.phase === 'RESTING' && state.restEndsAt != null
      ? Math.max(0, Math.ceil((state.restEndsAt - now) / 1000))
      : 0;

  const hydrationMutedForBedtime = isHydrationMutedForBedtime(
    settings,
    now,
    plannedBedtimeAt,
  );
  const showHydration = settings.enableHydration && !hydrationMutedForBedtime;

  const dndRemainingMinutes =
    state.dndUntilAt != null && state.dndUntilAt > now
      ? Math.max(1, Math.ceil((state.dndUntilAt - now) / 60_000))
      : null;

  const nextBreakKind =
    state.phase === 'DUE_PROMPT' || state.phase === 'RESTING'
      ? state.currentBreakKind
      : resolveBreakKindForRound(state.roundInCycle, settings);

  return {
    remainingWorkSec,
    restRemainingSec,
    continuousSittingMinutes: Math.floor(state.continuousSittingSeconds / 60),
    nextBreakKind,
    currentBreakDurationSec: resolveDurationSecForKind(nextBreakKind, settings),
    roundInCycle: state.roundInCycle,
    longBreakEveryRounds: Math.max(2, Math.round(settings.longBreakEveryRounds)),
    isAmberUrgent: state.snoozeCount >= 2,
    showHydration,
    hydrationMutedForBedtime,
    dndRemainingMinutes,
  };
}
