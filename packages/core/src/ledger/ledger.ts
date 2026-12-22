import type {
  AppSettings,
  LedgerStats,
  NightSession,
  QuestionItem,
  SettlementTier,
  SleepDayRecord,
} from '../types.js';
import {
  formatDateKey,
  getNightKeyForTimestamp,
  resolveNightSchedule,
} from '../schedule/schedule.js';

/**
 * 按本地日历对 YYYY-MM-DD 增减天数
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

/**
 * 生成一条“未打卡 / 当天未打开软件”的缺卡记录
 */
export function createMissedDayRecord(
  nightKey: string,
  settings: AppSettings,
): SleepDayRecord {
  const [y, m, d] = nightKey.split('-').map(Number);
  const noonTs = new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
  const sched = resolveNightSchedule(settings, noonTs);
  return {
    nightKey,
    plannedShutdownAt: sched.shutdownAt,
    idleDurationMinutes: 0,
    coolingCompleted: false,
    snoozeCount: 0,
    overdraftMinutes: 0,
    emergencyEscaped: false,
    abnormallyInterrupted: false,
    settlementTier: 'missed',
    manualBackfill: false,
    rewardClaimed: false,
    interrogations: [],
    commitments: [],
  };
}

/**
 * 自动扫描从首次使用日（或最早记录日）到“昨晚”之间所有没有打卡记录的日期，补齐为 `missed`（未打卡）
 */
export function backfillMissedNights(
  records: Record<string, SleepDayRecord>,
  settings: AppSettings,
  nowTimestamp: number,
  options?: {
    firstUsedNightKey?: string;
    excludeNightKey?: string;
  },
): {
  records: Record<string, SleepDayRecord>;
  addedKeys: string[];
  firstUsedNightKey: string;
} {
  const currentNightKey = getNightKeyForTimestamp(nowTimestamp);
  const lastCompletedNightKey = shiftDateKey(currentNightKey, -1);

  const existingKeys = Object.keys(records).sort();
  const candidates = [options?.firstUsedNightKey, existingKeys[0]].filter(
    (k): k is string => Boolean(k && /^\d{4}-\d{2}-\d{2}$/.test(k)),
  );
  const firstUsedNightKey =
    candidates.length > 0 ? candidates.sort()[0] : currentNightKey;

  if (firstUsedNightKey > lastCompletedNightKey) {
    return { records, addedKeys: [], firstUsedNightKey };
  }

  let nextRecords = records;
  const addedKeys: string[] = [];
  let cursor = firstUsedNightKey;
  let guard = 0;

  while (cursor <= lastCompletedNightKey && guard < 366) {
    if (!nextRecords[cursor] && cursor !== options?.excludeNightKey) {
      if (nextRecords === records) {
        nextRecords = { ...records };
      }
      nextRecords[cursor] = createMissedDayRecord(cursor, settings);
      addedKeys.push(cursor);
    }
    cursor = shiftDateKey(cursor, 1);
    guard++;
  }

  return { records: nextRecords, addedKeys, firstUsedNightKey };
}

/**
 * 允许用户对“未打卡”或曾手动补录的日期进行诚实补录（例如当天没开电脑但确实早睡，或补记熬夜）
 */
export function applyManualBackfillRecord(
  records: Record<string, SleepDayRecord>,
  nightKey: string,
  tier: 'perfect' | 'overdraft' | 'missed',
  settings: AppSettings,
): { ok: true; records: Record<string, SleepDayRecord> } | { ok: false; reason: string } {
  const existing = records[nightKey];
  if (existing && existing.settlementTier !== 'missed' && !existing.manualBackfill) {
    return { ok: false, reason: '仅支持对未打卡或手动补录的日期进行修改' };
  }
  const base = existing ?? createMissedDayRecord(nightKey, settings);
  const updated: SleepDayRecord = {
    ...base,
    settlementTier: tier,
    coolingCompleted: tier === 'perfect',
    manualBackfill: tier !== 'missed',
  };
  return {
    ok: true,
    records: {
      ...records,
      [nightKey]: updated,
    },
  };
}

