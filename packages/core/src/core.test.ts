import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  LocalQuestionBankProvider,
  adjustCoolingForTrackSwitch,
  cancelInterrogation,
  cancelScheduledSleep,
  completeInterrogationAnswers,
  computeCoolingProgress,
  computeLedgerStats,
  computeShutdownTimeOfDay,
  confirmSnooze,
  createDefaultQuestions,
  createFreshSession,
  enterSleepMonitoring,
  generateEmergencyCode,
  getNightKeyForTimestamp,
  getSnoozeTierPolicy,
  isScheduledSleepDue,
  markScheduledSleepTriggered,
  pickInterrogationQuestions,
  planAudioOnEnterCooling,
  planAudioOnSleepReady,
  planAudioOnWakeOrExit,
  resolveNightSchedule,
  scheduleDelayedSleep,
  settleNightSession,
  skipCoolingUnload,
  startInterrogation,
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
          totalPerfectNights: 0,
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
});
