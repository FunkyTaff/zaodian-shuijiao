import type {
  LedgerStats,
  NightSession,
  QuestionItem,
  SettlementTier,
  SleepDayRecord,
} from '../types.js';
import { formatDateKey } from '../schedule/schedule.js';

/**
 * 根据当晚会话与静置时长生成次日结算记录
 */
export function settleNightSession(
  session: NightSession,
  wokeAt: number,
  minSleepHours: number,
): SleepDayRecord {
  const sleepStart = session.sleepStartedAt ?? session.coolingStartedAt ?? session.plannedShutdownAt;
  const idleDurationMinutes = Math.max(0, Math.round((wokeAt - sleepStart) / 60_000));
  const metIdleRequirement = idleDurationMinutes >= minSleepHours * 60;

  let settlementTier: SettlementTier;
  if (session.abnormallyInterrupted || session.emergencyEscaped) {
    settlementTier = 'interrupted';
  } else if (session.snoozeCount === 0 && session.coolingCompleted && metIdleRequirement) {
    settlementTier = 'perfect';
  } else if (session.snoozeCount <= 1 && metIdleRequirement && session.overdraftMinutes <= 25) {
    settlementTier = 'recovered';
  } else {
    settlementTier = 'overdraft';
  }

  return {
    nightKey: session.nightKey,
    plannedShutdownAt: session.plannedShutdownAt,
    actualSleepAt: session.sleepStartedAt,
    wokeAt,
    idleDurationMinutes,
    coolingCompleted: session.coolingCompleted,
    snoozeCount: session.snoozeCount,
    overdraftMinutes: session.overdraftMinutes,
    emergencyEscaped: session.emergencyEscaped,
    abnormallyInterrupted: session.abnormallyInterrupted,
    settlementTier,
    rewardClaimed: false,
    interrogations: session.interrogations,
    commitments: session.snoozes.map((s) => s.commitment),
  };
}

/**
 * 判断该晚是否算作“熬夜”（用于连续熬夜警告连击）
 */
export function isLateNightRecord(record: SleepDayRecord): boolean {
  return (
    record.settlementTier === 'overdraft' ||
    record.settlementTier === 'interrupted' ||
    record.snoozeCount >= 2 ||
    record.overdraftMinutes >= 30
  );
}

/**
 * 计算睡眠账本核心统计指标
 */
export function computeLedgerStats(
  records: Record<string, SleepDayRecord>,
  questions: QuestionItem[],
  nowTimestamp: number,
): LedgerStats {
  const sortedKeys = Object.keys(records).sort(); // ascending YYYY-MM-DD
  const ordered = sortedKeys.map((k) => records[k]);

  let currentEarlyStreak = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (!isLateNightRecord(ordered[i])) {
      currentEarlyStreak++;
    } else {
      break;
    }
  }

  let currentLateNightStreak = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (isLateNightRecord(ordered[i])) {
      currentLateNightStreak++;
    } else {
      break;
    }
  }

  // 过去 7 天窗口
  const sevenDaysAgo = new Date(nowTimestamp);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const cutoffKey = formatDateKey(sevenDaysAgo);

  let weeklyOverdraftMinutes = 0;
  let weeklySnoozeCount = 0;
  let totalPerfectNights = 0;

  for (const rec of ordered) {
    if (rec.settlementTier === 'perfect') {
      totalPerfectNights++;
    }
    if (rec.nightKey >= cutoffKey) {
      weeklyOverdraftMinutes += rec.overdraftMinutes;
      weeklySnoozeCount += rec.snoozeCount;
    }
  }

  const tiredQuotes = questions
    .filter((q) => q.source === 'tired_moment' || q.category === 'self_quote')
    .sort((a, b) => b.createdAt - a.createdAt);

  return {
    currentEarlyStreak,
    currentLateNightStreak,
    weeklyOverdraftMinutes,
    weeklySnoozeCount,
    totalPerfectNights,
    totalRecordedNights: ordered.length,
    latestTiredQuote: tiredQuotes[0],
  };
}

const ESCAPE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * 生成 8 位无歧义应急逃生码（排除 0/O/1/I）
 */
export function generateEmergencyCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += ESCAPE_ALPHABET[Math.floor(rng() * ESCAPE_ALPHABET.length)];
  }
  return code;
}
