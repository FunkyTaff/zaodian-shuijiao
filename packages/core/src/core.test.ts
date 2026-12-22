import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAYTIME_SETTINGS,
  DEFAULT_SETTINGS,
  LocalQuestionBankProvider,
  adjustCoolingForTrackSwitch,
  adjustSleepDayRecord,
  applyManualBackfillRecord,
  backfillMissedNights,
  cancelInterrogation,
  cancelScheduledSleep,
  completeInterrogationAnswers,
  computeCoolingProgress,
  computeDaytimeSummary,
  computeInitialCoolingTotalSec,
  computeLedgerStats,
  computeShutdownTimeOfDay,
  confirmSnooze,
  createDefaultQuestions,
  createFreshSession,
  createInitialDaytimeState,
  endDaytimeRest,
  enterSleepMonitoring,
  extractDaytimeRuntimeSnapshot,
  generateEmergencyCode,
  getNightKeyForTimestamp,
  getSnoozeTierPolicy,
  isScheduledSleepDue,
  markScheduledSleepTriggered,
  pickInterrogationQuestions,
  planAudioOnEnterCooling,
  planAudioOnSleepReady,
  planAudioOnWakeOrExit,
  recordWaterCup,
  resolveCoolingTrackDurationSec,
  resolveCoolingTrackFileName,
  resolveNightSchedule,
  scheduleDelayedSleep,
  setDaytimeDndUntil,
  settleNightSession,
  skipCoolingToReady,
  skipCoolingUnload,
  skipDaytimePrompt,
  snoozeDaytimePrompt,
  startDaytimeRest,
  startInterrogation,
  tickDaytimeBreak,
  tickNightSession,
  validateInterrogationAnswer,
  validateSnoozeCommitment,
} from './index.js';

describe('schedule', () => {
  it('reverses bedtime to shutdown time properly across midnight', () => {
    expect(computeShutdownTimeOfDay({ hour: 0, minute: 15 }, 45)).toEqual({
      hour: 23,
      minute: 30,
    });
    expect(computeShutdownTimeOfDay({ hour: 23, minute: 30 }, 45)).toEqual({
      hour: 22,
      minute: 45,
    });
  });

  it('assigns pre-6am timestamps to previous nightKey', () => {
    const late = new Date(2026, 11, 6, 2, 30, 0).getTime();
    expect(getNightKeyForTimestamp(late)).toBe('2026-12-05');

    const evening = new Date(2026, 11, 5, 22, 0, 0).getTime();
    expect(getNightKeyForTimestamp(evening)).toBe('2026-12-05');
  });

  it('resolves weekend vs weekday schedule and tonight override', () => {
    // 2026-12-05 is Saturday (weekend night)
    const satEvening = new Date(2026, 11, 5, 21, 0, 0).getTime();
    const sched = resolveNightSchedule(DEFAULT_SETTINGS, satEvening);
    expect(sched.isWeekend).toBe(true);
    expect(sched.nightKey).toBe('2026-12-05');
    // weekend bedtime 00:00 -> shutdown 23:00 (60 min reverse buffer)
    const shutdownDate = new Date(sched.shutdownAt);
    expect(shutdownDate.getHours()).toBe(23);
    expect(shutdownDate.getMinutes()).toBe(0);

    const overridden = resolveNightSchedule(
      {
        ...DEFAULT_SETTINGS,
        tonightOverride: {
          nightKey: '2026-12-05',
          bedtime: { hour: 22, minute: 30 },
        },
      },
      satEvening,
    );
    expect(overridden.isOverridden).toBe(true);
    expect(new Date(overridden.shutdownAt).getHours()).toBe(21);
    expect(new Date(overridden.shutdownAt).getMinutes()).toBe(30);
  });
});

