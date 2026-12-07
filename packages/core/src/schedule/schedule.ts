import type { AppSettings, TimeOfDay } from '../types.js';

export interface NightScheduleWindow {
  nightKey: string;
  bedtimeAt: number;
  shutdownAt: number;
  warn30mAt: number;
  warn10mAt: number;
  warn5mAt: number;
  isWeekend: boolean;
  isOverridden: boolean;
}

/**
 * 格式化日期为 YYYY-MM-DD（按本地时区）
 */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 归属夜晚键：凌晨 00:00 ~ 05:59 归属“昨晚”的周期
 */
export function getNightKeyForTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  if (d.getHours() < 6) {
    d.setDate(d.getDate() - 1);
  }
  return formatDateKey(d);
}

export function formatTimeOfDay(t: TimeOfDay): string {
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
}

/**
 * 由入睡时间和缓冲时长倒推关电脑的 TimeOfDay（用于 UI 展示）
 */
export function computeShutdownTimeOfDay(bedtime: TimeOfDay, bufferMinutes: number): TimeOfDay {
  const totalBedMin = bedtime.hour * 60 + bedtime.minute;
  const shutdownMin = ((totalBedMin - bufferMinutes) % 1440 + 1440) % 1440;
  return {
    hour: Math.floor(shutdownMin / 60),
    minute: shutdownMin % 60,
  };
}

/**
 * 判断某 nightKey 是否属于周末夜（周五晚或周六晚，因为次日不用上班）
 */
export function isWeekendNight(nightKey: string): boolean {
  const [y, m, d] = nightKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const day = date.getDay(); // 0=Sun, 5=Fri, 6=Sat
  return day === 5 || day === 6;
}

/**
 * 计算某个时间点所处夜晚周期的完整调度时间窗
 */
export function resolveNightSchedule(
  settings: AppSettings,
  nowTimestamp: number,
): NightScheduleWindow {
  const nightKey = getNightKeyForTimestamp(nowTimestamp);
  const weekend = isWeekendNight(nightKey);
  const hasOverride =
    settings.tonightOverride != null && settings.tonightOverride.nightKey === nightKey;
  const bedtime = hasOverride
    ? settings.tonightOverride!.bedtime
    : weekend
      ? settings.weekendBedtime
      : settings.weekdayBedtime;

  const [y, m, d] = nightKey.split('-').map(Number);
  // 若设置的入睡时间在 00:00 ~ 05:59，则位于次日凌晨
  const bedDate = new Date(y, m - 1, d, bedtime.hour, bedtime.minute, 0, 0);
  if (bedtime.hour < 6) {
    bedDate.setDate(bedDate.getDate() + 1);
  }

  const bedtimeAt = bedDate.getTime();
  const shutdownAt = bedtimeAt - settings.bufferMinutes * 60_000;

  return {
    nightKey,
    bedtimeAt,
    shutdownAt,
    warn30mAt: shutdownAt - 30 * 60_000,
    warn10mAt: shutdownAt - 10 * 60_000,
    warn5mAt: shutdownAt - 5 * 60_000,
    isWeekend: weekend,
    isOverridden: hasOverride,
  };
}

/**
 * 是否允许修改今晚临时时间表：一旦距离关机 <= 30 分钟则锁定，防止临阵改表绕过
 */
export function canModifyTonightOverride(
  settings: AppSettings,
  nowTimestamp: number,
): boolean {
  const window = resolveNightSchedule(settings, nowTimestamp);
  return nowTimestamp < window.warn30mAt;
}
