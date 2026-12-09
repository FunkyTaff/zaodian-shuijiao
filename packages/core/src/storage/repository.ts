import type {
  InspirationNote,
  PersistedAppData,
  SyncEvent,
} from '../types.js';
import { createDefaultQuestions, DEFAULT_SETTINGS } from '../defaults.js';
import { getNightKeyForTimestamp } from '../schedule/schedule.js';

export const CURRENT_DATA_VERSION = 1;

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
