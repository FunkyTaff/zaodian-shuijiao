import type {
  InspirationNote,
  JournalEntry,
  JournalMood,
  PersistedAppData,
  SyncEvent,
} from '../types.js';
import { createDefaultQuestions, DEFAULT_SETTINGS } from '../defaults.js';
import { getNightKeyForTimestamp } from '../schedule/schedule.js';

export const CURRENT_DATA_VERSION = 1;

export const JOURNAL_MOOD_LABELS: Record<JournalMood, string> = {
  energized: '精力充沛',
  steady: '平稳专注',
  tired: '有些疲惫',
  anxious: '思绪繁杂',
};

export function createInitialPersistedData(
  deviceId: string,
  now = Date.now(),
): PersistedAppData {
  return {
    version: CURRENT_DATA_VERSION,
    deviceId,
    firstUsedNightKey: getNightKeyForTimestamp(now),
    settings: structuredClone(DEFAULT_SETTINGS),
    questions: createDefaultQuestions(now),
    recentlyUsedQuestionIds: [],
    inspirations: [],
    journals: {},
    records: {},
    daytimeStats: {},
    activeSession: null,
  };
}

/**
 * 跨端统一仓储接口（Desktop 本地 JSON + Markdown，未来 Android SQLite / 云同步）
 */
export interface IAppRepository {
  load(): Promise<PersistedAppData>;
  save(data: PersistedAppData): Promise<void>;
  appendInspirationMarkdown(note: InspirationNote): Promise<string>;
  appendSyncEvent?(event: SyncEvent): Promise<void>;
}

/**
 * 生成单条灵感的 Markdown 行文本
 */
export function formatInspirationMarkdownEntry(note: InspirationNote): string {
  const d = new Date(note.createdAt);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const tag =
    note.source === 'cooling_unload'
      ? '冷静期投递'
      : note.source === 'warn_10m'
        ? '睡前 10 分钟'
        : '手动记录';
  const body = note.content.trim().replace(/\r\n/g, '\n').replace(/\n/g, '\n  ');
  return `- **${hh}:${mm}** \`[${tag}]\` ${body}\n`;
}

/**
 * 生成单日日记的完整 Markdown 文档文本（用于 journals/YYYY-MM-DD.md 同步）
 */
export function formatJournalMarkdownDocument(entry: JournalEntry): string {
  const updated = new Date(entry.updatedAt);
  const hh = String(updated.getHours()).padStart(2, '0');
  const mm = String(updated.getMinutes()).padStart(2, '0');
  const moodPart = entry.mood ? `状态：${JOURNAL_MOOD_LABELS[entry.mood]} · ` : '';
  const body = entry.content.replace(/\r\n/g, '\n').trim();
  return `# ${entry.dayKey} 每日日记\n\n> ${moodPart}更新于 ${hh}:${mm}\n\n${body}\n`;
}