describe('interrogation & snooze', () => {
  it('rejects short and gibberish answers while accepting real reflection', () => {
    expect(validateInterrogationAnswer('太短了', 20).valid).toBe(false);
    expect(validateInterrogationAnswer('aaaaaaaaaaaaaaaaaaaaaaaa', 20).valid).toBe(false);
    expect(validateInterrogationAnswer('123123123123123123123123', 20).valid).toBe(false);
    expect(
      validateInterrogationAnswer(
        '我现在只需要把刚才写完的状态机跑完测试并提交，之后立刻去睡觉绝不开新需求。',
        20,
      ).valid,
    ).toBe(true);
  });

  it('picks non-recent questions including high-impact ones', () => {
    const bank = createDefaultQuestions(1000);
    const picked = pickInterrogationQuestions(bank, 3, [bank[0].id, bank[1].id], () => 0.1);
    expect(picked).toHaveLength(3);
    expect(picked.some((q) => q.highImpact)).toBe(true);
    expect(picked.every((q) => q.id !== bank[0].id && q.id !== bank[1].id)).toBe(true);
  });

  it('escalates snooze tier policies', () => {
    const t1 = getSnoozeTierPolicy(0);
    const t2 = getSnoozeTierPolicy(1);
    const t3 = getSnoozeTierPolicy(2);

    expect(t1.allowedMinutes).toEqual([10, 15, 20]);
    expect(t1.forcedWaitSec).toBe(0);

    expect(t2.allowedMinutes).toEqual([10, 15]);
    expect(t2.forcedWaitSec).toBe(30);
    expect(t2.questionCount).toBe(3);

    expect(t3.allowedMinutes).toEqual([5, 10]);
    expect(t3.forcedWaitSec).toBe(60);
    expect(t3.questionCount).toBe(4);
  });

  it('validates snooze commitment and local gatekeeper provider', async () => {
    expect(validateSnoozeCommitment('改一下').valid).toBe(false);
    expect(validateSnoozeCommitment('把刚才的动画参数调好并保存').valid).toBe(true);

    const provider = new LocalQuestionBankProvider();
    const fail = await provider.evaluate(
      [{ questionId: 'q1', questionText: '?', answer: '随便写写' }],
      {
        snoozeCountTonight: 0,
        overdraftMinutesTonight: 0,
        minCharsPerAnswer: 20,
        stats: {
          currentEarlyStreak: 0,
          currentLateNightStreak: 1,
          weeklyOverdraftMinutes: 15,
          weeklySnoozeCount: 1,
          weeklyMissedNights: 0,
          totalPerfectNights: 0,
          totalMissedNights: 0,
          totalRecordedNights: 1,
        },
      },
    );
    expect(fail.approved).toBe(false);
  });
});