export interface SleepRecordAdjustmentPayload {
  /**
   * - 'overdraft': 对系统判定的 perfect/recovered 单向诚实降级；或将 missed/manualBackfill 补录为熬夜
   * - 'perfect': 仅允许对 missed/manualBackfill 补录为早睡（禁止将系统判定的熬夜/中断洗白）
   * - 'missed': 仅允许将 manualBackfill 还原为未打卡
   * - 'restore_original': 仅允许将曾降级修正的记录恢复到 systemOriginalTier
   */
  tier?: 'perfect' | 'overdraft' | 'missed' | 'restore_original';
  /** 可选备注；传空字符串表示清除，undefined 表示保留原备注 */
  note?: string;
}

/**
 * 统一的诚实修正入口：
 * 1. 系统判定的早睡（perfect / recovered）允许单向降级为 overdraft，并保留 systemOriginalTier 支持撤销；
 * 2. 系统判定的熬夜/异常中断（overdraft / interrupted）禁止洗白为早睡，但允许补充/修改真实备注；
 * 3. 未打卡（missed）或手动补录记录支持双向补录与备注。
 */
export function adjustSleepDayRecord(
  records: Record<string, SleepDayRecord>,
  nightKey: string,
  payload: SleepRecordAdjustmentPayload,
  settings: AppSettings,
): { ok: true; records: Record<string, SleepDayRecord>; record: SleepDayRecord } | { ok: false; reason: string } {
  const existing = records[nightKey];
  const hasNoteUpdate = payload.note !== undefined;
  const normalizedNote = hasNoteUpdate
    ? (payload.note!.trim().slice(0, 200) || undefined)
    : existing?.manualNote;

  // 场景 1：尚无记录或属于未打卡 / 手动补录记录
  if (!existing || existing.settlementTier === 'missed' || existing.manualBackfill) {
    if (payload.tier === 'restore_original') {
      return { ok: false, reason: '该日期没有可恢复的系统原判记录' };
    }
    const base = existing ?? createMissedDayRecord(nightKey, settings);
    const nextTier: SettlementTier = payload.tier ?? base.settlementTier;
    const updated: SleepDayRecord = {
      ...base,
      settlementTier: nextTier,
      coolingCompleted: nextTier === 'perfect',
      manualBackfill: nextTier !== 'missed',
      manualAdjusted: false,
      systemOriginalTier: undefined,
      manualNote: normalizedNote,
    };
    return {
      ok: true,
      record: updated,
      records: { ...records, [nightKey]: updated },
    };
  }

  // 场景 2：系统真实结算记录
  // 2a. 仅修改备注
  if (!payload.tier) {
    const updated: SleepDayRecord = {
      ...existing,
      manualNote: normalizedNote,
    };
    return {
      ok: true,
      record: updated,
      records: { ...records, [nightKey]: updated },
    };
  }

  // 2b. 撤销诚实降级，严格恢复到系统原判
  if (payload.tier === 'restore_original') {
    if (!existing.manualAdjusted || !existing.systemOriginalTier) {
      return { ok: false, reason: '该记录未被手动降级，无需恢复' };
    }
    const updated: SleepDayRecord = {
      ...existing,
      settlementTier: existing.systemOriginalTier,
      systemOriginalTier: undefined,
      manualAdjusted: false,
      manualNote: hasNoteUpdate ? normalizedNote : undefined,
    };
    return {
      ok: true,
      record: updated,
      records: { ...records, [nightKey]: updated },
    };
  }

  // 2c. 单向诚实降级为熬夜（或对已是熬夜/中断的记录补充备注）
  if (payload.tier === 'overdraft') {
    if (existing.settlementTier === 'perfect' || existing.settlementTier === 'recovered') {
      const updated: SleepDayRecord = {
        ...existing,
        systemOriginalTier: existing.systemOriginalTier ?? existing.settlementTier,
        settlementTier: 'overdraft',
        manualAdjusted: true,
        manualNote: normalizedNote,
      };
      return {
        ok: true,
        record: updated,
        records: { ...records, [nightKey]: updated },
      };
    }
    // 已是系统判定的熬夜或异常中断，或已降级过：只更新备注，保留原状态
    const updated: SleepDayRecord = {
      ...existing,
      manualNote: normalizedNote,
    };
    return {
      ok: true,
      record: updated,
      records: { ...records, [nightKey]: updated },
    };
  }

  // 2d. 禁止将系统判定记录手动洗白为 perfect 或抹除为 missed
  return {
    ok: false,
    reason: '为防止自我欺骗，系统判定的记录不支持手动上调或抹除；若曾降级，请使用“恢复系统原判”',
  };
}

