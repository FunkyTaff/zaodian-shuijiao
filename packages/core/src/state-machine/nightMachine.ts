import type {
  AppSettings,
  CoolingSubPhase,
  InterrogationAnswer,
  NightPhase,
  NightSession,
  PowerActionType,
  QuestionItem,
  VolumeSnapshot,
} from '../types.js';
import {
  COOLING_AUDIO_TRACKS,
  resolveCoolingTrackDurationSec,
} from '../defaults.js';
import { resolveNightSchedule } from '../schedule/schedule.js';
import { shiftDateKey } from '../ledger/ledger.js';
import { pickInterrogationQuestions } from '../interrogation/interrogation.js';
import { getSnoozeTierPolicy, validateSnoozeCommitment } from '../snooze/snooze.js';

export interface CoolingProgress {
  subPhase: CoolingSubPhase;
  elapsedSec: number;
  remainingTotalSec: number;
  remainingSubPhaseSec: number;
  totalSec: number;
  unloadSec: number;
  /** 是否因非循环语音引导时长较长而自动延长了呼吸阶段，确保整段语音完整播完 */
  extendedForAudio: boolean;
}

export function computeInitialCoolingTotalSec(
  settings: AppSettings,
  unloadSkipped: boolean,
  timeScale = 1,
): { totalSec: number; unloadSec: number; baseTotalSec: number; extendedForAudio: boolean } {
  const scale = timeScale > 0 ? timeScale : 1;
  const baseTotalSec = Math.max(10, Math.round(settings.coolingTotalSec / scale));
  const unloadSec = unloadSkipped
    ? 0
    : Math.min(baseTotalSec, Math.max(0, Math.round(settings.coolingUnloadSec / scale)));

  const baseBreatheSec = Math.max(0, baseTotalSec - unloadSec);
  const trackMeta = settings.audio.enableBreathingAudio
    ? COOLING_AUDIO_TRACKS[settings.audio.coolingAudioTrack]
    : undefined;
  const trackDurationSec = settings.audio.enableBreathingAudio
    ? resolveCoolingTrackDurationSec(settings.audio.coolingAudioTrack, settings.language)
    : undefined;

  const requiredAudioSec =
    trackMeta && !trackMeta.loop && trackDurationSec
      ? Math.round((trackDurationSec + 3) / scale)
      : 0;
  const breatheSec = Math.max(baseBreatheSec, requiredAudioSec);
  return {
    totalSec: unloadSec + breatheSec,
    unloadSec,
    baseTotalSec,
    extendedForAudio: breatheSec > baseBreatheSec,
  };
}

/**
 * 冷静期中切换引导音频时调用：
 * - 切到非循环语音（如中文呼吸引导 / 中文身体扫描）：从此刻起预留完整语音时长 + 3s 余韵，确保能从头完整播完
 * - 切到循环轻音乐 / 节拍提示音：绝不把结束时间缩到当前时间之前导致瞬间跳过冷静期（至少保留原本剩余时长或 30s 缓冲）
 */