describe('night state machine & audio automation', () => {
  it('progresses through 30m -> 10m -> 5m -> cooling -> locked_ready', () => {
    // 2026-12-05 Saturday, bedtime 00:00 -> shutdown at 23:00 (60 min buffer)
    const tIdle = new Date(2026, 11, 5, 22, 0, 0).getTime();
    let sess = createFreshSession(DEFAULT_SETTINGS, tIdle);
    expect(sess.phase).toBe('IDLE');

    const t30 = new Date(2026, 11, 5, 22, 31, 0).getTime();
    sess = tickNightSession(sess, DEFAULT_SETTINGS, t30).session;
    expect(sess.phase).toBe('WARN_30M');

    const t10 = new Date(2026, 11, 5, 22, 51, 0).getTime();
    sess = tickNightSession(sess, DEFAULT_SETTINGS, t10).session;
    expect(sess.phase).toBe('WARN_10M');

    const t5 = new Date(2026, 11, 5, 22, 56, 0).getTime();
    sess = tickNightSession(sess, DEFAULT_SETTINGS, t5).session;
    expect(sess.phase).toBe('WARN_5M');

    const tLock = new Date(2026, 11, 5, 23, 0, 0).getTime();
    sess = tickNightSession(sess, DEFAULT_SETTINGS, tLock).session;
    expect(sess.phase).toBe('COOLING');

    const pUnload = computeCoolingProgress(sess, DEFAULT_SETTINGS, tLock + 15_000);
    expect(pUnload.subPhase).toBe('UNLOAD');

    const pBreathe = computeCoolingProgress(sess, DEFAULT_SETTINGS, tLock + 75_000);
    expect(pBreathe.subPhase).toBe('BREATHE');
    // Default track is mandarin_breathing (333s), so cooling extends to 60 + 336 = 396s and does NOT cut off at 300s!
    expect(pBreathe.extendedForAudio).toBe(true);
    expect(pBreathe.totalSec).toBe(396);

    const tAt5Min = tLock + 305_000;
    sess = tickNightSession(sess, DEFAULT_SETTINGS, tAt5Min).session;
    expect(sess.phase).toBe('COOLING');

    const tCoolingDone = tLock + 397_000;
    sess = tickNightSession(sess, DEFAULT_SETTINGS, tCoolingDone).session;
    expect(sess.phase).toBe('LOCKED_READY');
    expect(sess.coolingCompleted).toBe(true);

    // Skipping cooling directly to goodnight landing stays locked (LOCKED_READY) without unlocking
    const earlyCooling = createFreshSession(DEFAULT_SETTINGS, tLock, { initialPhase: 'COOLING' });
    const skipped = skipCoolingToReady(earlyCooling);
    expect(skipped.phase).toBe('LOCKED_READY');
    expect(skipped.coolingCompleted).toBe(true);

    // An undismissed MORNING_SETTLEMENT from a prior night MUST NOT block the next night's WARN_30M / COOLING!
    const staleMorning = {
      ...createFreshSession(
        DEFAULT_SETTINGS,
        new Date(2026, 11, 9, 22, 0, 0).getTime(),
        { initialPhase: 'MORNING_SETTLEMENT' },
      ),
      nightKey: '2026-12-09',
    };
    // Dec 10 evening 22:05 (weekday bedtime 23:30, buffer 60m -> shutdown 22:30, warn30m 22:00)
    const nextNightWarn = tickNightSession(
      staleMorning,
      DEFAULT_SETTINGS,
      new Date(2026, 11, 10, 22, 5, 0).getTime(),
    );
    expect(nextNightWarn.session.nightKey).toBe('2026-12-10');
    expect(nextNightWarn.session.phase).toBe('WARN_30M');
  });

  it('handles interrogation -> snooze -> snooze_warn -> snooze_locked -> sleep settlement', () => {
    const bank = createDefaultQuestions(1000);
    const t0 = new Date(2026, 11, 5, 23, 15, 0).getTime();
    let sess = createFreshSession(DEFAULT_SETTINGS, t0, { initialPhase: 'COOLING' });
    sess = skipCoolingUnload(sess, t0);
    expect(sess.unloadSkipped).toBe(true);

    const started = startInterrogation(sess, bank, []);
    sess = started.session;
    expect(sess.phase).toBe('INTERROGATING');
    expect(sess.activeInterrogation?.questions).toHaveLength(2);

    // Can cancel back to COOLING
    const cancelled = cancelInterrogation(sess);
    expect(cancelled.phase).toBe('COOLING');

    // Re-enter and submit valid answers
    sess = startInterrogation(cancelled, bank, []).session;
    sess = completeInterrogationAnswers(
      sess,
      sess.activeInterrogation!.questions.map((q) => ({
        questionId: q.id,
        questionText: q.text,
        answer: '我只差最后两分钟把当前测试跑通并保存提交，完成后立刻休眠绝不继续。',
      })),
      t0 + 10_000,
    );
    expect(sess.phase).toBe('SNOOZE_CONFIG');

    const snoozeRes = confirmSnooze(sess, 10, '只跑完当前测试并提交代码', t0 + 20_000);
    expect(snoozeRes.ok).toBe(true);
    if (!snoozeRes.ok) return;
    sess = snoozeRes.session;
    expect(sess.phase).toBe('SNOOZING');
    expect(sess.snoozeCount).toBe(1);
    expect(sess.overdraftMinutes).toBe(10);

    // 1.5 minutes before snooze ends -> SNOOZE_WARN
    const tWarn = t0 + 20_000 + 8.5 * 60_000;
    sess = tickNightSession(sess, DEFAULT_SETTINGS, tWarn).session;
    expect(sess.phase).toBe('SNOOZE_WARN');

    // Snooze expired -> SNOOZE_LOCKED
    const tExpired = t0 + 20_000 + 10.5 * 60_000;
    sess = tickNightSession(sess, DEFAULT_SETTINGS, tExpired).session;
    expect(sess.phase).toBe('SNOOZE_LOCKED');

    // Go to sleep
    sess = enterSleepMonitoring(sess, tExpired + 5000, true);
    expect(sess.phase).toBe('SLEEP_MONITORING');

    // Wake up 7 hours later
    const wakeAt = tExpired + 5000 + 7 * 3600_000;
    const record = settleNightSession(sess, wakeAt, DEFAULT_SETTINGS.minSleepHours);
    expect(record.settlementTier).toBe('recovered');
    expect(record.snoozeCount).toBe(1);

    const stats = computeLedgerStats({ [record.nightKey]: record }, bank, wakeAt);
    expect(stats.currentEarlyStreak).toBe(1);
    expect(stats.currentLateNightStreak).toBe(0);
    expect(stats.weeklyOverdraftMinutes).toBe(10);
  });

  it('plans system volume sync on cooling, mute on sleep, and restore on wake', () => {
    const enter = planAudioOnEnterCooling(DEFAULT_SETTINGS.audio, false);
    expect(enter).toEqual({
      type: 'SET_VOLUME_AND_UNMUTE',
      volumePercent: 35,
      captureSnapshot: true,
    });

    const sleep = planAudioOnSleepReady(DEFAULT_SETTINGS.audio);
    expect(sleep).toEqual({ type: 'MUTE_SYSTEM' });

    const wake = planAudioOnWakeOrExit(DEFAULT_SETTINGS.audio, {
      volumePercent: 72,
      muted: false,
      capturedAt: 1000,
    });
    expect(wake).toEqual({
      type: 'RESTORE_SNAPSHOT',
      snapshot: { volumePercent: 72, muted: false, capturedAt: 1000 },
    });
  });

  it('generates 8-char unambiguous emergency code', () => {
    const code = generateEmergencyCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('schedules, triggers once, and cancels delayed sleep safely', () => {
    const t0 = new Date(2026, 11, 5, 23, 25, 0).getTime();
    const sess = createFreshSession(DEFAULT_SETTINGS, t0, { initialPhase: 'LOCKED_READY' });

    expect(scheduleDelayedSleep(sess, 0, t0).ok).toBe(false);
    expect(scheduleDelayedSleep(sess, 600, t0).ok).toBe(false);

    const res = scheduleDelayedSleep(sess, 30, t0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.session.phase).toBe('SLEEP_MONITORING');
    expect(res.session.scheduledSleepAt).toBe(t0 + 30 * 60_000);
    expect(isScheduledSleepDue(res.session, t0 + 29 * 60_000)).toBe(false);
    expect(isScheduledSleepDue(res.session, t0 + 30 * 60_000)).toBe(true);

    const triggered = markScheduledSleepTriggered(res.session);
    expect(isScheduledSleepDue(triggered, t0 + 31 * 60_000)).toBe(false);

    const cancelled = cancelScheduledSleep(res.session);
    expect(cancelled.scheduledSleepAt).toBeUndefined();
    expect(isScheduledSleepDue(cancelled, t0 + 60 * 60_000)).toBe(false);
  });

  it('never prematurely ends cooling when rapidly switching audio tracks mid-cooling', () => {
    const t0 = new Date(2026, 11, 5, 23, 0, 0).getTime();
    let sess = createFreshSession(DEFAULT_SETTINGS, t0, { initialPhase: 'COOLING' });

    // 320 seconds elapsed (past base 300s, still inside 396s mandarin_breathing)
    const tSwitch = t0 + 320_000;
    const pianoSettings = {
      ...DEFAULT_SETTINGS,
      audio: { ...DEFAULT_SETTINGS.audio, coolingAudioTrack: 'piano_gymnopedie' as const },
    };

    // Switch to piano -> must NOT jump immediately to LOCKED_READY!
    sess = adjustCoolingForTrackSwitch(sess, pianoSettings, tSwitch);
    const afterPiano = tickNightSession(sess, pianoSettings, tSwitch + 1000).session;
    expect(afterPiano.phase).toBe('COOLING');
    const progPiano = computeCoolingProgress(afterPiano, pianoSettings, tSwitch + 1000);
    expect(progPiano.remainingTotalSec).toBeGreaterThanOrEqual(25);

    // Switch again to mandarin_bodyscan (249s) -> must guarantee full 249s + 3s from switch moment!
    const bodySettings = {
      ...DEFAULT_SETTINGS,
      audio: { ...DEFAULT_SETTINGS.audio, coolingAudioTrack: 'mandarin_bodyscan' as const },
    };
    sess = adjustCoolingForTrackSwitch(afterPiano, bodySettings, tSwitch + 2000);
    const progBody = computeCoolingProgress(sess, bodySettings, tSwitch + 2000);
    expect(progBody.remainingTotalSec).toBeGreaterThanOrEqual(250);
  });

  it('resolves language-specific UCLA guided meditation audio files and durations', () => {
    expect(resolveCoolingTrackFileName('mandarin_breathing', 'zh-CN')).toBe(
      'mandarin-breathing.mp3',
    );
    expect(resolveCoolingTrackFileName('mandarin_breathing', 'en-US')).toBe(
      'english-breathing.mp3',
    );
    expect(resolveCoolingTrackDurationSec('mandarin_breathing', 'en-US')).toBe(331);

    expect(resolveCoolingTrackFileName('mandarin_bodyscan', 'zh-CN')).toBe(
      'mandarin-bodyscan.mp3',
    );
    expect(resolveCoolingTrackFileName('mandarin_bodyscan', 'en-US')).toBe(
      'english-bodyscan.mp3',
    );
    expect(resolveCoolingTrackDurationSec('mandarin_bodyscan', 'en-US')).toBe(164);

    // English breathing (331s) extends cooling to 60 + 334 = 394s; English short body scan (164s) fits inside base 300s
    const enBreathingInit = computeInitialCoolingTotalSec(
      { ...DEFAULT_SETTINGS, language: 'en-US' },
      false,
      1,
    );
    expect(enBreathingInit.totalSec).toBe(394);
    expect(enBreathingInit.extendedForAudio).toBe(true);

    const enBodyScanInit = computeInitialCoolingTotalSec(
      {
        ...DEFAULT_SETTINGS,
        language: 'en-US',
        audio: { ...DEFAULT_SETTINGS.audio, coolingAudioTrack: 'mandarin_bodyscan' },
      },
      false,
      1,
    );
    expect(enBodyScanInit.totalSec).toBe(300);
    expect(enBodyScanInit.extendedForAudio).toBe(false);
  });
});

describe('daytime break rhythm (short eye/water + long stretch)', () => {
  it('cycles 2 short breaks then 1 long break, protects flow typing, and resets sitting on long break', () => {
    const settings = {
      ...DEFAULT_DAYTIME_SETTINGS,
      intervalMinutes: 1, // 60s for fast test
      breakDurationSec: 30,
      enableLongBreak: true,
      longBreakEveryRounds: 3,
      longBreakDurationSec: 300,
      flowDelaySec: 5,
    };

    const t0 = new Date(2026, 11, 5, 14, 0, 0).getTime();
    const bedtime = new Date(2026, 11, 5, 23, 30, 0).getTime();
    let st = createInitialDaytimeState(t0);

    // Tick 60 seconds while actively typing (idleSec = 0) -> triggers DUE_PROMPT as compact capsule first!
    for (let i = 1; i <= 60; i++) {
      st = tickDaytimeBreak(st, settings, {
        now: t0 + i * 1000,
        deltaSec: 1,
        idleSec: 0,
        nightPhase: 'IDLE',
        plannedBedtimeAt: bedtime,
      }).state;
    }
    expect(st.phase).toBe('DUE_PROMPT');
    expect(st.currentBreakKind).toBe('short');
    expect(st.promptExpanded).toBe(false);

    // User pauses typing for 5 seconds -> card expands smoothly
    st = tickDaytimeBreak(st, settings, {
      now: t0 + 65_000,
      deltaSec: 1,
      idleSec: 5,
      nightPhase: 'IDLE',
      plannedBedtimeAt: bedtime,
    }).state;
    expect(st.promptExpanded).toBe(true);

    // Complete Round 1 (short break) -> round advances to 2
    st = startDaytimeRest(st, settings, t0 + 66_000);
    expect(st.phase).toBe('RESTING');
    expect(st.currentBreakKind).toBe('short');
    const done1 = tickDaytimeBreak(st, settings, {
      now: t0 + 66_000 + 31_000,
      deltaSec: 1,
      idleSec: 20,
      nightPhase: 'IDLE',
      plannedBedtimeAt: bedtime,
    });
    expect(done1.restJustCompleted).toBe(true);
    st = done1.state;
    expect(st.roundInCycle).toBe(2);
    expect(st.currentBreakKind).toBe('short');
    expect(st.today.completedShortBreaks).toBe(1);
    expect(st.today.completedLongBreaks).toBe(0);

    // Complete Round 2 (short break) -> round advances to 3 (long break next!)
    st = startDaytimeRest(st, settings, t0 + 120_000);
    st = endDaytimeRest(st, settings, t0 + 140_000, true).state;
    expect(st.roundInCycle).toBe(3);
    expect(st.currentBreakKind).toBe('long');
    expect(st.today.completedShortBreaks).toBe(2);

    // Manually choosing a SHORT break while Round 3 (long break) is due MUST NOT skip the owed long break!
    st = startDaytimeRest(st, settings, t0 + 150_000, { kind: 'short' });
    st = endDaytimeRest(st, settings, t0 + 185_000, true).state;
    expect(st.roundInCycle).toBe(3);
    expect(st.currentBreakKind).toBe('long');
    expect(st.today.completedShortBreaks).toBe(3);
    expect(st.today.completedLongBreaks).toBe(0);

    // Dismissing/skipping the break prompt MUST keep the current round (NOT mark as rested) and record skippedBreaks!
    const sittingBeforeSkip = st.continuousSittingSeconds;
    st = { ...st, phase: 'DUE_PROMPT', currentBreakKind: 'long' };
    st = skipDaytimePrompt(st, settings);
    expect(st.phase).toBe('WORKING');
    expect(st.roundInCycle).toBe(3);
    expect(st.currentBreakKind).toBe('long');
    expect(st.continuousSittingSeconds).toBe(sittingBeforeSkip);
    expect(st.today.skippedBreaks).toBe(1);
    expect(st.today.completedLongBreaks).toBe(0);

    // Complete Round 3 (long break) -> resets cycle back to 1 and resets continuous sitting!
    st = startDaytimeRest(st, settings, t0 + 200_000);
    expect(st.currentBreakKind).toBe('long');
    st = endDaytimeRest(st, settings, t0 + 500_000, true).state;
    expect(st.roundInCycle).toBe(1);
    expect(st.currentBreakKind).toBe('short');
    expect(st.continuousSittingSeconds).toBe(0);
    expect(st.today.completedLongBreaks).toBe(1);
    expect(st.today.completedBreaks).toBe(4);
  });

  it('auto-resets on natural idle, escalates snooze tone, mutes hydration before bedtime, and yields to night flow', () => {
    const t0 = new Date(2026, 11, 5, 22, 15, 0).getTime();
    const bedtime = new Date(2026, 11, 5, 23, 30, 0).getTime(); // 75m until bedtime (< 90m cutoff)
    let st = createInitialDaytimeState(t0);
    st = { ...st, continuousSittingSeconds: 1800, activeSeconds: 1800, roundInCycle: 2 };

    // Hydration auto-muted within 90m before bedtime to prevent waking up at night
    const summaryNearBed = computeDaytimeSummary(st, DEFAULT_DAYTIME_SETTINGS, t0, bedtime);
    expect(summaryNearBed.hydrationMutedForBedtime).toBe(true);
    expect(summaryNearBed.showHydration).toBe(false);

    // Snoozing twice switches prompt visual tone to amber
    st = snoozeDaytimePrompt(st, DEFAULT_DAYTIME_SETTINGS, t0);
    st = snoozeDaytimePrompt(st, DEFAULT_DAYTIME_SETTINGS, t0 + 1000);
    expect(computeDaytimeSummary(st, DEFAULT_DAYTIME_SETTINGS, t0 + 2000, bedtime).isAmberUrgent).toBe(true);

    // Reading/waiting for AI for 2 minutes (idleSec = 120 < 300s) MUST keep counting sitting time!
    const readingRes = tickDaytimeBreak(st, DEFAULT_DAYTIME_SETTINGS, {
      now: t0 + 5_000,
      deltaSec: 1,
      idleSec: 120,
      nightPhase: 'IDLE',
      plannedBedtimeAt: bedtime,
    });
    expect(readingRes.naturalResetTriggered).toBe(false);
    expect(readingRes.state.continuousSittingSeconds).toBe(st.continuousSittingSeconds + 1);

    // Natural idle >= 5 minutes (300s default) resets sitting timer & cycle round cleanly
    const idleRes = tickDaytimeBreak(readingRes.state, DEFAULT_DAYTIME_SETTINGS, {
      now: t0 + 10_000,
      deltaSec: 1,
      idleSec: 305,
      nightPhase: 'IDLE',
      plannedBedtimeAt: bedtime,
    });
    expect(idleRes.naturalResetTriggered).toBe(true);
    expect(idleRes.state.continuousSittingSeconds).toBe(0);
    expect(idleRes.state.roundInCycle).toBe(1);
    expect(idleRes.state.today.naturalIdleResets).toBe(1);

    // Runtime snapshot restores sitting timer on quick restart, but starts fresh after long absence
    const snap = extractDaytimeRuntimeSnapshot(
      { ...readingRes.state, continuousSittingSeconds: 2400, activeSeconds: 1200, roundInCycle: 2 },
      t0 + 10_000,
    );
    const restoredQuick = createInitialDaytimeState(
      t0 + 60_000, // 50s later (< 5m)
      readingRes.state.today,
      snap,
      DEFAULT_DAYTIME_SETTINGS,
    );
    expect(restoredQuick.continuousSittingSeconds).toBe(2400);
    expect(restoredQuick.roundInCycle).toBe(2);

    const restoredAfterAway = createInitialDaytimeState(
      t0 + 10 * 60_000, // 10m later (>= 5m)
      readingRes.state.today,
      snap,
      DEFAULT_DAYTIME_SETTINGS,
    );
    expect(restoredAfterAway.continuousSittingSeconds).toBe(0);
    expect(restoredAfterAway.roundInCycle).toBe(1);

    // Water tracking and DND
    st = recordWaterCup(idleRes.state, 1);
    expect(st.today.waterCups).toBe(1);
    st = setDaytimeDndUntil(st, t0 + 30 * 60_000);
    expect(st.phase).toBe('PAUSED_DND');

    // MORNING_SETTLEMENT banner belongs to daytime and MUST NOT pause daytime break counting
    const morningTick = tickDaytimeBreak(idleRes.state, DEFAULT_DAYTIME_SETTINGS, {
      now: t0 + 15_000,
      deltaSec: 1,
      idleSec: 0,
      nightPhase: 'MORNING_SETTLEMENT',
      plannedBedtimeAt: bedtime,
    });
    expect(morningTick.state.phase).toBe('WORKING');
    expect(morningTick.state.continuousSittingSeconds).toBe(1);

    // Entering night WARN_30M forces daytime to yield
    const nightTick = tickDaytimeBreak(st, DEFAULT_DAYTIME_SETTINGS, {
      now: t0 + 20_000,
      deltaSec: 1,
      idleSec: 0,
      nightPhase: 'WARN_30M',
      plannedBedtimeAt: bedtime,
    });
    expect(nightTick.state.phase).toBe('PAUSED_NIGHT');
  });
});

describe('missed nights backfill & honest ledger streaks', () => {
  it('auto-backfills skipped nights as missed, breaks early streak, and supports manual self-report', () => {
    const bank = createDefaultQuestions(1000);
    const dec6Record = settleNightSession(
      {
        ...createFreshSession(
          DEFAULT_SETTINGS,
          new Date(2026, 11, 6, 22, 30, 0).getTime(),
          { initialPhase: 'LOCKED_READY' },
        ),
        sleepStartedAt: new Date(2026, 11, 6, 22, 35, 0).getTime(),
      },
      new Date(2026, 11, 7, 6, 30, 0).getTime(),
      DEFAULT_SETTINGS.minSleepHours,
    );
    expect(dec6Record.settlementTier).toBe('perfect');

    // User opens app on Dec 9 morning having never opened it on Dec 7 or Dec 8
    const dec9Morning = new Date(2026, 11, 9, 9, 50, 0).getTime();
    const backfilled = backfillMissedNights(
      { '2026-12-06': dec6Record },
      DEFAULT_SETTINGS,
      dec9Morning,
      { firstUsedNightKey: '2026-12-06' },
    );

    expect(backfilled.addedKeys).toEqual(['2026-12-07', '2026-12-08']);
    expect(backfilled.records['2026-12-07'].settlementTier).toBe('missed');
    expect(backfilled.records['2026-12-08'].settlementTier).toBe('missed');
    expect(backfilled.records['2026-12-09']).toBeUndefined();

    // Missed nights MUST break currentEarlyStreak and show up in stats!
    const stats = computeLedgerStats(backfilled.records, bank, dec9Morning);
    expect(stats.currentEarlyStreak).toBe(0);
    expect(stats.currentLateNightStreak).toBe(0);
    expect(stats.weeklyMissedNights).toBe(2);
    expect(stats.totalMissedNights).toBe(2);
    expect(stats.totalPerfectNights).toBe(1);

    // Cannot overwrite a real machine-settled night, only missed/manual nights
    const blocked = applyManualBackfillRecord(
      backfilled.records,
      '2026-12-06',
      'overdraft',
      DEFAULT_SETTINGS,
    );
    expect(blocked.ok).toBe(false);

    // User honestly self-reports Dec 7 & Dec 8 as early sleep -> streak restores cleanly
    const r7 = applyManualBackfillRecord(
      backfilled.records,
      '2026-12-07',
      'perfect',
      DEFAULT_SETTINGS,
    );
    expect(r7.ok).toBe(true);
    if (!r7.ok) return;
    const r8 = applyManualBackfillRecord(
      r7.records,
      '2026-12-08',
      'perfect',
      DEFAULT_SETTINGS,
    );
    expect(r8.ok).toBe(true);
    if (!r8.ok) return;

    const statsAfter = computeLedgerStats(r8.records, bank, dec9Morning);
    expect(statsAfter.currentEarlyStreak).toBe(3);
    expect(statsAfter.weeklyMissedNights).toBe(0);
    expect(r8.records['2026-12-08'].manualBackfill).toBe(true);
  });

  it('supports one-way honest downgrade of early sleep with safe undo, while blocking cheating on real overdraft', () => {
    const bank = createDefaultQuestions(1000);
    const dec6Perfect = settleNightSession(
      {
        ...createFreshSession(
          DEFAULT_SETTINGS,
          new Date(2026, 11, 6, 22, 30, 0).getTime(),
          { initialPhase: 'LOCKED_READY' },
        ),
        sleepStartedAt: new Date(2026, 11, 6, 22, 35, 0).getTime(),
      },
      new Date(2026, 11, 7, 6, 30, 0).getTime(),
      DEFAULT_SETTINGS.minSleepHours,
    );
    const dec7Overdraft = settleNightSession(
      {
        ...createFreshSession(
          DEFAULT_SETTINGS,
          new Date(2026, 11, 7, 22, 30, 0).getTime(),
          { initialPhase: 'LOCKED_READY' },
        ),
        snoozeCount: 3,
        overdraftMinutes: 45,
        sleepStartedAt: new Date(2026, 11, 7, 23, 20, 0).getTime(),
      },
      new Date(2026, 11, 8, 7, 0, 0).getTime(),
      DEFAULT_SETTINGS.minSleepHours,
    );
    expect(dec6Perfect.settlementTier).toBe('perfect');
    expect(dec7Overdraft.settlementTier).toBe('overdraft');

    const baseRecords = {
      '2026-12-06': dec6Perfect,
      '2026-12-07': dec7Overdraft,
    };

    // 1. Honest downgrade of Dec 6 (turned off PC on time, but scrolled phone in bed)
    const down = adjustSleepDayRecord(
      baseRecords,
      '2026-12-06',
      { tier: 'overdraft', note: '睡前刷手机到两点' },
      DEFAULT_SETTINGS,
    );
    expect(down.ok).toBe(true);
    if (!down.ok) return;
    expect(down.record.settlementTier).toBe('overdraft');
    expect(down.record.systemOriginalTier).toBe('perfect');
    expect(down.record.manualAdjusted).toBe(true);
    expect(down.record.manualNote).toBe('睡前刷手机到两点');

    const statsDowngraded = computeLedgerStats(
      down.records,
      bank,
      new Date(2026, 11, 8, 9, 0, 0).getTime(),
    );
    expect(statsDowngraded.totalPerfectNights).toBe(0);
    expect(statsDowngraded.currentEarlyStreak).toBe(0);
    expect(statsDowngraded.currentLateNightStreak).toBe(2);

    // 2. Undo downgrade restores strictly to systemOriginalTier ('perfect')
    const restored = adjustSleepDayRecord(
      down.records,
      '2026-12-06',
      { tier: 'restore_original' },
      DEFAULT_SETTINGS,
    );
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.record.settlementTier).toBe('perfect');
    expect(restored.record.manualAdjusted).toBe(false);
    expect(restored.record.systemOriginalTier).toBeUndefined();
    expect(restored.record.manualNote).toBeUndefined();

    // 3. Anti-cheating: CANNOT upgrade machine-settled Dec 7 overdraft to perfect or erase to missed
    const cheatPerfect = adjustSleepDayRecord(
      restored.records,
      '2026-12-07',
      { tier: 'perfect' },
      DEFAULT_SETTINGS,
    );
    expect(cheatPerfect.ok).toBe(false);

    const cheatMissed = adjustSleepDayRecord(
      restored.records,
      '2026-12-07',
      { tier: 'missed' },
      DEFAULT_SETTINGS,
    );
    expect(cheatMissed.ok).toBe(false);

    // 4. CAN still attach an honest note to machine-settled overdraft
    const noteOnly = adjustSleepDayRecord(
      restored.records,
      '2026-12-07',
      { note: '临时处理线上紧急问题' },
      DEFAULT_SETTINGS,
    );
    expect(noteOnly.ok).toBe(true);
    if (!noteOnly.ok) return;
    expect(noteOnly.record.settlementTier).toBe('overdraft');
    expect(noteOnly.record.manualNote).toBe('临时处理线上紧急问题');
  });
});