/**
 * 根据当晚会话与静置时长生成次日结算记录
 */
export function settleNightSession(
  session: NightSession,
  wokeAt: number,
  minSleepHours: number,
): SleepDayRecord {
  const sleepStart =
    session.sleepStartedAt ?? session.coolingStartedAt ?? session.plannedShutdownAt;
  const idleDurationMinutes = Math.max(0, Math.round((wokeAt - sleepStart) / 60_000));
  const metIdleRequirement = idleDurationMinutes >= minSleepHours * 60;

  let settlementTier: SettlementTier;
  if (session.abnormallyInterrupted || session.emergencyEscaped) {
    settlementTier = 'interrupted';
  } else if (session.snoozeCount === 0 && session.coolingCompleted && metIdleRequirement) {
    settlementTier = 'perfect';
  } else if (
    session.snoozeCount <= 1 &&
    metIdleRequirement &&
    session.overdraftMinutes <= 25
  ) {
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
 * 判断该晚是否算作“有效早睡”（完美早睡或及时收手；未打卡不计入早睡且会中断连击）
 */
export function isEarlySleepRecord(record: SleepDayRecord): boolean {
  return (
    record.settlementTier === 'perfect' || record.settlementTier === 'recovered'
  );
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
 * 计算睡眠账本核心统计指标（严格按连续自然日判定连击，任何未打卡日期都会如实中断连早睡并纳入缺卡统计）
 */
export function computeLedgerStats(
  records: Record<string, SleepDayRecord>,
  questions: QuestionItem[],
  nowTimestamp: number,
): LedgerStats {
  const sortedKeys = Object.keys(records).sort(); // ascending YYYY-MM-DD
  const ordered = sortedKeys.map((k) => records[k]);

  const currentNightKey = getNightKeyForTimestamp(nowTimestamp);
  const lastCompletedNightKey = shiftDateKey(currentNightKey, -1);
  // 若今晚已经结算则从今晚起算，否则从昨晚（最近一个已结束夜晚）严格逐日倒推
  const streakAnchorKey = records[currentNightKey]
    ? currentNightKey
    : lastCompletedNightKey;

  let currentEarlyStreak = 0;
  let cursor = streakAnchorKey;
  while (true) {
    const rec = records[cursor];
    if (rec && isEarlySleepRecord(rec)) {
      currentEarlyStreak++;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  let currentLateNightStreak = 0;
  cursor = streakAnchorKey;
  while (true) {
    const rec = records[cursor];
    if (rec && isLateNightRecord(rec)) {
      currentLateNightStreak++;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  // 过去 7 天窗口（按最近 7 个已结束夜晚，含今晚若已结算）
  const cutoffKey = shiftDateKey(streakAnchorKey, -6);

  let weeklyOverdraftMinutes = 0;
  let weeklySnoozeCount = 0;
  let weeklyMissedNights = 0;
  let totalPerfectNights = 0;
  let totalMissedNights = 0;

  for (const rec of ordered) {
    if (rec.settlementTier === 'perfect') {
      totalPerfectNights++;
    } else if (rec.settlementTier === 'missed') {
      totalMissedNights++;
    }
    if (rec.nightKey >= cutoffKey && rec.nightKey <= currentNightKey) {
      weeklyOverdraftMinutes += rec.overdraftMinutes;
      weeklySnoozeCount += rec.snoozeCount;
      if (rec.settlementTier === 'missed') {
        weeklyMissedNights++;
      }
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
    weeklyMissedNights,
    totalPerfectNights,
    totalMissedNights,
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