export function adjustCoolingForTrackSwitch(
  session: NightSession,
  settings: AppSettings,
  now: number,
): NightSession {
  if (session.phase !== 'COOLING') return session;
  const startedAt = session.coolingStartedAt ?? now;
  const scale = session.timeScale > 0 ? session.timeScale : 1;
  const { totalSec, unloadSec, baseTotalSec } = computeInitialCoolingTotalSec(
    settings,
    session.unloadSkipped,
    scale,
  );

  const trackMeta = settings.audio.enableBreathingAudio
    ? COOLING_AUDIO_TRACKS[settings.audio.coolingAudioTrack]
    : undefined;
  const trackDurationSec = settings.audio.enableBreathingAudio
    ? resolveCoolingTrackDurationSec(settings.audio.coolingAudioTrack, settings.language)
    : undefined;

  const elapsedSec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const inBreathe = elapsedSec >= unloadSec;

  let nextEndsAt: number;
  if (trackMeta && !trackMeta.loop && trackDurationSec) {
    // 非循环语音会从头播放：若已在呼吸阶段，则从此刻算完整播完；若仍在卸载阶段，则从卸载结束算完整播完
    const audioFullMs = Math.round((trackDurationSec + 3) / scale) * 1000;
    const anchorStart = inBreathe ? now : startedAt + unloadSec * 1000;
    nextEndsAt = Math.max(startedAt + baseTotalSec * 1000, anchorStart + audioFullMs);
  } else {
    // 循环轻音乐/节拍提示音：维持至少基础冷静期结束时间，且绝不因切音轨瞬间结束（至少留 30 秒）
    const baseEndsAt = startedAt + baseTotalSec * 1000;
    const prevEndsAt = session.coolingEndsAt ?? startedAt + totalSec * 1000;
    const minSafeEndsAt = now + Math.round(30 / scale) * 1000;
    nextEndsAt = Math.max(baseEndsAt, Math.min(prevEndsAt, Math.max(baseEndsAt, minSafeEndsAt)));
  }

  return {
    ...session,
    coolingEndsAt: nextEndsAt,
  };
}

export function computeCoolingProgress(
  session: NightSession,
  settings: AppSettings,
  now: number,
): CoolingProgress {
  const scale = session.timeScale > 0 ? session.timeScale : 1;
  const { totalSec: computedTotalSec, unloadSec, extendedForAudio } =
    computeInitialCoolingTotalSec(settings, session.unloadSkipped, scale);

  const startedAt = session.coolingStartedAt ?? now;
  const endsAt = session.coolingEndsAt ?? startedAt + computedTotalSec * 1000;
  const totalSec = Math.max(unloadSec, Math.round((endsAt - startedAt) / 1000));

  const elapsedSec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const remainingTotalSec = Math.max(0, Math.ceil((endsAt - now) / 1000));

  if (elapsedSec < unloadSec) {
    return {
      subPhase: 'UNLOAD',
      elapsedSec,
      remainingTotalSec,
      remainingSubPhaseSec: unloadSec - elapsedSec,
      totalSec,
      unloadSec,
      extendedForAudio,
    };
  }

  return {
    subPhase: 'BREATHE',
    elapsedSec,
    remainingTotalSec,
    remainingSubPhaseSec: remainingTotalSec,
    totalSec,
    unloadSec,
    extendedForAudio,
  };
}

export function isLockscreenPhase(phase: NightPhase): boolean {
  return (
    phase === 'COOLING' ||
    phase === 'LOCKED_READY' ||
    phase === 'INTERROGATING' ||
    phase === 'SNOOZE_CONFIG' ||
    phase === 'SNOOZE_LOCKED' ||
    phase === 'SLEEP_MONITORING'
  );
}

export function createFreshSession(
  settings: AppSettings,
  now: number,
  options?: { isSimulation?: boolean; timeScale?: number; initialPhase?: NightPhase },
): NightSession {
  const sched = resolveNightSchedule(settings, now);
  const phase = options?.initialPhase ?? 'IDLE';
  const timeScale = options?.timeScale ?? 1;
  const initialCooling = computeInitialCoolingTotalSec(settings, false, timeScale);
  return {
    id: `sess-${sched.nightKey}-${now}`,
    nightKey: sched.nightKey,
    phase,
    plannedBedtimeAt: sched.bedtimeAt,
    plannedShutdownAt: sched.shutdownAt,
    coolingStartedAt: phase === 'COOLING' ? now : undefined,
    coolingEndsAt:
      phase === 'COOLING' ? now + initialCooling.totalSec * 1000 : undefined,
    coolingCompleted: phase === 'LOCKED_READY',
    unloadSkipped: false,
    snoozeCount: 0,
    overdraftMinutes: 0,
    snoozes: [],
    interrogations: [],
    emergencyEscaped: false,
    abnormallyInterrupted: false,
    isSimulation: options?.isSimulation ?? false,
    timeScale,
  };
}

export interface TickResult {
  session: NightSession;
  previousPhase: NightPhase;
  phaseChanged: boolean;
}

