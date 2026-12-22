import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { app } from 'electron';
import {
  DEFAULT_SETTINGS,
  createInitialPersistedData,
  formatInspirationMarkdownEntry,
  formatJournalMarkdownDocument,
  type IAppRepository,
  type InspirationNote,
  type JournalEntry,
  type PersistedAppData,
  type SyncEvent,
} from '@zaodian/core';

export class DesktopJsonRepository implements IAppRepository {
  readonly baseDir: string;
  readonly dataFile: string;
  readonly lockFile: string;
  readonly inspirationsDir: string;
  readonly journalsDir: string;
  readonly customAudioDir: string;
  readonly syncLogFile: string;
  private saveQueue: Promise<void> = Promise.resolve();

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir ?? path.join(app.getPath('userData'), 'zaodian-data');
    this.dataFile = path.join(this.baseDir, 'data.json');
    this.lockFile = path.join(this.baseDir, 'active_session.lock');
    this.inspirationsDir = path.join(this.baseDir, 'inspirations');
    this.journalsDir = path.join(this.baseDir, 'journals');
    this.customAudioDir = path.join(this.baseDir, 'custom-audio');
    this.syncLogFile = path.join(this.baseDir, 'sync-events.jsonl');
    this.ensureDirs();
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.mkdirSync(this.inspirationsDir, { recursive: true });
    fs.mkdirSync(this.journalsDir, { recursive: true });
    fs.mkdirSync(this.customAudioDir, { recursive: true });
  }

  async load(): Promise<PersistedAppData> {
    this.ensureDirs();
    if (!fs.existsSync(this.dataFile)) {
      const deviceId = `win-${os.hostname()}-${crypto.randomBytes(3).toString('hex')}`;
      const initial = createInitialPersistedData(deviceId);
      await this.save(initial);
      return initial;
    }

    try {
      const raw = fs.readFileSync(this.dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedAppData>;
      const fallback = createInitialPersistedData(
        parsed.deviceId ?? `win-${os.hostname()}-${crypto.randomBytes(3).toString('hex')}`,
      );

      // Deep merge settings so newly added fields always get defaults
      const mergedSettings = {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        audio: {
          ...DEFAULT_SETTINGS.audio,
          ...(parsed.settings?.audio ?? {}),
        },
        lockStrength: {
          ...DEFAULT_SETTINGS.lockStrength,
          ...(parsed.settings?.lockStrength ?? {}),
        },
        daytime: {
          ...DEFAULT_SETTINGS.daytime,
          ...(parsed.settings?.daytime ?? {}),
        },
        enableWarnings: {
          ...DEFAULT_SETTINGS.enableWarnings,
          ...(parsed.settings?.enableWarnings ?? {}),
        },
      };

      const inferredEarliestKey = [
        parsed.firstUsedNightKey,
        ...Object.keys(parsed.records ?? {}),
        ...Object.keys(parsed.daytimeStats ?? {}),
        ...(Array.isArray(parsed.inspirations)
          ? parsed.inspirations.map((i) => i.nightKey)
          : []),
      ]
        .filter((k): k is string => Boolean(k && /^\d{4}-\d{2}-\d{2}$/.test(k)))
        .sort()[0];

      return {
        ...fallback,
        ...parsed,
        firstUsedNightKey: inferredEarliestKey ?? fallback.firstUsedNightKey,
        settings: mergedSettings,
        questions:
          Array.isArray(parsed.questions) && parsed.questions.length > 0
            ? parsed.questions
            : fallback.questions,
        recentlyUsedQuestionIds: Array.isArray(parsed.recentlyUsedQuestionIds)
          ? parsed.recentlyUsedQuestionIds
          : [],
        inspirations: Array.isArray(parsed.inspirations) ? parsed.inspirations : [],
        journals: parsed.journals ?? {},
        records: parsed.records ?? {},
        daytimeStats: parsed.daytimeStats ?? {},
        daytimeRuntime: parsed.daytimeRuntime ?? null,
        activeSession: parsed.activeSession ?? null,
      };
    } catch {
      const backup = `${this.dataFile}.corrupt.${Date.now()}`;
      try {
        fs.copyFileSync(this.dataFile, backup);
      } catch {
        // ignore backup failure
      }
      const fresh = createInitialPersistedData(`win-${os.hostname()}`);
      await this.save(fresh);
      return fresh;
    }
  }

  async save(data: PersistedAppData): Promise<void> {
    const serialized = JSON.stringify(data, null, 2);
    this.saveQueue = this.saveQueue
      .catch(() => {})
      .then(() => {
        this.ensureDirs();
        const tmpFile = `${this.dataFile}.${process.pid}.${Date.now()}.tmp`;
        try {
          fs.writeFileSync(tmpFile, serialized, 'utf-8');
          fs.renameSync(tmpFile, this.dataFile);
        } catch {
          // Fallback to direct write if Windows AV/filesystem briefly locks rename
          try {
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
          } catch {
            // ignore
          }
          fs.writeFileSync(this.dataFile, serialized, 'utf-8');
        }
      });
    return this.saveQueue;
  }

  async appendInspirationMarkdown(note: InspirationNote): Promise<string> {
    this.ensureDirs();
    const filePath = path.join(this.inspirationsDir, `${note.nightKey}.md`);
    if (!fs.existsSync(filePath)) {
      const header = `# ${note.nightKey} 深夜灵感投递箱\n\n`;
      fs.writeFileSync(filePath, header, 'utf-8');
    }
    fs.appendFileSync(filePath, formatInspirationMarkdownEntry(note), 'utf-8');
    return filePath;
  }

  /**
   * 删除某条灵感后同步重写当晚 Markdown 文件（若该晚已无记录则删除空文件）
   */
  rewriteInspirationMarkdown(nightKey: string, notesForNight: InspirationNote[]): void {
    this.ensureDirs();
    const filePath = path.join(this.inspirationsDir, `${nightKey}.md`);
    if (notesForNight.length === 0) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
      return;
    }
    const sorted = [...notesForNight].sort((a, b) => a.createdAt - b.createdAt);
    const body = sorted.map((n) => formatInspirationMarkdownEntry(n)).join('');
    fs.writeFileSync(filePath, `# ${nightKey} 深夜灵感投递箱\n\n${body}`, 'utf-8');
  }

  /**
   * 将单日日记同步落盘为 journals/YYYY-MM-DD.md，便于用户用 Obsidian/Typora 直接查阅
   */
  writeJournalMarkdown(entry: JournalEntry): string {
    this.ensureDirs();
    const filePath = path.join(this.journalsDir, `${entry.dayKey}.md`);
    fs.writeFileSync(filePath, formatJournalMarkdownDocument(entry), 'utf-8');
    return filePath;
  }

  deleteJournalMarkdown(dayKey: string): void {
    const filePath = path.join(this.journalsDir, `${dayKey}.md`);
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }

  async appendSyncEvent(event: SyncEvent): Promise<void> {
    this.ensureDirs();
    fs.appendFileSync(this.syncLogFile, `${JSON.stringify(event)}\n`, 'utf-8');
  }

  writeActiveSessionLock(sessionId: string, nightKey: string): void {
    this.ensureDirs();
    fs.writeFileSync(
      this.lockFile,
      JSON.stringify({ sessionId, nightKey, updatedAt: Date.now() }),
      'utf-8',
    );
  }

  readActiveSessionLock(): { sessionId: string; nightKey: string; updatedAt: number } | null {
    if (!fs.existsSync(this.lockFile)) return null;
    try {
      return JSON.parse(fs.readFileSync(this.lockFile, 'utf-8'));
    } catch {
      return null;
    }
  }

  clearActiveSessionLock(): void {
    try {
      if (fs.existsSync(this.lockFile)) {
        fs.unlinkSync(this.lockFile);
      }
    } catch {
      // ignore
    }
  }

  importCustomAudioFile(sourceFilePath: string): { fileName: string; label: string } {
    this.ensureDirs();
    const ext = path.extname(sourceFilePath).toLowerCase() || '.mp3';
    const label = path.basename(sourceFilePath);
    const safeName = `custom-${Date.now()}${ext}`;
    const dest = path.join(this.customAudioDir, safeName);
    fs.copyFileSync(sourceFilePath, dest);
    return { fileName: safeName, label };
  }
}