/**
 * 状态机定时推进（每秒调用一次），纯函数无副作用
 */
export function tickNightSession(
  session: NightSession,
  settings: AppSettings,
  now: number,
): TickResult {
  const previousPhase = session.phase;
  let next: NightSession = session;

  // 若上一晚停留在 MORNING_SETTLEMENT 未点“收入账本”：
  // 1) 一旦进入新夜晚的睡前 30m 预警窗口，或已跨过超过 1 天，必须自动切换为今日新会话，绝不阻塞今晚早睡门禁
  if (!session.isSimulation && session.phase === 'MORNING_SETTLEMENT') {
    const sched = resolveNightSchedule(settings, now);
    const nextDayAfterSettled = shiftDateKey(session.nightKey, 1);
    if (
      sched.nightKey !== session.nightKey &&
      (now >= sched.warn30mAt || sched.nightKey > nextDayAfterSettled)
    ) {
      next = createFreshSession(settings, now);
    }
  }

  // 若在 IDLE / WARN 阶段且不是演练模式，实时与当前设置同步计划时间
  if (
    !next.isSimulation &&
    (next.phase === 'IDLE' ||
      next.phase === 'WARN_30M' ||
      next.phase === 'WARN_10M' ||
      next.phase === 'WARN_5M')
  ) {
    const sched = resolveNightSchedule(settings, now);
    if (sched.nightKey !== next.nightKey) {
      next = createFreshSession(settings, now);
    } else if (next.phase === 'IDLE') {
      next = {
        ...next,
        plannedBedtimeAt: sched.bedtimeAt,
        plannedShutdownAt: sched.shutdownAt,
      };
    }
  }

  const msUntilShutdown = next.plannedShutdownAt - now;

  switch (next.phase) {
    case 'IDLE':
    case 'WARN_30M':
    case 'WARN_10M':
    case 'WARN_5M': {
      if (msUntilShutdown <= 0) {
        const init = computeInitialCoolingTotalSec(settings, false, next.timeScale);
        next = {
          ...next,
          phase: 'COOLING',
          coolingStartedAt: now,
          coolingEndsAt: now + init.totalSec * 1000,
        };
      } else if (msUntilShutdown <= 5 * 60_000 && settings.enableWarnings.warn5m) {
        next = { ...next, phase: 'WARN_5M' };
      } else if (msUntilShutdown <= 10 * 60_000 && settings.enableWarnings.warn10m) {
        next = { ...next, phase: 'WARN_10M' };
      } else if (msUntilShutdown <= 30 * 60_000 && settings.enableWarnings.warn30m) {
        next = { ...next, phase: 'WARN_30M' };
      } else if (!next.isSimulation) {
        next = { ...next, phase: 'IDLE' };
      }
      break;
    }

    case 'COOLING': {
      const progress = computeCoolingProgress(next, settings, now);
      if (progress.remainingTotalSec <= 0) {
        next = {
          ...next,
          phase: 'LOCKED_READY',
          coolingCompleted: true,
        };
      }
      break;
    }

    case 'INTERROGATING': {
      const active = next.activeInterrogation;
      if (active?.waitEndsAt != null && now >= active.waitEndsAt) {
        next = {
          ...next,
          phase: 'SNOOZE_CONFIG',
          activeInterrogation: undefined,
        };
      }
      break;
    }

    case 'SNOOZING':
    case 'SNOOZE_WARN': {
      const currentSnooze = next.snoozes[next.snoozes.length - 1];
      if (!currentSnooze) {
        next = { ...next, phase: 'SNOOZE_LOCKED' };
      } else {
        const remainingMs = currentSnooze.endsAt - now;
        const warnThresholdMs = 2 * 60_000;
        if (remainingMs <= 0) {
          next = { ...next, phase: 'SNOOZE_LOCKED' };
        } else if (remainingMs <= warnThresholdMs) {
          next = { ...next, phase: 'SNOOZE_WARN' };
        }
      }
      break;
    }

    default:
      break;
  }

  return {
    session: next,
    previousPhase,
    phaseChanged: next.phase !== previousPhase,
  };
}

export function skipCoolingUnload(
  session: NightSession,
  now: number,
  settings?: AppSettings,
): NightSession {
  if (session.phase !== 'COOLING') return session;
  const coolingEndsAt = settings
    ? now + computeInitialCoolingTotalSec(settings, true, session.timeScale).totalSec * 1000
    : undefined;
  return {
    ...session,
    unloadSkipped: true,
    coolingStartedAt: now,
    coolingEndsAt,
  };
}

/**
 * 已经很困时跳过剩余冷静期引导，直接进入晚安着陆态（LOCKED_READY）以执行睡眠/休眠/关机；
 * 依然处于锁屏态，不可绕过清醒拷问直接回到桌面。
 */
export function skipCoolingToReady(session: NightSession): NightSession {
  if (session.phase !== 'COOLING') return session;
  return {
    ...session,
    phase: 'LOCKED_READY',
    coolingCompleted: true,
  };
}

export function startInterrogation(
  session: NightSession,
  questionBank: QuestionItem[],
  recentlyUsedIds: string[],
  rng: () => number = Math.random,
): { session: NightSession; pickedIds: string[] } {
  if (
    session.phase !== 'COOLING' &&
    session.phase !== 'LOCKED_READY' &&
    session.phase !== 'SNOOZE_LOCKED' &&
    session.phase !== 'SLEEP_MONITORING'
  ) {
    return { session, pickedIds: [] };
  }

  const tier = getSnoozeTierPolicy(session.snoozeCount);
  const questions = pickInterrogationQuestions(
    questionBank,
    tier.questionCount,
    recentlyUsedIds,
    rng,
  );
  const scale = session.timeScale > 0 ? session.timeScale : 1;
  const forcedWaitSec =
    scale > 1 ? Math.min(tier.forcedWaitSec, 5) : tier.forcedWaitSec;

  return {
    pickedIds: questions.map((q) => q.id),
    session: {
      ...session,
      phase: 'INTERROGATING',
      scheduledSleepAt: undefined,
      scheduledSleepTriggered: false,
      activeInterrogation: {
        returnPhase: session.phase,
        questions,
        minCharsPerAnswer:
          scale > 1 ? Math.min(tier.minCharsPerAnswer, 6) : tier.minCharsPerAnswer,
        forcedWaitSec,
      },
    },
  };
}

export function cancelInterrogation(session: NightSession): NightSession {
  if (session.phase !== 'INTERROGATING' || !session.activeInterrogation) {
    return session;
  }
  return {
    ...session,
    phase: session.activeInterrogation.returnPhase,
    activeInterrogation: undefined,
  };
}

export function completeInterrogationAnswers(
  session: NightSession,
  answers: InterrogationAnswer[],
  now: number,
): NightSession {
  if (session.phase !== 'INTERROGATING' || !session.activeInterrogation) {
    return session;
  }

  const active = session.activeInterrogation;
  const record = {
    id: `int-${now}`,
    timestamp: now,
    snoozeIndex: session.snoozeCount + 1,
    answers,
    passed: true,
    forcedWaitSec: active.forcedWaitSec,
  };

  const updatedInterrogations = [...session.interrogations, record];

  if (active.forcedWaitSec > 0) {
    return {
      ...session,
      interrogations: updatedInterrogations,
      activeInterrogation: {
        ...active,
        submittedAnswers: answers,
        waitEndsAt: now + active.forcedWaitSec * 1000,
      },
    };
  }

  return {
    ...session,
    phase: 'SNOOZE_CONFIG',
    interrogations: updatedInterrogations,
    activeInterrogation: undefined,
  };
}

export function confirmSnooze(
  session: NightSession,
  durationMinutes: number,
  commitment: string,
  now: number,
): { ok: true; session: NightSession } | { ok: false; reason: string } {
  if (session.phase !== 'SNOOZE_CONFIG') {
    return { ok: false, reason: '当前不在贪睡配置状态' };
  }

  const tier = getSnoozeTierPolicy(session.snoozeCount);
  if (!tier.allowedMinutes.includes(durationMinutes)) {
    return { ok: false, reason: '所选延时档位不在当前允许范围内' };
  }

  const check = validateSnoozeCommitment(commitment);
  if (!check.valid) {
    return { ok: false, reason: check.reason ?? '请填写有效的收尾承诺' };
  }

  const scale = session.timeScale > 0 ? session.timeScale : 1;
  const durationMs =
    scale > 1
      ? Math.max(15_000, Math.round((durationMinutes * 60_000) / scale))
      : durationMinutes * 60_000;

  const entry = {
    index: session.snoozeCount + 1,
    startedAt: now,
    durationMinutes,
    endsAt: now + durationMs,
    commitment: commitment.trim(),
  };

  return {
    ok: true,
    session: {
      ...session,
      phase: 'SNOOZING',
      snoozeCount: session.snoozeCount + 1,
      overdraftMinutes: session.overdraftMinutes + durationMinutes,
      snoozes: [...session.snoozes, entry],
    },
  };
}

export function enterSleepMonitoring(
  session: NightSession,
  now: number,
  markLastCommitmentDone?: boolean,
): NightSession {
  const snoozes = [...session.snoozes];
  if (markLastCommitmentDone != null && snoozes.length > 0) {
    const last = snoozes[snoozes.length - 1];
    snoozes[snoozes.length - 1] = { ...last, completed: markLastCommitmentDone };
  }

  return {
    ...session,
    phase: 'SLEEP_MONITORING',
    sleepStartedAt: session.sleepStartedAt ?? now,
    snoozes,
  };
}

export function scheduleDelayedSleep(
  session: NightSession,
  delayMinutes: number,
  now: number,
  markLastCommitmentDone?: boolean,
  powerAction: PowerActionType = 'sleep',
): { ok: true; session: NightSession } | { ok: false; reason: string } {
  if (!Number.isFinite(delayMinutes) || delayMinutes < 1 || delayMinutes > 480) {
    return { ok: false, reason: '定时时长需在 1 至 480 分钟（8 小时）之间' };
  }
  const monitoring = enterSleepMonitoring(session, now, markLastCommitmentDone);
  const roundedMin = Math.round(delayMinutes);
  const scale = session.timeScale > 0 ? session.timeScale : 1;
  const delayMs =
    scale > 1
      ? Math.max(10_000, Math.round((roundedMin * 60_000) / scale))
      : roundedMin * 60_000;

  return {
    ok: true,
    session: {
      ...monitoring,
      scheduledSleepAt: now + delayMs,
      scheduledPowerAction: powerAction,
      scheduledSleepTriggered: false,
    },
  };
}

export function cancelScheduledSleep(session: NightSession): NightSession {
  return {
    ...session,
    scheduledSleepAt: undefined,
    scheduledPowerAction: undefined,
    scheduledSleepTriggered: false,
  };
}

export function isScheduledSleepDue(session: NightSession, now: number): boolean {
  return (
    session.phase === 'SLEEP_MONITORING' &&
    session.scheduledSleepAt != null &&
    !session.scheduledSleepTriggered &&
    now >= session.scheduledSleepAt
  );
}

export function markScheduledSleepTriggered(session: NightSession): NightSession {
  return {
    ...session,
    scheduledSleepTriggered: true,
  };
}

export function triggerEmergencyEscape(session: NightSession, now: number): NightSession {
  return {
    ...session,
    phase: 'IDLE',
    emergencyEscaped: true,
    wokeAt: now,
    scheduledSleepAt: undefined,
    scheduledSleepTriggered: false,
    activeInterrogation: undefined,
  };
}

export function attachVolumeSnapshot(
  session: NightSession,
  snapshot: VolumeSnapshot,
): NightSession {
  if (session.volumeSnapshot) return session;
  return {
    ...session,
    volumeSnapshot: snapshot,
  };
}
