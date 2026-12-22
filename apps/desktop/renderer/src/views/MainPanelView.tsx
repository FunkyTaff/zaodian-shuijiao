import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Download,
  Droplets,
  Eye,
  Expand,
  Feather,
  FileText,
  Flame,
  FolderOpen,
  Globe,
  HelpCircle,
  Minus,
  Moon,
  Music,
  PauseCircle,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Square,
  Star,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  BREATHING_PATTERNS,
  computeShutdownTimeOfDay,
  formatDateKey,
  formatTimeOfDay,
  isLockscreenPhase,
  resolveQuestionText,
  type AppLanguage,
  type BreathingPresetId,
  type CoolingAudioTrackId,
  type JournalMood,
  type QuestionItem,
  type SettlementTier,
  type SleepDayRecord,
  type TimeOfDay,
} from '@zaodian/core';
import type { DesktopAppState, SimulationTarget } from '../../../shared/ipc.js';
import { SystemVolumeControl } from '../components/SystemVolumeControl.js';
import { NightCover, NightPreferences, NightRoom, useNightShift } from '../components/NightShift.js';
import { sharedBreathingAudio } from '../utils/breathingAudio.js';
import {
  getBreathingPatternLocalized,
  getCoolingTrackMetaLocalized,
  getHonestDowngradeReasons,
  getJournalMoodLabel,
  getTierLabel,
  useI18n,
} from '../i18n.js';

type NavTab = 'overview' | 'ledger' | 'inspirations' | 'questions' | 'settings';

function parseTimeInput(val: string): TimeOfDay | null {
  const [h, m] = val.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return { hour: Math.max(0, Math.min(23, h)), minute: Math.max(0, Math.min(59, m)) };
}

function formatDurationMs(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const TIER_META: Record<
  SettlementTier,
  { label: string; badgeClass: string; cellClass: string }
> = {
  perfect: {
    label: '完美早睡',
    badgeClass: 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300',
    cellClass: 'bg-emerald-400/25 border-emerald-400/40 text-emerald-200',
  },
  recovered: {
    label: '及时收手',
    badgeClass: 'border-amber-400/30 bg-amber-400/12 text-amber-200',
    cellClass: 'bg-amber-400/20 border-amber-400/35 text-amber-200',
  },
  overdraft: {
    label: '熬夜透支',
    badgeClass: 'border-rose-400/30 bg-rose-500/15 text-rose-300',
    cellClass: 'bg-rose-500/25 border-rose-400/40 text-rose-200',
  },
  interrupted: {
    label: '中断/逃生',
    badgeClass: 'border-rose-400/40 bg-rose-500/20 text-rose-200',
    cellClass: 'bg-rose-600/30 border-rose-400/50 text-rose-100',
  },
  missed: {
    label: '未打卡',
    badgeClass: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
    cellClass: 'bg-slate-800/45 border-dashed border-slate-500/50 text-slate-400',
  },
};

const GREAT_SLEEP_QUOTES = [
  'AI 负责卷，人负责睡——把更好的身体，留给更强的模型。',
  '今天熬大夜死磕的技巧，保质期可能只有两个月；但好好睡一觉的身体红利，能吃一辈子。',
  '能攒成「技术顺差」留给明天更强 AI 的活儿，今晚就别拿黑眼圈硬扛了。',
  '后台 Agent 继续跑，你先关灯睡觉——设定定时休眠，让算力替你加班。',
  '技术进步的本意是解放人类，不是拿机器的迭代速度反向榨干你。',
  '把最好玩的 Prompt 封进灵感箱，睡觉就是「快进到明天」的快捷键。',
];

const JOURNAL_MOOD_OPTIONS: Array<{
  id: JournalMood;
  label: string;
  pillClass: string;
  dotClass: string;
}> = [
  {
    id: 'energized',
    label: '精力充沛',
    pillClass: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'steady',
    label: '平稳专注',
    pillClass: 'border-[#7aa2f7]/40 bg-[#7aa2f7]/15 text-[#a9c4ff]',
    dotClass: 'bg-[#7aa2f7]',
  },
  {
    id: 'tired',
    label: '有些疲惫',
    pillClass: 'border-amber-400/40 bg-amber-400/15 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  {
    id: 'anxious',
    label: '思绪繁杂',
    pillClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
    dotClass: 'bg-rose-400',
  },
];

export const MainPanelView: React.FC<{ state: DesktopAppState; startWithCover?: boolean }> = ({
  state,
  startWithCover = false,
}) => {
  const { lang, isEn, pick } = useI18n();
  const [tab, setTab] = useState<NavTab>('overview');
  const { settings, schedule, session, stats, volume, questions, inspirations, journals, records } =
    state;
  const night = useNightShift(settings);
  const locked = isLockscreenPhase(session.phase);
  const [cover, setCover] = useState<'intro' | 'replay' | null>(() =>
    startWithCover && night.animated && night.intro && session.phase === 'IDLE' &&
    !session.isSimulation && !state.lastSettledRecord ? 'intro' : null,
  );
  const dismissCover = useCallback(() => setCover(null), []);
  useEffect(() => {
    if (locked || !night.enabled || (cover === 'intro' && (!night.animated || session.phase !== 'IDLE'))) {
      setCover(null);
    }
  }, [locked, night.enabled, night.animated, session.phase, cover]);

  // Great Sleep Theory easter egg (click header moon logo 5 times)
  const [eggClicks, setEggClicks] = useState(0);
  const [showGreatSleepEgg, setShowGreatSleepEgg] = useState(false);
  const [eggQuoteIdx, setEggQuoteIdx] = useState(0);
  const [confirmEggSleep, setConfirmEggSleep] = useState(false);
  const [confirmDaytimeSleepNow, setConfirmDaytimeSleepNow] = useState(false);
  const eggTimerRef = useRef<number | null>(null);
  const sleepConfirmTimerRef = useRef<number | null>(null);

  const closeGreatSleepEgg = () => {
    setShowGreatSleepEgg(false);
    setConfirmEggSleep(false);
  };
  const logoRef = useRef<HTMLButtonElement>(null);

  const handleLogoEasterEggClick = () => {
    if (eggTimerRef.current !== null) {
      window.clearTimeout(eggTimerRef.current);
    }
    const next = eggClicks + 1;
    if (night.enabled && night.chime && !volume.muted && !locked && !previewTrackId) {
      try {
        sharedBreathingAudio.playMoonNote(next);
      } catch {
        // A missing audio device must never prevent opening the certificate.
      }
    }
    if (next >= 5) {
      setEggClicks(0);
      setEggQuoteIdx(Math.floor(Math.random() * GREAT_SLEEP_QUOTES.length));
      setShowGreatSleepEgg(true);
      return;
    }
    setEggClicks(next);
    eggTimerRef.current = window.setTimeout(() => {
      setEggClicks(0);
      eggTimerRef.current = null;
    }, 2800);
  };

  useEffect(() => () => {
    if (eggTimerRef.current !== null) window.clearTimeout(eggTimerRef.current);
    if (sleepConfirmTimerRef.current !== null) window.clearTimeout(sleepConfirmTimerRef.current);
  }, []);

  useEffect(() => {
    if (!showGreatSleepEgg) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGreatSleepEgg();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      logoRef.current?.focus({ preventScroll: true });
    };
  }, [showGreatSleepEgg]);

  const greatSleepRank = useMemo(() => {
    if (stats.currentLateNightStreak >= 2) {
      return {
        title: '高危熬夜样本（连 AI 都在劝你快睡）',
        badgeClass: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
      };
    }
    if (stats.currentLateNightStreak === 1) {
      return {
        title: '轻微过载（今晚止损，立刻回正）',
        badgeClass: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
      };
    }
    if (stats.currentEarlyStreak >= 7) {
      return {
        title: '大睡理论首席院士',
        badgeClass: 'border-emerald-400/35 bg-emerald-400/15 text-emerald-200',
      };
    }
    if (stats.currentEarlyStreak >= 3) {
      return {
        title: '稳健「技术顺差」持有者',
        badgeClass: 'border-[#7aa2f7]/40 bg-[#7aa2f7]/15 text-[#b4ccff]',
      };
    }
    return {
      title: '大睡理论见习研究员',
      badgeClass: 'border-[#7aa2f7]/35 bg-[#7aa2f7]/12 text-[#a9c4ff]',
    };
  }, [stats.currentEarlyStreak, stats.currentLateNightStreak]);

  const downgradeReasons = getHonestDowngradeReasons(lang);
  const toggleLanguage = (nextLang?: AppLanguage) => {
    const target: AppLanguage = nextLang ?? (isEn ? 'zh-CN' : 'en-US');
    void window.zaodianApi.updateSettings({ language: target });
  };

  // Tonight override state
  const [overrideInput, setOverrideInput] = useState('23:00');
  const [overrideMsg, setOverrideMsg] = useState<string | null>(null);

  // Morning settlement banner honest adjustment state
  const [bannerAdjustOpen, setBannerAdjustOpen] = useState(false);
  const [bannerReason, setBannerReason] = useState('');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Quick tired-self quote
  const [tiredQuote, setTiredQuote] = useState('');
  const [tiredSaved, setTiredSaved] = useState(false);

  // Inspiration & Daily Journal tab state
  const [notesSubTab, setNotesSubTab] = useState<'inspirations' | 'journal'>('inspirations');
  const [newInspiration, setNewInspiration] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Daily journal editor state
  const todayCalendarKey = formatDateKey(new Date(state.now));
  const [journalDayKey, setJournalDayKey] = useState<string>(todayCalendarKey);
  const [journalDraft, setJournalDraft] = useState<string>('');
  const [journalMood, setJournalMood] = useState<JournalMood | null>(null);
  const [journalDirty, setJournalDirty] = useState(false);
  const [journalSaveState, setJournalSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [journalError, setJournalError] = useState<string | null>(null);
  const [confirmDeleteJournalKey, setConfirmDeleteJournalKey] = useState<string | null>(null);
  const loadedJournalKeyRef = useRef<string | null>(null);

  // New question form
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionCat, setNewQuestionCat] =
    useState<QuestionItem['category']>('impulse');
  const [newQuestionHigh, setNewQuestionHigh] = useState(true);
  const [questionError, setQuestionError] = useState<string | null>(null);

  // Ledger calendar & honest adjustment state
  const nowDate = new Date(state.now);
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth()); // 0-11
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [ledgerDowngradeOpen, setLedgerDowngradeOpen] = useState(false);
  const [ledgerNoteInput, setLedgerNoteInput] = useState('');
  const [ledgerAdjustNotice, setLedgerAdjustNotice] = useState<string | null>(null);

  // Audio preview state
  const [previewTrackId, setPreviewTrackId] = useState<CoolingAudioTrackId | null>(null);
  const [customAudioNotice, setCustomAudioNotice] = useState<string | null>(null);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const activeTrackId: CoolingAudioTrackId =
    settings.audio.coolingAudioTrack ?? 'mandarin_breathing';

  useEffect(() => {
    const unsub = sharedBreathingAudio.subscribePreview(setPreviewTrackId);
    return () => {
      unsub();
      sharedBreathingAudio.stopTrack(150);
    };
  }, []);

  // Automatically stop preview if entering lockscreen or switching language so tracks never overlap
  useEffect(() => {
    if (session.phase === 'COOLING' || session.phase === 'LOCKED_READY') {
      sharedBreathingAudio.stopTrack(150);
    }
  }, [session.phase]);

  useEffect(() => {
    sharedBreathingAudio.stopTrack(150);
  }, [lang]);

  // Play gentle chime when a daytime short/long break completes naturally
  const lastDaytimeChimeRef = useRef<number | null>(state.daytimeRestCompletedAt);
  useEffect(() => {
    if (
      state.daytimeRestCompletedAt != null &&
      state.daytimeRestCompletedAt !== lastDaytimeChimeRef.current
    ) {
      lastDaytimeChimeRef.current = state.daytimeRestCompletedAt;
      if (settings.daytime.enableEndChime) {
        sharedBreathingAudio.playDaytimeEndChime();
      }
    }
  }, [state.daytimeRestCompletedAt, settings.daytime.enableEndChime]);

  // Play soft single-note cue when daytime break prompt expands
  const lastPromptChimeRef = useRef<number | null>(state.daytimePromptAlertAt);
  useEffect(() => {
    if (
      state.daytimePromptAlertAt != null &&
      state.daytimePromptAlertAt !== lastPromptChimeRef.current
    ) {
      lastPromptChimeRef.current = state.daytimePromptAlertAt;
      if (settings.daytime.enableEndChime) {
        sharedBreathingAudio.playDaytimePromptChime();
      }
    }
  }, [state.daytimePromptAlertAt, settings.daytime.enableEndChime]);

  const shutdownDate = new Date(schedule.shutdownAt);
  const bedtimeDate = new Date(schedule.bedtimeAt);
  const shutdownStr = formatTimeOfDay({
    hour: shutdownDate.getHours(),
    minute: shutdownDate.getMinutes(),
  });
  const bedtimeStr = formatTimeOfDay({
    hour: bedtimeDate.getHours(),
    minute: bedtimeDate.getMinutes(),
  });

  const msUntilShutdown = schedule.shutdownAt - state.now;

  // Grouped inspirations by nightKey
  const groupedInspirations = useMemo(() => {
    const map = new Map<string, typeof inspirations>();
    for (const item of inspirations) {
      const list = map.get(item.nightKey) ?? [];
      list.push(item);
      map.set(item.nightKey, list);
    }
    return Array.from(map.entries());
  }, [inspirations]);

  // Sorted journal entries (newest first)
  const journalList = useMemo(
    () =>
      Object.values(journals ?? {}).sort((a, b) => b.dayKey.localeCompare(a.dayKey)),
    [journals],
  );

  // Load journal content when switching selected journal day (or when clean)
  useEffect(() => {
    const existing = journals?.[journalDayKey];
    if (loadedJournalKeyRef.current !== journalDayKey) {
      loadedJournalKeyRef.current = journalDayKey;
      setJournalDraft(existing?.content ?? '');
      setJournalMood(existing?.mood ?? null);
      setJournalDirty(false);
      setJournalSaveState(existing ? 'saved' : 'idle');
      setJournalError(null);
      setConfirmDeleteJournalKey(null);
    } else if (!journalDirty) {
      const nextContent = existing?.content ?? '';
      const nextMood = existing?.mood ?? null;
      if (nextContent !== journalDraft) setJournalDraft(nextContent);
      if (nextMood !== journalMood) setJournalMood(nextMood);
    }
  }, [journalDayKey, journals, journalDirty, journalDraft, journalMood]);

  // Auto-save journal after 1.2s of typing pause when non-empty
  useEffect(() => {
    if (!journalDirty || !journalDraft.trim()) return;
    const targetKey = journalDayKey;
    const targetContent = journalDraft;
    const targetMood = journalMood;
    const timer = setTimeout(async () => {
      setJournalSaveState('saving');
      const res = await window.zaodianApi.saveJournal(targetKey, targetContent, targetMood);
      if (res.ok) {
        setJournalDirty(false);
        setJournalSaveState('saved');
        setJournalError(null);
      } else {
        setJournalSaveState('error');
        setJournalError(res.reason ?? '自动保存失败');
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [journalDirty, journalDayKey, journalDraft, journalMood]);

  const handleManualSaveJournal = async () => {
    if (!journalDraft.trim()) {
      setJournalSaveState('error');
      setJournalError('请先写点内容再保存；如需移除本篇请点击删除');
      return;
    }
    setJournalSaveState('saving');
    const res = await window.zaodianApi.saveJournal(journalDayKey, journalDraft, journalMood);
    if (res.ok) {
      setJournalDirty(false);
      setJournalSaveState('saved');
      setJournalError(null);
    } else {
      setJournalSaveState('error');
      setJournalError(res.reason ?? '保存失败');
    }
  };

  const switchJournalDay = (nextDayKey: string) => {
    if (nextDayKey === journalDayKey) return;
    if (journalDirty && journalDraft.trim()) {
      void window.zaodianApi.saveJournal(journalDayKey, journalDraft, journalMood);
    }
    setJournalDayKey(nextDayKey);
  };

  const openJournalForDay = (dayKey: string) => {
    switchJournalDay(dayKey);
    setNotesSubTab('journal');
    setTab('inspirations');
  };

  // Sync ledger detail note input whenever switching selected day
  useEffect(() => {
    setLedgerDowngradeOpen(false);
    setLedgerAdjustNotice(null);
    setLedgerNoteInput(selectedDayKey ? records[selectedDayKey]?.manualNote ?? '' : '');
  }, [selectedDayKey]);

  // Calendar grid for (calYear, calMonth)
  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startWeekday = first.getDay(); // 0=Sun
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; key?: string; record?: SleepDayRecord }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key, record: records[key] });
    }
    return cells;
  }, [calYear, calMonth, records]);

  const selectedRecord = selectedDayKey ? records[selectedDayKey] : null;
  const selectedDayJournal = selectedDayKey ? journals?.[selectedDayKey] ?? null : null;

  const simTargets: Array<{ id: SimulationTarget; label: string }> = [
    { id: 'WARN_30M', label: pick('30m 预警', '30m Warn') },
    { id: 'WARN_10M', label: pick('10m 灵感弹窗', '10m Drop Box') },
    { id: 'WARN_5M', label: pick('5m 顶栏倒数', '5m Countdown') },
    { id: 'COOLING', label: pick('冷静期（完整体验）', 'Cooling (Full)') },
    { id: 'LOCKED_READY', label: pick('冷静完成态', 'Goodnight Landing') },
    { id: 'SNOOZE_LOCKED', label: pick('贪睡承诺追问', 'Snooze Replay') },
    { id: 'MORNING_SETTLEMENT', label: pick('次日结算', 'Morning Settlement') },
  ];

  const handleSaveTiredQuote = async () => {
    if (!tiredQuote.trim()) return;
    const res = await window.zaodianApi.addQuestion(
      tiredQuote,
      'self_quote',
      true,
      'tired_moment',
    );
    if (res.ok) {
      setTiredQuote('');
      setTiredSaved(true);
      setTimeout(() => setTiredSaved(false), 2500);
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: pick('今晚概览', 'Tonight'), icon: <Moon className="h-4 w-4" /> },
    { id: 'ledger', label: pick('睡眠账本', 'Sleep Ledger'), icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'inspirations', label: pick('灵感与日记', 'Notes & Journal'), icon: <Feather className="h-4 w-4" /> },
    { id: 'questions', label: pick('拷问题库', 'Question Bank'), icon: <HelpCircle className="h-4 w-4" /> },
    { id: 'settings', label: pick('偏好设置', 'Settings'), icon: <Settings className="h-4 w-4" /> },
  ];

  const weekdayShutdownPreview = formatTimeOfDay(
    computeShutdownTimeOfDay(settings.weekdayBedtime, settings.bufferMinutes),
  );
  const weekendShutdownPreview = formatTimeOfDay(
    computeShutdownTimeOfDay(settings.weekendBedtime, settings.bufferMinutes),
  );

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0d12] text-slate-100"
      data-night-motion={night.animated || undefined}
      data-night-paused={night.paused || locked || undefined}
    >
      {/* Custom Minimal Dark Titlebar */}
      <header inert={showGreatSleepEgg} className="titlebar-drag flex h-[38px] shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0b0d12] pl-4 pr-36">
        <div className="flex items-center gap-2.5">
          <button
            ref={logoRef}
            type="button"
            onClick={handleLogoEasterEggClick}
            className="titlebar-no-drag group flex items-center gap-2 rounded-lg px-1.5 py-0.5 text-left transition hover:bg-white/[0.04]"
            title={pick('早点睡觉 · AI 负责卷，人负责睡', 'Zaodian · AI grinds, humans sleep')}
          >
            <Moon key={eggClicks} className="night-logo h-4 w-4 text-[#7aa2f7] transition group-hover:rotate-[-10deg] group-hover:text-[#9cbcff]" data-tapped={eggClicks > 0 || undefined} />
            <span className="text-xs font-semibold tracking-wider text-slate-200">
              {pick('早点睡觉', 'Zaodian · Sleep Early')}
            </span>
          </button>
          <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-400">
            V1.2.1 · Windows
          </span>
          {eggClicks >= 2 && (
            <span key={eggClicks} className="night-signal inline-flex items-center gap-2 rounded-full border border-[#7aa2f7]/30 bg-[#7aa2f7]/10 px-2 py-0.5 text-[10px] text-[#a9c4ff]">
              大睡信号 {eggClicks}/5
              {night.enabled && <span className="night-bars" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => <i key={i} data-on={i <= eggClicks || undefined} />)}
              </span>}
            </span>
          )}
          {session.isSimulation && (
            <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] text-indigo-300">
              {pick('演练模式运行中', 'Drill Mode Active')}
            </span>
          )}
        </div>
        <div className="titlebar-no-drag flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleLanguage()}
            title={pick('切换界面语言（简体中文 / English）', 'Switch language (中文 / English)')}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300 transition hover:border-[#7aa2f7]/40 hover:bg-[#7aa2f7]/12 hover:text-[#a9c4ff]"
          >
            <Globe className="h-3 w-3 text-[#7aa2f7]" />
            <span>{isEn ? '中文' : 'EN'}</span>
          </button>
          {session.isSimulation && (
            <button
              type="button"
              onClick={() => void window.zaodianApi.stopSimulation()}
              className="rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[11px] text-indigo-200 transition hover:bg-indigo-500/25"
            >
              {pick('退出演练', 'Exit Drill')}
            </button>
          )}
        </div>
      </header>

      <div inert={showGreatSleepEgg} className="flex min-h-0 flex-1">
        {/* Left Navigation Rail */}
        <aside className="flex w-52 shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#0d1017] p-3">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-[#7aa2f7]/12 text-[#a9c4ff]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.id === 'inspirations' &&
                    inspirations.length + journalList.length > 0 && (
                      <span className="tabular-nums ml-auto text-[10px] text-slate-500">
                        {inspirations.length + journalList.length}
                      </span>
                    )}
                </button>
              );
            })}
          </nav>

          {/* Bottom Consecutive Late-Night Status Pill */}
          <div className="space-y-2.5 border-t border-white/[0.06] pt-3">
            {stats.currentLateNightStreak >= 1 ? (
              <div
                className={`rounded-xl border p-3 ${
                  stats.currentLateNightStreak >= 2
                    ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                    : 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <Flame className="h-3.5 w-3.5" />
                  {pick(
                    `连续熬夜 ${stats.currentLateNightStreak} 晚`,
                    `Late-night streak: ${stats.currentLateNightStreak}d`,
                  )}
                </div>
                <p className="mt-1 text-[11px] opacity-80">
                  {stats.currentLateNightStreak >= 2
                    ? pick(
                        '高危：已达连熬红线，今晚务必执行冷却期！',
                        'High risk: consecutive late nights. Honor tonight’s cooling period!',
                      )
                    : pick(
                        '今晚守住底线，别拿健康去追模型迭代速度。',
                        'Hold the line tonight—don’t trade your health for model release speed.',
                      )}
                </p>
              </div>
            ) : stats.currentEarlyStreak === 0 && stats.weeklyMissedNights > 0 ? (
              <div className="rounded-xl border border-slate-500/30 bg-slate-800/40 p-3 text-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                  {pick(
                    `近 7 天未打卡 ${stats.weeklyMissedNights} 晚`,
                    `${stats.weeklyMissedNights} missed night(s) in 7d`,
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {pick(
                    '连早睡已中断；如没开电脑可去睡眠账本诚实补录。',
                    'Streak paused; backfill honestly in Sleep Ledger if your PC was off.',
                  )}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-emerald-200">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <Sparkles className="h-3.5 w-3.5" />
                  {pick(
                    `连续早睡 ${stats.currentEarlyStreak} 晚`,
                    `Early-sleep streak: ${stats.currentEarlyStreak}d`,
                  )}
                </div>
                <p className="mt-1 text-[11px] text-emerald-200/70">
                  {pick(
                    'AI 负责卷，人负责睡——把好身体留给更强的模型。',
                    'AI grinds, humans sleep—save a healthier you for stronger models.',
                  )}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main key={tab} className="night-content min-w-0 flex-1 overflow-y-auto p-6">
          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && (
            <div className="mx-auto max-w-4xl space-y-5">
              {/* Morning Settlement Banner */}
              {(state.lastSettledRecord || session.phase === 'MORNING_SETTLEMENT') && (
                <div className="rounded-2xl border border-[#7aa2f7]/30 bg-gradient-to-r from-[#131a2a] to-[#121620] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          {pick(
                            `早安 · 昨晚睡眠结算（${state.lastSettledRecord?.nightKey}）`,
                            `Good Morning · Sleep Settlement (${state.lastSettledRecord?.nightKey})`,
                          )}
                        </span>
                        {state.lastSettledRecord && (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                              TIER_META[state.lastSettledRecord.settlementTier].badgeClass
                            }`}
                          >
                            {getTierLabel(state.lastSettledRecord.settlementTier, lang)}
                          </span>
                        )}
                        {state.lastSettledRecord?.manualAdjusted &&
                          state.lastSettledRecord.systemOriginalTier && (
                            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
                              {pick(
                                `已诚实修正（系统原判：${getTierLabel(state.lastSettledRecord.systemOriginalTier, lang)}）`,
                                `Adjusted honestly (Original: ${getTierLabel(state.lastSettledRecord.systemOriginalTier, lang)})`,
                              )}
                            </span>
                          )}
                      </div>
                      {state.lastSettledRecord && (
                        <p className="mt-1.5 text-xs text-slate-300">
                          {isEn ? (
                            <>
                              Overnight idle{' '}
                              <strong className="tabular-nums text-white">
                                {(state.lastSettledRecord.idleDurationMinutes / 60).toFixed(1)} hrs
                              </strong>
                              , snoozes{' '}
                              <strong className="tabular-nums text-white">
                                {state.lastSettledRecord.snoozeCount}
                              </strong>{' '}
                              ({state.lastSettledRecord.overdraftMinutes}m overdraft).
                              {settings.audio.autoRestoreVolumeOnWake &&
                                ' System volume restored.'}
                            </>
                          ) : (
                            <>
                              夜间静置{' '}
                              <strong className="tabular-nums text-white">
                                {(state.lastSettledRecord.idleDurationMinutes / 60).toFixed(1)} 小时
                              </strong>
                              ，贪睡{' '}
                              <strong className="tabular-nums text-white">
                                {state.lastSettledRecord.snoozeCount} 次
                              </strong>
                              （透支 {state.lastSettledRecord.overdraftMinutes} 分钟）。
                              {settings.audio.autoRestoreVolumeOnWake &&
                                ' 系统音量已按偏好恢复。'}
                            </>
                          )}
                        </p>
                      )}
                      {state.lastSettledRecord?.manualNote && (
                        <p className="mt-1 text-xs text-rose-200/85">
                          {pick('真实备注：', 'Note: ')}
                          {state.lastSettledRecord.manualNote}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {state.lastSettledRecord &&
                        (state.lastSettledRecord.settlementTier === 'perfect' ||
                          state.lastSettledRecord.settlementTier === 'recovered') && (
                          <button
                            type="button"
                            onClick={() => {
                              setBannerAdjustOpen((v) => !v);
                              setBannerNotice(null);
                            }}
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:border-rose-400/35 hover:bg-rose-500/10 hover:text-rose-200"
                          >
                            {pick('实际没早睡？如实修正', 'Stayed up late? Adjust')}
                          </button>
                        )}
                      {state.lastSettledRecord?.manualAdjusted &&
                        state.lastSettledRecord.systemOriginalTier && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!state.lastSettledRecord) return;
                              const res = await window.zaodianApi.adjustNightRecord(
                                state.lastSettledRecord.nightKey,
                                { tier: 'restore_original' },
                              );
                              setBannerNotice(
                                res.ok
                                  ? pick('已撤销修正，恢复系统原判。', 'Restored original verdict.')
                                  : res.reason ?? pick('操作失败', 'Action failed'),
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                            {pick('撤销修正', 'Undo')}
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => {
                          setBannerAdjustOpen(false);
                          setBannerNotice(null);
                          void window.zaodianApi.dismissMorningSettlement();
                        }}
                        className="rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                      >
                        {pick('收入账本', 'Archive')}
                      </button>
                    </div>
                  </div>

                  {/* Inline honest downgrade drawer inside morning banner */}
                  {bannerAdjustOpen &&
                    state.lastSettledRecord &&
                    (state.lastSettledRecord.settlementTier === 'perfect' ||
                      state.lastSettledRecord.settlementTier === 'recovered') && (
                      <div className="mt-4 space-y-2.5 rounded-xl border border-rose-400/20 bg-[#0b0d12]/80 p-3.5">
                        <div className="text-xs text-slate-300">
                          {pick(
                            '关电脑后其实没早睡？诚实降级为「熬夜透支」后，连早睡和熬夜统计会立即同步更新（仅支持恢复系统原判，防自我洗白）。',
                            'Turned off your PC on time, but still stayed up late? Downgrading to Late Night updates streaks immediately (undo only restores the original verdict).',
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {downgradeReasons.map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => setBannerReason(reason)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                                bannerReason === reason
                                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
                              }`}
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={bannerReason}
                            onChange={(e) => setBannerReason(e.target.value)}
                            placeholder={pick(
                              '可选：写下真实原因（例如：关机后躺床上刷手机到 1 点）',
                              'Optional reason (e.g. scrolled phone in bed until 1 AM)',
                            )}
                            className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-[#121620] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-rose-400/40"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (!state.lastSettledRecord) return;
                              const res = await window.zaodianApi.adjustNightRecord(
                                state.lastSettledRecord.nightKey,
                                { tier: 'overdraft', note: bannerReason },
                              );
                              if (res.ok) {
                                setBannerAdjustOpen(false);
                                setBannerReason('');
                                setBannerNotice(
                                  pick(
                                    '已如实修正为「熬夜透支」，账本与连击已更新。',
                                    'Downgraded to Late Night. Ledger & streaks updated.',
                                  ),
                                );
                              } else {
                                setBannerNotice(res.reason ?? pick('修正失败', 'Failed'));
                              }
                            }}
                            className="rounded-lg bg-rose-500/85 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-rose-500"
                          >
                            {pick('确认记为熬夜', 'Mark as Late Night')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBannerAdjustOpen(false)}
                            className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                          >
                            {pick('取消', 'Cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  {bannerNotice && (
                    <p className="mt-2.5 text-xs text-amber-200">{bannerNotice}</p>
                  )}
                </div>
              )}

              {/* Hero Tonight Countdown Card */}
              <section data-night-hero={night.enabled || undefined} className="rounded-3xl border border-white/[0.08] bg-[#121620] p-6">
                <div className="night-summary flex flex-wrap items-start justify-between gap-4">
                  {night.enabled && (
                    <div className="night-window">
                      <NightRoom interactive={night.animated} paused={!!cover || showGreatSleepEgg} />
                      <button type="button" className="night-expand" aria-label="重看封面" title="重看封面" onClick={() => setCover('replay')}>
                        <Expand size={14} />
                      </button>
                    </div>
                  )}
                  <div className="night-times">
                    <div className="night-plan flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>
                        {pick(
                          `今晚作息（${schedule.isWeekend ? '周末夜' : '工作日夜'}${schedule.isOverridden ? ' · 临时调整' : ''}）`,
                          `Tonight (${schedule.isWeekend ? 'Weekend' : 'Weekday'}${schedule.isOverridden ? ' · Override' : ''})`,
                        )}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {pick(`目标入睡 ${bedtimeStr}`, `Target Bedtime ${bedtimeStr}`)}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {pick(`缓冲 ${settings.bufferMinutes} 分钟`, `Buffer ${settings.bufferMinutes}m`)}
                      </span>
                    </div>

                    <div className="night-digits mt-3 flex items-start gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {pick('倒推关电脑时间', 'PC Shutdown Time')}
                        </div>
                        <div className="tabular-nums mt-0.5 text-4xl font-semibold tracking-tight text-slate-100">
                          {shutdownStr}
                        </div>
                      </div>
                      <div className="mt-3 h-10 w-px self-center bg-white/10" />
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {pick('距离锁屏冷静期还有', 'Cooling Lock Starts In')}
                        </div>
                        <div className="tabular-nums mt-0.5 text-3xl font-light text-[#7aa2f7]">
                          {formatDurationMs(msUntilShutdown)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const needsDaytimeConfirm =
                        !session.isSimulation && msUntilShutdown > 60 * 60_000;
                      if (needsDaytimeConfirm && !confirmDaytimeSleepNow) {
                        setConfirmDaytimeSleepNow(true);
                        if (sleepConfirmTimerRef.current !== null) {
                          window.clearTimeout(sleepConfirmTimerRef.current);
                        }
                        sleepConfirmTimerRef.current = window.setTimeout(() => {
                          setConfirmDaytimeSleepNow(false);
                          sleepConfirmTimerRef.current = null;
                        }, 4000);
                        return;
                      }
                      setConfirmDaytimeSleepNow(false);
                      if (sleepConfirmTimerRef.current !== null) {
                        window.clearTimeout(sleepConfirmTimerRef.current);
                        sleepConfirmTimerRef.current = null;
                      }
                      void window.zaodianApi.sleepNow();
                    }}
                    className={`night-sleep inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs font-semibold transition ${
                      confirmDaytimeSleepNow
                        ? 'border border-amber-300/60 bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-[#7aa2f7] text-slate-950 hover:bg-[#91b4ff]'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
                    {confirmDaytimeSleepNow
                      ? pick('确认白天立刻全屏锁屏？（再点确认）', 'Confirm daytime full-screen lock? (Click again)')
                      : pick('现在就睡（进入 5 分钟冷静期）', 'Sleep Now (5m Cooling)')}
                  </button>
                </div>

                {/* One-time Tonight Override Strip */}
                <div className="night-override mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {state.canModifyTonight
                        ? pick(
                            '今晚一次性临时调整目标入睡时间（进入 30 分钟预警前有效）：',
                            'One-time bedtime override for tonight (locked 30m before shutdown):',
                          )
                        : pick(
                            '已进入睡前 30 分钟着陆窗口，今晚时间表已锁定',
                            'Inside 30m landing window — tonight’s schedule is locked',
                          )}
                    </span>
                  </div>
                  {state.canModifyTonight && (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={overrideInput}
                        onChange={(e) => setOverrideInput(e.target.value)}
                        className="rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-[#7aa2f7]/50"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const parsed = parseTimeInput(overrideInput);
                          if (!parsed) return;
                          const res = await window.zaodianApi.setTonightOverride(
                            parsed.hour,
                            parsed.minute,
                          );
                          setOverrideMsg(
                            res.ok
                              ? pick('已仅对今晚生效', 'Applied for tonight only')
                              : res.reason ?? pick('修改失败', 'Update failed'),
                          );
                          setTimeout(() => setOverrideMsg(null), 2500);
                        }}
                        className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                      >
                        {pick('应用今晚', 'Apply Tonight')}
                      </button>
                      {schedule.isOverridden && (
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.clearTonightOverride()}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {pick('还原', 'Reset')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {overrideMsg && (
                  <p className="mt-2 text-xs text-[#7aa2f7]">{overrideMsg}</p>
                )}
              </section>

              {/* Daytime Mid-Session Rhythm Card (Short Eye/Water + Long Stretch) */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Eye className="h-4 w-4 text-[#73daca]" />
                      <h2 className="text-sm font-medium text-slate-100">
                        {pick(
                          '白天中场休整 · 护眼 / 起身 / 喝水',
                          'Daytime Breaks · Eyes / Stretch / Water',
                        )}
                      </h2>
                      {!settings.daytime.enabled ? (
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
                          {pick('已关闭', 'Off')}
                        </span>
                      ) : state.daytime.phase === 'PAUSED_DND' ? (
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/12 px-2 py-0.5 text-[10px] text-amber-200">
                          {pick(
                            `免打扰中 · 剩余 ${state.daytimeSummary.dndRemainingMinutes ?? 0}m`,
                            `DND · ${state.daytimeSummary.dndRemainingMinutes ?? 0}m left`,
                          )}
                        </span>
                      ) : state.daytime.phase === 'PAUSED_NIGHT' ? (
                        <span className="rounded-full border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-2 py-0.5 text-[10px] text-[#a9c4ff]">
                          {pick('已自动让位于夜间早睡流程', 'Paused for night sleep routine')}
                        </span>
                      ) : (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${
                            state.daytimeSummary.nextBreakKind === 'long'
                              ? 'border-[#73daca]/35 bg-[#73daca]/12 text-[#73daca]'
                              : 'border-[#7aa2f7]/30 bg-[#7aa2f7]/12 text-[#a9c4ff]'
                          }`}
                        >
                          {state.daytimeSummary.nextBreakKind === 'long'
                            ? pick(
                                `下一轮：长休息（${Math.round(settings.daytime.longBreakDurationSec / 60)}m 彻底放松）`,
                                `Next: Long Break (${Math.round(settings.daytime.longBreakDurationSec / 60)}m full reset)`,
                              )
                            : pick(
                                `下一轮：短休息（${settings.daytime.breakDurationSec}s 不打断心流）`,
                                `Next: Short Break (${settings.daytime.breakDurationSec}s flow-safe)`,
                              )}
                        </span>
                      )}
                    </div>

                    {/* Cycle progress dots + countdown */}
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {pick('距下次休整', 'Next Break In')}
                        </div>
                        <div className="tabular-nums mt-0.5 text-2xl font-light text-slate-100">
                          {settings.daytime.enabled &&
                          state.daytime.phase !== 'PAUSED_DND' &&
                          state.daytime.phase !== 'PAUSED_NIGHT'
                            ? `${String(Math.floor(state.daytimeSummary.remainingWorkSec / 60)).padStart(2, '0')}:${String(state.daytimeSummary.remainingWorkSec % 60).padStart(2, '0')}`
                            : '--:--'}
                        </div>
                      </div>
                      <div className="h-8 w-px bg-white/10" />
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {pick('当前连续用屏', 'Continuous Screen')}
                        </div>
                        <div
                          className={`tabular-nums mt-0.5 text-xl font-medium ${
                            state.daytimeSummary.continuousSittingMinutes >= 90
                              ? 'text-amber-300'
                              : 'text-slate-200'
                          }`}
                        >
                          {pick(
                            `${state.daytimeSummary.continuousSittingMinutes} 分钟`,
                            `${state.daytimeSummary.continuousSittingMinutes} min`,
                          )}
                        </div>
                      </div>
                      {settings.daytime.enableLongBreak && (
                        <>
                          <div className="h-8 w-px bg-white/10" />
                          <div>
                            <div className="text-[11px] text-slate-500">
                              {pick(
                                `循环节律（第 ${state.daytimeSummary.roundInCycle}/${state.daytimeSummary.longBreakEveryRounds} 轮）`,
                                `Rhythm (Round ${state.daytimeSummary.roundInCycle}/${state.daytimeSummary.longBreakEveryRounds})`,
                              )}
                            </div>
                            <div className="mt-1.5 flex items-center gap-1">
                              {Array.from({
                                length: state.daytimeSummary.longBreakEveryRounds,
                              }).map((_, idx) => {
                                const roundNum = idx + 1;
                                const isLongDot =
                                  roundNum === state.daytimeSummary.longBreakEveryRounds;
                                const isCurrent =
                                  roundNum === state.daytimeSummary.roundInCycle;
                                const isDone =
                                  roundNum < state.daytimeSummary.roundInCycle;
                                return (
                                  <React.Fragment key={roundNum}>
                                    {idx > 0 && (
                                      <span className="text-[10px] text-slate-600">→</span>
                                    )}
                                    <span
                                      title={
                                        isLongDot
                                          ? pick(
                                              `第 ${roundNum} 轮：长休息（起身彻底放松）`,
                                              `Round ${roundNum}: Long Break (stretch & walk)`,
                                            )
                                          : pick(
                                              `第 ${roundNum} 轮：短休息（远眺护眼+喝水）`,
                                              `Round ${roundNum}: Short Break (eyes + water)`,
                                            )
                                      }
                                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] transition ${
                                        isCurrent
                                          ? isLongDot
                                            ? 'border border-[#73daca]/55 bg-[#73daca]/20 text-[#73daca]'
                                            : 'border border-[#7aa2f7]/55 bg-[#7aa2f7]/20 text-[#a9c4ff]'
                                          : isDone
                                            ? 'bg-emerald-400/12 text-emerald-300'
                                            : 'bg-white/[0.04] text-slate-500'
                                      }`}
                                    >
                                      {isDone ? (
                                        <Check className="h-2.5 w-2.5" />
                                      ) : (
                                        <span className="tabular-nums opacity-70">{roundNum}</span>
                                      )}
                                      <span>
                                        {isLongDot ? pick('长休', 'Long') : pick('短休', 'Short')}
                                      </span>
                                    </span>
                                  </React.Fragment>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Today's hydration + breaks mini panel */}
                  <div className="flex flex-wrap items-center gap-3">
                    {settings.daytime.enableHydration && (
                      <div className="rounded-xl border border-sky-400/20 bg-sky-400/[0.06] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-[11px] text-sky-300">
                            <Droplets className="h-3.5 w-3.5" />
                            {pick('今日饮水', 'Water Today')}
                          </span>
                          <span className="tabular-nums text-xs font-semibold text-sky-200">
                            {state.daytime.today.waterCups} / {settings.daytime.dailyWaterTargetCups}{' '}
                            {pick('杯', 'cups')}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void window.zaodianApi.addWaterCup(-1)}
                            disabled={state.daytime.today.waterCups <= 0}
                            className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-[#0b0d12] text-slate-400 hover:text-white disabled:opacity-35"
                            title={pick('撤销一杯', 'Undo cup')}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void window.zaodianApi.addWaterCup(1)}
                            className="inline-flex h-6 items-center gap-1 rounded-lg bg-sky-400/20 px-2.5 text-[11px] font-medium text-sky-200 transition hover:bg-sky-400/30"
                          >
                            <Plus className="h-3 w-3" />
                            {pick('喝了一杯', '+1 Cup')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-white/[0.07] bg-[#0b0d12] px-3.5 py-2.5 text-[11px] text-slate-400 space-y-0.5">
                      <div>
                        {pick('今日累计用屏 ', 'Total screen today ')}
                        <strong className="tabular-nums text-slate-100">
                          {state.daytime.today.totalActiveMinutes >= 60
                            ? `${Math.floor(state.daytime.today.totalActiveMinutes / 60)}h ${state.daytime.today.totalActiveMinutes % 60}m`
                            : pick(
                                `${state.daytime.today.totalActiveMinutes} 分钟`,
                                `${state.daytime.today.totalActiveMinutes}m`,
                              )}
                        </strong>
                      </div>
                      <div>
                        {pick('今日休整 ', 'Breaks ')}
                        <strong className="tabular-nums text-slate-100">
                          {state.daytime.today.completedShortBreaks}
                        </strong>{' '}
                        {pick('短', 'S')} /{' '}
                        <strong className="tabular-nums text-[#73daca]">
                          {state.daytime.today.completedLongBreaks}
                        </strong>{' '}
                        {pick('长', 'L')}
                        {(state.daytime.today.skippedBreaks ?? 0) > 0 && (
                          <span className="ml-1.5 text-amber-300/90">
                            · {pick('未休', 'Skipped')} {state.daytime.today.skippedBreaks}
                          </span>
                        )}
                      </div>
                      <div>
                        {pick(
                          `离开 ≥${settings.daytime.idleResetMinutes}m 清零 `,
                          `Idle ≥${settings.daytime.idleResetMinutes}m resets `,
                        )}
                        <strong className="tabular-nums text-slate-200">
                          {state.daytime.today.naturalIdleResets}
                        </strong>
                        {pick(' 次', '')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action strip: Rest now / Focus DND */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] pt-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.startDaytimeRest('short')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7]/18 px-3 py-1.5 font-medium text-[#a9c4ff] transition hover:bg-[#7aa2f7]/28"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {pick(
                        `短休 ${settings.daytime.breakDurationSec}s`,
                        `Short ${settings.daytime.breakDurationSec}s`,
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.startDaytimeRest('long')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#73daca]/15 px-3 py-1.5 font-medium text-[#73daca] transition hover:bg-[#73daca]/25"
                    >
                      <Coffee className="h-3.5 w-3.5" />
                      {pick(
                        `长休 ${Math.round(settings.daytime.longBreakDurationSec / 60)}m`,
                        `Long ${Math.round(settings.daytime.longBreakDurationSec / 60)}m`,
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-slate-500">{pick('免打扰：', 'DND: ')}</span>
                    {state.daytime.phase === 'PAUSED_DND' ? (
                      <button
                        type="button"
                        onClick={() => void window.zaodianApi.setDaytimeDnd(null)}
                        className="rounded-lg border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-amber-200 hover:bg-amber-400/25"
                      >
                        {pick('恢复提醒', 'Resume')}
                      </button>
                    ) : (
                      <>
                        {[
                          [30, '30m'],
                          [60, '1h'],
                          ['today', pick('今日', 'Today')],
                        ].map(([preset, label]) => (
                          <button
                            key={String(preset)}
                            type="button"
                            onClick={() =>
                              void window.zaodianApi.setDaytimeDnd(
                                preset as number | 'today',
                              )
                            }
                            className="rounded-lg border border-white/10 bg-[#0b0d12] px-2 py-1 text-slate-300 hover:border-white/20 hover:text-white"
                          >
                            {label}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* Two-column row: System Volume Sync + Quick Tired-Self Quote */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Bidirectional System Volume Card */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Volume2 className="h-4 w-4 text-[#7aa2f7]" />
                      <h2 className="text-sm font-medium text-slate-100">
                        {pick('系统音量与睡眠静音', 'System Audio & Sleep Mute')}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        sharedBreathingAudio.togglePreview(activeTrackId, settings.audio, lang)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                        previewTrackId === activeTrackId
                          ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                          : 'border-white/10 text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {previewTrackId === activeTrackId ? (
                        <>
                          <Square className="h-3 w-3" />
                          {pick('停止试听', 'Stop Preview')}
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3" />
                          {pick('试听引导音频', 'Preview Track')}
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-4">
                    <SystemVolumeControl
                      volume={volume}
                      label={pick('实时同步 Windows 系统主音量', 'Synced with Windows master volume')}
                    />
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      {pick('冷静期音频：', 'Cooling Track: ')}
                      <strong className="text-slate-200">
                        {activeTrackId === 'custom'
                          ? settings.audio.customAudioLabel ?? pick('自定义音频', 'Custom Audio')
                          : getCoolingTrackMetaLocalized(activeTrackId, lang).label}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      {pick('冷静期自动音量：', 'Cooling Auto Vol: ')}
                      <strong className="text-slate-200">
                        {settings.audio.autoSetCoolingVolume
                          ? `${settings.audio.coolingVolumePercent}%`
                          : pick('关闭', 'Off')}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      {pick('入睡自动静音：', 'Auto-Mute on Sleep: ')}
                      <strong className="text-slate-200">
                        {settings.audio.autoMuteOnSleep ? pick('开启', 'On') : pick('关闭', 'Off')}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      {pick('次日恢复音量：', 'Restore on Wake: ')}
                      <strong className="text-slate-200">
                        {settings.audio.autoRestoreVolumeOnWake
                          ? pick('开启', 'On')
                          : pick('关闭', 'Off')}
                      </strong>
                    </span>
                  </div>
                </section>

                {/* Quick Tired-Self Quote Card */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-300" />
                    <h2 className="text-sm font-medium text-slate-100">
                      {pick(
                        '此刻很累或刚病好？给上头的自己留句拷问',
                        'Exhausted right now? Leave a note for late-night you',
                      )}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {pick(
                      '最管用的刹车来自疲惫时的真实体会。这里写下的句子会在深夜拷问页顶部高亮展示。',
                      'Your best brake comes from real fatigue. Quotes added here appear highlighted on the late-night interrogation banner.',
                    )}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={tiredQuote}
                      onChange={(e) => setTiredQuote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveTiredQuote();
                      }}
                      placeholder={pick(
                        '例如：头晕嗓子疼的感觉真的太难受了，别再连熬了！',
                        'e.g. Sore throat & brain fog feel awful—never chain late nights again!',
                      )}
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400/50"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveTiredQuote()}
                      disabled={!tiredQuote.trim()}
                      className="rounded-xl bg-amber-400/90 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
                    >
                      {pick('存入高危题库', 'Save Quote')}
                    </button>
                  </div>
                  {tiredSaved && (
                    <p className="mt-2 text-xs text-emerald-300">
                      {pick(
                        '已记入高冲击题库，下次半夜试图解锁时会优先提示给你。',
                        'Saved to high-impact bank—will appear first next time you try to unlock late.',
                      )}
                    </p>
                  )}
                </section>
              </div>

              {/* Collapsible Daytime Simulation / Drill Mode Strip (collapsed by default to keep Overview clean) */}
              <section className="rounded-2xl border border-white/[0.06] bg-[#0f131b]">
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSimDrawerOpen((v) => !v)}
                    className="flex flex-1 items-center gap-2 text-left text-xs text-slate-400 transition hover:text-slate-200"
                  >
                    <Play className="h-3.5 w-3.5 text-indigo-300/80" />
                    <span className="font-medium text-slate-300">
                      {pick('演练与浮窗预览', 'Drill Mode & Overlay Previews')}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {pick(
                        '1:1 体验夜间锁屏与白天浮窗 · 不污染真实账本',
                        'Test night lock & daytime popups 1:1 without affecting real stats',
                      )}
                    </span>
                    <ChevronDown
                      className={`ml-auto h-3.5 w-3.5 text-slate-500 transition-transform ${
                        simDrawerOpen || session.isSimulation ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {session.isSimulation && (
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.stopSimulation()}
                      className="rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-1 text-[11px] text-indigo-200 hover:bg-indigo-500/30"
                    >
                      {pick('退出演练', 'Exit Drill')}
                    </button>
                  )}
                </div>

                {(simDrawerOpen || session.isSimulation) && (
                  <div className="border-t border-white/[0.06] px-4 pb-4 pt-3 space-y-3">
                    <div>
                      <div className="text-[11px] text-slate-500">
                        {pick('夜间早睡流程演练', 'Night Lock Flow Drills')}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {simTargets.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => void window.zaodianApi.startSimulation(item.id)}
                            className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-indigo-400/40 hover:bg-indigo-500/15 hover:text-indigo-200"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-white/[0.05] pt-2.5">
                      <div className="text-[11px] text-slate-500">
                        {pick('白天休整浮窗预览', 'Daytime Break Overlays')}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.previewDaytimePrompt('short')}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-[#7aa2f7]/40 hover:bg-[#7aa2f7]/15"
                        >
                          {pick('预览短休浮窗', 'Preview Short Break')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.previewDaytimePrompt('long')}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-[#73daca]/40 hover:bg-[#73daca]/15"
                        >
                          {pick('预览长休浮窗', 'Preview Long Break')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: SLEEP LEDGER */}
          {tab === 'ledger' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">{pick('当前连续早睡', 'Early Streak')}</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-emerald-300">
                    {stats.currentEarlyStreak}{' '}
                    <span className="text-xs font-normal text-slate-500">{pick('晚', 'd')}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">{pick('连续熬夜警告', 'Late Streak')}</div>
                  <div
                    className={`tabular-nums mt-2 text-2xl font-semibold ${
                      stats.currentLateNightStreak >= 2
                        ? 'text-rose-400'
                        : stats.currentLateNightStreak === 1
                          ? 'text-amber-300'
                          : 'text-slate-200'
                    }`}
                  >
                    {stats.currentLateNightStreak}{' '}
                    <span className="text-xs font-normal text-slate-500">{pick('晚', 'd')}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">{pick('近 7 天未打卡', '7d Missed')}</div>
                  <div
                    className={`tabular-nums mt-2 text-2xl font-semibold ${
                      stats.weeklyMissedNights > 0 ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {stats.weeklyMissedNights}{' '}
                    <span className="text-xs font-normal text-slate-500">{pick('晚', 'd')}</span>
                  </div>
                  <div className="tabular-nums mt-1 text-[10px] text-slate-500">
                    {pick(`累计缺卡 ${stats.totalMissedNights} 晚`, `Total missed: ${stats.totalMissedNights}`)}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">{pick('近 7 天累计透支', '7d Overdraft')}</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-amber-200">
                    {stats.weeklyOverdraftMinutes}{' '}
                    <span className="text-xs font-normal text-slate-500">{pick('分钟', 'min')}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">{pick('完美早睡累计', 'Perfect Nights')}</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-[#7aa2f7]">
                    {stats.totalPerfectNights}{' '}
                    <span className="text-xs font-normal text-slate-500">{pick('晚', 'd')}</span>
                  </div>
                </div>
              </div>

              {/* Monthly Calendar Heatmap */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-slate-100">
                    {pick(
                      `月度打卡日历 · ${calYear} 年 ${calMonth + 1} 月`,
                      `Monthly Sleep Calendar · ${calYear}-${String(calMonth + 1).padStart(2, '0')}`,
                    )}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 0) {
                          setCalYear((y) => y - 1);
                          setCalMonth(11);
                        } else {
                          setCalMonth((m) => m - 1);
                        }
                      }}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 11) {
                          setCalYear((y) => y + 1);
                          setCalMonth(0);
                        } else {
                          setCalMonth((m) => m + 1);
                        }
                      }}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-2 text-center text-[11px] text-slate-500">
                  {(isEn
                    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                    : ['日', '一', '二', '三', '四', '五', '六']
                  ).map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="mt-2 grid grid-cols-7 gap-2">
                  {calendarDays.map((cell, idx) =>
                    cell.day == null ? (
                      <div key={`empty-${idx}`} className="h-11" />
                    ) : (
                      <button
                        key={cell.key}
                        type="button"
                        data-night-record={cell.record?.settlementTier}
                        style={{ animationDelay: `${(cell.day - 1) * 10}ms` }}
                        onClick={() => setSelectedDayKey(cell.key ?? null)}
                        className={`tabular-nums relative flex h-11 flex-col items-center justify-center rounded-xl border text-xs transition ${
                          cell.record
                            ? TIER_META[cell.record.settlementTier].cellClass
                            : 'border-white/[0.06] bg-[#0d1018] text-slate-400 hover:border-white/15'
                        } ${selectedDayKey === cell.key ? 'ring-2 ring-[#7aa2f7]' : ''}`}
                      >
                        {cell.key && journals?.[cell.key] && (
                          <span
                            title={pick('当日有日记', 'Has journal entry')}
                            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#7aa2f7]"
                          />
                        )}
                        <span>{cell.day}</span>
                        {cell.record && (
                          <span className="text-[9px] opacity-80">
                            {cell.record.settlementTier === 'missed'
                              ? pick('缺卡', 'Miss')
                              : cell.record.settlementTier === 'interrupted'
                                ? pick('逃生', 'Esc')
                                : cell.record.manualAdjusted
                                  ? pick('改熬', 'Adj')
                                  : cell.record.settlementTier === 'overdraft' &&
                                      cell.record.snoozeCount === 0
                                    ? pick('熬夜', 'Late')
                                    : cell.record.snoozeCount > 0
                                      ? pick(`延${cell.record.snoozeCount}`, `+${cell.record.snoozeCount}`)
                                      : pick('早睡', 'Early')}
                          </span>
                        )}
                      </button>
                    ),
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-emerald-400/50" />{' '}
                    {pick('完美早睡', 'Perfect Sleep')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-amber-400/45" />{' '}
                    {pick('贪睡 1 次及时收手', 'Stopped after 1 snooze')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-rose-500/50" />{' '}
                    {pick('熬夜', 'Late Night')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded border border-dashed border-slate-400/70 bg-slate-700/60" />{' '}
                    {pick('未打卡（当天未开软件）', 'Missed (app closed)')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#7aa2f7]" />{' '}
                    {pick('当日有日记', 'Journal written')}
                  </span>
                </div>
              </section>

              {/* Selected Day Detail & Interrogation Archive */}
              {selectedDayKey && (
                <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-medium text-slate-100">
                        {pick(`${selectedDayKey} 详情复盘`, `${selectedDayKey} Review`)}
                      </h3>
                      {selectedRecord?.manualAdjusted && selectedRecord.systemOriginalTier && (
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
                          {pick(
                            `已诚实修正 · 系统原判 ${getTierLabel(selectedRecord.systemOriginalTier, lang)}`,
                            `Adjusted · Original: ${getTierLabel(selectedRecord.systemOriginalTier, lang)}`,
                          )}
                        </span>
                      )}
                    </div>
                    {selectedRecord && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                          TIER_META[selectedRecord.settlementTier].badgeClass
                        }`}
                      >
                        {getTierLabel(selectedRecord.settlementTier, lang)}
                      </span>
                    )}
                  </div>
                  {!selectedRecord ? (
                    <p className="mt-3 text-xs text-slate-500">
                      {pick('该晚暂无睡眠打卡记录。', 'No sleep record for this night.')}
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3 text-xs text-slate-300">
                      {selectedRecord.settlementTier === 'missed' ? (
                        <p className="text-slate-400">
                          {pick(
                            '当晚未打开「早点睡觉」或未完成夜间打卡，系统已自动记为「未打卡」并中断连续早睡统计。',
                            'The app was not active for this night. Marked as Missed and paused the early-sleep streak.',
                          )}
                        </p>
                      ) : selectedRecord.manualBackfill ? (
                        <p className="text-slate-400">
                          {pick(
                            '该晚记录来自你的事后诚实补录（当晚未通过桌面端自动结算）。',
                            'Manually self-reported by you (not auto-settled by desktop monitoring).',
                          )}
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-4">
                          <span>
                            {pick(
                              `静置时长：${(selectedRecord.idleDurationMinutes / 60).toFixed(1)} 小时`,
                              `Overnight idle: ${(selectedRecord.idleDurationMinutes / 60).toFixed(1)}h`,
                            )}
                          </span>
                          <span>
                            {pick(
                              `贪睡次数：${selectedRecord.snoozeCount} 次`,
                              `Snoozes: ${selectedRecord.snoozeCount}`,
                            )}
                          </span>
                          <span>
                            {pick(
                              `透支时长：${selectedRecord.overdraftMinutes} 分钟`,
                              `Overdraft: ${selectedRecord.overdraftMinutes}m`,
                            )}
                          </span>
                        </div>
                      )}

                      {selectedRecord.manualNote && (
                        <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-3.5 py-2.5 text-xs text-amber-100/90">
                          <span className="text-amber-300/80">{pick('当晚备注：', 'Note: ')}</span>
                          {selectedRecord.manualNote}
                        </div>
                      )}

                      {/* Missed or manual backfill controls */}
                      {(selectedRecord.settlementTier === 'missed' ||
                        selectedRecord.manualBackfill) && (
                        <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-slate-400">
                              {pick('诚实补录：', 'Honest Backfill:')}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void window.zaodianApi.adjustNightRecord(
                                  selectedRecord.nightKey,
                                  { tier: 'perfect', note: ledgerNoteInput },
                                )
                              }
                              className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                                selectedRecord.settlementTier === 'perfect'
                                  ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-200'
                                  : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20'
                              }`}
                            >
                              {pick('当晚没开电脑，确实早睡了', 'PC was off, slept early')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void window.zaodianApi.adjustNightRecord(
                                  selectedRecord.nightKey,
                                  { tier: 'overdraft', note: ledgerNoteInput },
                                )
                              }
                              className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                                selectedRecord.settlementTier === 'overdraft'
                                  ? 'border-rose-400/50 bg-rose-500/25 text-rose-200'
                                  : 'border-rose-400/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                              }`}
                            >
                              {pick('当晚其实熬夜了', 'Actually stayed up late')}
                            </button>
                            {selectedRecord.manualBackfill && (
                              <button
                                type="button"
                                onClick={() =>
                                  void window.zaodianApi.adjustNightRecord(
                                    selectedRecord.nightKey,
                                    { tier: 'missed' },
                                  )
                                }
                                className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                              >
                                {pick('还原为未打卡', 'Reset to Missed')}
                              </button>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={ledgerNoteInput}
                              onChange={(e) => setLedgerNoteInput(e.target.value)}
                              placeholder={pick('可选：补充当晚情况备注…', 'Optional note for this night…')}
                              className="flex-1 rounded-lg border border-white/10 bg-[#121620] px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/40"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await window.zaodianApi.adjustNightRecord(
                                  selectedRecord.nightKey,
                                  { note: ledgerNoteInput },
                                );
                                setLedgerAdjustNotice(
                                  res.ok
                                    ? pick('已更新备注', 'Note saved')
                                    : res.reason ?? pick('保存失败', 'Save failed'),
                                );
                                setTimeout(() => setLedgerAdjustNotice(null), 2500);
                              }}
                              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/[0.08]"
                            >
                              {pick('保存备注', 'Save Note')}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Honest one-way downgrade / undo / note for machine-settled records */}
                      {selectedRecord.settlementTier !== 'missed' &&
                        !selectedRecord.manualBackfill && (
                          <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                            {selectedRecord.settlementTier === 'perfect' ||
                            selectedRecord.settlementTier === 'recovered' ? (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-400">
                                    {pick(
                                      '当晚虽按时关了电脑，但实际上因为其他事情熬夜了？',
                                      'Turned off your PC on time, but still stayed up late?',
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setLedgerDowngradeOpen((v) => !v)}
                                    className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 transition hover:bg-rose-500/20"
                                  >
                                    {ledgerDowngradeOpen
                                      ? pick('收起', 'Close')
                                      : pick('如实降级为熬夜', 'Downgrade to Late Night')}
                                  </button>
                                </div>
                                {ledgerDowngradeOpen && (
                                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                                    <div className="flex flex-wrap gap-1.5">
                                      {downgradeReasons.map((reason) => (
                                        <button
                                          key={reason}
                                          type="button"
                                          onClick={() => setLedgerNoteInput(reason)}
                                          className={`rounded-lg border px-2 py-0.5 text-[11px] transition ${
                                            ledgerNoteInput === reason
                                              ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                              : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                                          }`}
                                        >
                                          {reason}
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex gap-2">
                                      <input
                                        type="text"
                                        value={ledgerNoteInput}
                                        onChange={(e) => setLedgerNoteInput(e.target.value)}
                                        placeholder={pick(
                                          '可选：写下原因（如：睡前刷手机到 1 点）',
                                          'Optional reason (e.g. scrolled phone until 1 AM)',
                                        )}
                                        className="flex-1 rounded-lg border border-white/10 bg-[#121620] px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-rose-400/40"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const res =
                                            await window.zaodianApi.adjustNightRecord(
                                              selectedRecord.nightKey,
                                              { tier: 'overdraft', note: ledgerNoteInput },
                                            );
                                          if (res.ok) {
                                            setLedgerDowngradeOpen(false);
                                            setLedgerAdjustNotice(
                                              pick(
                                                '已如实降级为熬夜，连早睡与统计已重算。',
                                                'Downgraded to Late Night. Streaks recalculated.',
                                              ),
                                            );
                                          } else {
                                            setLedgerAdjustNotice(
                                              res.reason ?? pick('操作失败', 'Action failed'),
                                            );
                                          }
                                          setTimeout(() => setLedgerAdjustNotice(null), 3000);
                                        }}
                                        className="rounded-lg bg-rose-500/85 px-3 py-1 text-[11px] font-medium text-white hover:bg-rose-500"
                                      >
                                        {pick('确认降级', 'Confirm')}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </>
                            ) : selectedRecord.manualAdjusted &&
                              selectedRecord.systemOriginalTier ? (
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-400">
                                    {pick(
                                      `该晚已由你诚实降级为熬夜（系统原判：${getTierLabel(selectedRecord.systemOriginalTier, lang)}）。`,
                                      `Downgraded by you (Original verdict: ${getTierLabel(selectedRecord.systemOriginalTier, lang)}).`,
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await window.zaodianApi.adjustNightRecord(
                                        selectedRecord.nightKey,
                                        { tier: 'restore_original' },
                                      );
                                      if (res.ok) {
                                        setLedgerNoteInput('');
                                        setLedgerAdjustNotice(
                                          pick('已撤销修正，恢复系统原判。', 'Original verdict restored.'),
                                        );
                                      } else {
                                        setLedgerAdjustNotice(
                                          res.reason ?? pick('恢复失败', 'Restore failed'),
                                        );
                                      }
                                      setTimeout(() => setLedgerAdjustNotice(null), 3000);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/[0.08]"
                                  >
                                    <Undo2 className="h-3 w-3" />
                                    {pick('撤销修正 · 恢复系统原判', 'Undo · Restore Original')}
                                  </button>
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={ledgerNoteInput}
                                    onChange={(e) => setLedgerNoteInput(e.target.value)}
                                    placeholder={pick('修改当晚真实备注…', 'Edit note…')}
                                    className="flex-1 rounded-lg border border-white/10 bg-[#121620] px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/40"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await window.zaodianApi.adjustNightRecord(
                                        selectedRecord.nightKey,
                                        { note: ledgerNoteInput },
                                      );
                                      setLedgerAdjustNotice(
                                        res.ok
                                          ? pick('已更新备注', 'Note saved')
                                          : res.reason ?? pick('保存失败', 'Save failed'),
                                      );
                                      setTimeout(() => setLedgerAdjustNotice(null), 2500);
                                    }}
                                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/[0.08]"
                                  >
                                    {pick('保存备注', 'Save Note')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <div className="text-[11px] text-slate-500">
                                  {pick(
                                    '为防止自我洗白，系统记录的熬夜/逃生不支持改为早睡；可在此补充当晚真实原因便于复盘：',
                                    'To stay honest, system-recorded late nights cannot be upgraded to early sleep. You can add a reflection note:',
                                  )}
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={ledgerNoteInput}
                                    onChange={(e) => setLedgerNoteInput(e.target.value)}
                                    placeholder={pick(
                                      '例如：线上临时故障排查 / 玩游戏忘了时间…',
                                      'e.g. Production hotfix / lost track of time…',
                                    )}
                                    className="flex-1 rounded-lg border border-white/10 bg-[#121620] px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/40"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await window.zaodianApi.adjustNightRecord(
                                        selectedRecord.nightKey,
                                        { note: ledgerNoteInput },
                                      );
                                      setLedgerAdjustNotice(
                                        res.ok
                                          ? pick('已更新备注', 'Note saved')
                                          : res.reason ?? pick('保存失败', 'Save failed'),
                                      );
                                      setTimeout(() => setLedgerAdjustNotice(null), 2500);
                                    }}
                                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/[0.08]"
                                  >
                                    {pick('保存备注', 'Save Note')}
                                  </button>
                                </div>
                              </div>
                            )}
                            {ledgerAdjustNotice && (
                              <p className="text-[11px] text-emerald-300">{ledgerAdjustNotice}</p>
                            )}
                          </div>
                        )}

                      {selectedRecord.commitments.length > 0 && (
                        <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <div className="text-[11px] text-slate-400">
                            {pick('当晚写下的单任务承诺：', 'Single-task commitments:')}
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-200">
                            {selectedRecord.commitments.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {selectedRecord.interrogations.length > 0 && (
                        <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <div className="text-[11px] text-slate-400">
                            {pick('深夜拷问回答存档：', 'Late-night interrogation log:')}
                          </div>
                          <div className="mt-2 space-y-2.5">
                            {selectedRecord.interrogations.map((rec) =>
                              rec.answers.map((a, idx) => (
                                <div key={`${rec.id}-${idx}`} className="border-l-2 border-amber-400/40 pl-3">
                                  <div className="text-[11px] text-slate-400">
                                    {resolveQuestionText(
                                      { id: a.questionId, text: a.questionText },
                                      lang,
                                    )}
                                  </div>
                                  <div className="mt-0.5 text-slate-200">{a.answer}</div>
                                </div>
                              )),
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Daily Journal Cross-Link */}
                  <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <BookOpen className="h-3.5 w-3.5 text-[#7aa2f7]" />
                        <span>{pick('当日日记', 'Daily Journal')}</span>
                        {selectedDayJournal?.mood && (
                          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300">
                            {getJournalMoodLabel(selectedDayJournal.mood, lang)}
                          </span>
                        )}
                      </div>
                      {selectedDayJournal ? (
                        <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-xs text-slate-300">
                          {selectedDayJournal.content}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">
                          {pick(
                            '这一天还没有写日记，可以顺手记录一下状态或复盘。',
                            'No journal entry yet for this day.',
                          )}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openJournalForDay(selectedDayKey)}
                      className="shrink-0 rounded-lg border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-3 py-1.5 text-[11px] text-[#a9c4ff] transition hover:bg-[#7aa2f7]/22"
                    >
                      {selectedDayJournal
                        ? pick('查看 / 编辑日记', 'Open Journal')
                        : pick('补写当日日记', 'Write Entry')}
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 3: INSPIRATIONS & DAILY JOURNAL */}
          {tab === 'inspirations' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium text-slate-100">
                    {pick('灵感与日记', 'Notes & Daily Journal')}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {pick(
                      '碎片灵感随时投递，白天日记每日一篇；全部自动同步为本地 Markdown 文件。',
                      'Drop quick ideas anytime and write one Markdown journal per day—synced automatically to local files.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={inspirations.length === 0 && journalList.length === 0}
                    onClick={async () => {
                      setExportNotice(null);
                      const res = await window.zaodianApi.exportInspirationsMarkdown();
                      if (res.ok && res.filePath) {
                        setExportNotice(
                          pick(`已导出至：${res.filePath}`, `Exported to: ${res.filePath}`),
                        );
                        setTimeout(() => setExportNotice(null), 4000);
                      } else if (res.reason && res.reason !== '已取消导出') {
                        setExportNotice(res.reason);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-3.5 py-2 text-xs text-[#a9c4ff] transition hover:bg-[#7aa2f7]/22 disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {pick('导出全部 Markdown', 'Export All Markdown')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void (notesSubTab === 'journal'
                        ? window.zaodianApi.openJournalsFolder()
                        : window.zaodianApi.openInspirationsFolder())
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#7aa2f7]" />
                    {notesSubTab === 'journal'
                      ? pick('打开日记目录', 'Open Journals Folder')
                      : pick('打开灵感目录', 'Open Notes Folder')}
                  </button>
                </div>
              </div>

              {/* Top Segmented Switch: Inspirations vs Daily Journal */}
              <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#121620] p-1">
                <button
                  type="button"
                  onClick={() => setNotesSubTab('inspirations')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    notesSubTab === 'inspirations'
                      ? 'bg-[#7aa2f7]/18 text-[#a9c4ff]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Feather className="h-3.5 w-3.5" />
                  {pick('灵感流', 'Quick Ideas')}
                  <span className="tabular-nums text-[10px] opacity-75">
                    ({inspirations.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotesSubTab('journal')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    notesSubTab === 'journal'
                      ? 'bg-[#7aa2f7]/18 text-[#a9c4ff]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {pick('每日日记', 'Daily Journal')}
                  <span className="tabular-nums text-[10px] opacity-75">
                    ({journalList.length})
                  </span>
                </button>
              </div>

              {exportNotice && (
                <p className="text-xs text-emerald-300">{exportNotice}</p>
              )}

              {/* SUB-VIEW 1: INSPIRATIONS */}
              {notesSubTab === 'inspirations' && (
                <>
                  <div className="flex gap-2 rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                    <input
                      type="text"
                      value={newInspiration}
                      onChange={(e) => setNewInspiration(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter' && newInspiration.trim()) {
                          const res = await window.zaodianApi.addInspiration(newInspiration, 'manual');
                          if (res.ok) setNewInspiration('');
                        }
                      }}
                      placeholder={pick(
                        '随手记一条留给明天开发的新点子…',
                        'Jot down a quick idea to pick up tomorrow…',
                      )}
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/50"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newInspiration.trim()) return;
                        const res = await window.zaodianApi.addInspiration(newInspiration, 'manual');
                        if (res.ok) setNewInspiration('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {pick('记录', 'Add')}
                    </button>
                  </div>

                  {groupedInspirations.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.06] bg-[#121620] p-10 text-center text-xs text-slate-500">
                      {pick(
                        '还没有投递过灵感。今晚在 10 分钟收尾提醒或 5 分钟冷静期写下的想法会自动出现在这里。',
                        'No ideas dropped yet. Notes captured during the 10m warning or cooling lock appear here automatically.',
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {groupedInspirations.map(([nightKey, items]) => (
                        <section
                          key={nightKey}
                          className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5"
                        >
                          <div className="text-xs font-semibold text-[#7aa2f7]">{nightKey}</div>
                          <div className="mt-3 space-y-2.5">
                            {items.map((note) => {
                              const d = new Date(note.createdAt);
                              const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                              return (
                                <div
                                  key={note.id}
                                  className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                      <span className="tabular-nums">{timeStr}</span>
                                      <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-slate-400">
                                        {note.source === 'cooling_unload'
                                          ? pick('冷静期投递', 'Cooling Drop')
                                          : note.source === 'warn_10m'
                                            ? pick('10 分钟预警', '10m Warning')
                                            : pick('手动记录', 'Manual')}
                                      </span>
                                    </div>
                                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                                      {note.content}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void navigator.clipboard.writeText(note.content);
                                        setCopiedId(note.id);
                                        setTimeout(() => setCopiedId(null), 1500);
                                      }}
                                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:text-white"
                                      title={pick('复制内容', 'Copy')}
                                    >
                                      {copiedId === note.id ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void window.zaodianApi.deleteInspiration(note.id)
                                      }
                                      className="rounded-lg border border-white/10 p-1.5 text-slate-500 transition hover:border-rose-400/35 hover:text-rose-300"
                                      title={pick(
                                        '删除该条灵感（同步更新 Markdown）',
                                        'Delete note (syncs Markdown)',
                                      )}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* SUB-VIEW 2: DAILY JOURNAL */}
              {notesSubTab === 'journal' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
                  {/* Left: Date Selector & Written Journal List */}
                  <aside className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={journalDayKey}
                        onChange={(e) => {
                          if (e.target.value) switchJournalDay(e.target.value);
                        }}
                        className="tabular-nums min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-[#7aa2f7]/50"
                      />
                      <button
                        type="button"
                        onClick={() => switchJournalDay(todayCalendarKey)}
                        className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                          journalDayKey === todayCalendarKey
                            ? 'border-[#7aa2f7]/45 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                            : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {pick('今天', 'Today')}
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      {pick(`历史日记（${journalList.length} 篇）`, `Archive (${journalList.length})`)}
                    </div>

                    <div className="max-h-[380px] space-y-1.5 overflow-y-auto pr-0.5">
                      {journalList.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/[0.07] bg-[#0b0d12]/60 p-4 text-center text-[11px] text-slate-500">
                          {pick(
                            '还没有写过日记，在右侧写下今天的第一篇吧。',
                            'No journal entries yet. Start writing today’s entry on the right.',
                          )}
                        </div>
                      ) : (
                        journalList.map((entry) => {
                          const active = entry.dayKey === journalDayKey;
                          const moodOpt = JOURNAL_MOOD_OPTIONS.find((m) => m.id === entry.mood);
                          const firstLine =
                            entry.content
                              .split('\n')
                              .map((l) => l.trim())
                              .find(Boolean) ?? '';
                          return (
                            <button
                              key={entry.dayKey}
                              type="button"
                              onClick={() => switchJournalDay(entry.dayKey)}
                              className={`w-full rounded-xl border p-2.5 text-left transition ${
                                active
                                  ? 'border-[#7aa2f7]/45 bg-[#7aa2f7]/12'
                                  : 'border-white/[0.05] bg-[#0b0d12] hover:border-white/15'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`tabular-nums text-xs font-medium ${
                                    active ? 'text-[#a9c4ff]' : 'text-slate-200'
                                  }`}
                                >
                                  {entry.dayKey}
                                </span>
                                {moodOpt && (
                                  <span
                                    title={getJournalMoodLabel(moodOpt.id, lang)}
                                    className={`h-2 w-2 rounded-full ${moodOpt.dotClass}`}
                                  />
                                )}
                              </div>
                              <p className="mt-1 truncate text-[11px] text-slate-400">
                                {firstLine}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </aside>

                  {/* Right: Markdown Daily Journal Editor */}
                  <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#7aa2f7]" />
                        <h3 className="tabular-nums text-sm font-medium text-slate-100">
                          {pick(`${journalDayKey} 日记`, `Journal · ${journalDayKey}`)}
                        </h3>
                        {journalDayKey === todayCalendarKey && (
                          <span className="rounded-full border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-2 py-0.5 text-[10px] text-[#a9c4ff]">
                            {pick('今天', 'Today')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="tabular-nums text-slate-500">
                          {[...journalDraft.trim()].length} {pick('字', 'chars')}
                        </span>
                        {journalSaveState === 'saving' && (
                          <span className="text-slate-400">{pick('保存中…', 'Saving…')}</span>
                        )}
                        {journalSaveState === 'saved' && !journalDirty && (
                          <span className="text-emerald-300/90">
                            {pick('已同步本地 Markdown', 'Synced to Markdown')}
                          </span>
                        )}
                        {journalDirty && journalSaveState !== 'saving' && (
                          <span className="text-amber-300/90">
                            {pick('编辑中（自动保存）', 'Editing (auto-save)')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Optional Mood / Energy Tags */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] text-slate-500">
                        {pick('今日状态：', 'Mood / Energy:')}
                      </span>
                      {JOURNAL_MOOD_OPTIONS.map((opt) => {
                        const selected = journalMood === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setJournalMood(selected ? null : opt.id);
                              if (journalDraft.trim()) setJournalDirty(true);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                              selected
                                ? opt.pillClass
                                : 'border-white/10 bg-[#0b0d12] text-slate-400 hover:border-white/20 hover:text-slate-200'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${opt.dotClass}`} />
                            {getJournalMoodLabel(opt.id, lang)}
                          </button>
                        );
                      })}
                    </div>

                    {/* Editor Textarea */}
                    <textarea
                      value={journalDraft}
                      onChange={(e) => {
                        setJournalDraft(e.target.value);
                        setJournalDirty(true);
                        setJournalError(null);
                      }}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                          e.preventDefault();
                          void handleManualSaveJournal();
                        }
                      }}
                      rows={13}
                      placeholder={pick(
                        `记录今天完成了什么、白天精力如何、有什么值得复盘的想法……\n支持自由 Markdown 写作，停笔约 1 秒后自动保存并同步至 journals/${journalDayKey}.md。`,
                        `Write about today’s progress, energy levels, or reflections…\nMarkdown supported. Auto-saves after 1s pause to journals/${journalDayKey}.md.`,
                      )}
                      className="min-h-[300px] w-full resize-y rounded-xl border border-white/10 bg-[#0b0d12] p-4 text-xs leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/50"
                    />

                    {journalError && (
                      <p className="text-xs text-rose-300">{journalError}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-slate-500">
                        {pick(
                          `同步文件：journals/${journalDayKey}.md · Ctrl+S 快速保存`,
                          `Synced file: journals/${journalDayKey}.md · Ctrl+S to save`,
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        {journals?.[journalDayKey] && (
                          confirmDeleteJournalKey === journalDayKey ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await window.zaodianApi.deleteJournal(journalDayKey);
                                  if (res.ok) {
                                    setJournalDraft('');
                                    setJournalMood(null);
                                    setJournalDirty(false);
                                    setJournalSaveState('idle');
                                    setConfirmDeleteJournalKey(null);
                                  }
                                }}
                                className="rounded-lg bg-rose-500/85 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                              >
                                {pick('确认删除', 'Confirm Delete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteJournalKey(null)}
                                className="rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                              >
                                {pick('取消', 'Cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteJournalKey(journalDayKey)}
                              className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-400 transition hover:border-rose-400/35 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {pick('删除本篇', 'Delete')}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => void handleManualSaveJournal()}
                          disabled={!journalDraft.trim()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7] px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff] disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {pick('保存日记', 'Save Journal')}
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: QUESTION BANK */}
          {tab === 'questions' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-base font-medium text-slate-100">
                  {pick('清醒拷问题库', 'Sober Interrogation Bank')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {pick(
                    '深夜申请退出锁屏时随机抽取（避开最近刚答过的题），星标高冲击问题会优先命中。',
                    'Randomly drawn when requesting a late-night unlock (skipping recent picks). Starred high-impact prompts appear first.',
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4 space-y-3">
                <textarea
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  rows={2}
                  placeholder={pick(
                    '在清醒时写一道专治深夜上头的拷问问题…',
                    'Write a sharp question while clear-headed to wake up late-night you…',
                  )}
                  className="w-full resize-none rounded-xl border border-white/10 bg-[#0b0d12] px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/50"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <select
                      value={newQuestionCat}
                      onChange={(e) =>
                        setNewQuestionCat(e.target.value as QuestionItem['category'])
                      }
                      className="rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="impulse">{pick('创作冲动类', 'Creative Impulse')}</option>
                      <option value="health">{pick('身体透支类', 'Health Cost')}</option>
                      <option value="tomorrow">{pick('明日精力类', 'Tomorrow’s Energy')}</option>
                      <option value="self_quote">{pick('疲惫自留警句', 'Fatigue Self-Quote')}</option>
                    </select>
                    <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        checked={newQuestionHigh}
                        onChange={(e) => setNewQuestionHigh(e.target.checked)}
                        className="accent-[#7aa2f7]"
                      />
                      {pick('高冲击优先抽取', 'Prioritize high-impact')}
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setQuestionError(null);
                      const res = await window.zaodianApi.addQuestion(
                        newQuestionText,
                        newQuestionCat,
                        newQuestionHigh,
                      );
                      if (!res.ok) {
                        setQuestionError(res.reason ?? pick('添加失败', 'Failed to add'));
                      } else {
                        setNewQuestionText('');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {pick('添加至题库', 'Add Question')}
                  </button>
                </div>
                {questionError && <p className="text-xs text-rose-300">{questionError}</p>}
              </div>

              <div className="space-y-2.5">
                {questions.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-start justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#121620] p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-relaxed text-slate-200">
                        {resolveQuestionText(q, lang)}
                      </p>
                      <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500">
                        <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-slate-400">
                          {q.category === 'health'
                            ? pick('身体透支', 'Health')
                            : q.category === 'tomorrow'
                              ? pick('明日精力', 'Tomorrow')
                              : q.category === 'self_quote'
                                ? pick('自留警句', 'Self Quote')
                                : pick('创作冲动', 'Impulse')}
                        </span>
                        {q.highImpact && (
                          <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-300">
                            {pick('高冲击', 'High Impact')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void window.zaodianApi.updateQuestion(q.id, {
                            highImpact: !q.highImpact,
                          })
                        }
                        className={`rounded-lg border border-white/10 p-1.5 transition ${
                          q.highImpact
                            ? 'text-amber-300 hover:bg-amber-400/10'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                        title={pick('切换高冲击标记', 'Toggle high-impact')}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await window.zaodianApi.deleteQuestion(q.id);
                          if (!res.ok) setQuestionError(res.reason ?? pick('无法删除', 'Cannot delete'));
                        }}
                        className="rounded-lg border border-white/10 p-1.5 text-slate-500 transition hover:border-rose-400/30 hover:text-rose-300"
                        title={pick('删除题目', 'Delete question')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: SETTINGS */}
          {tab === 'settings' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <NightPreferences night={night} onReplay={() => setCover('replay')} />

              {/* 0. Interface Language */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Globe className="h-4 w-4 text-[#7aa2f7]" />
                    <div>
                      <h2 className="text-sm font-medium text-slate-100">
                        {pick('界面语言 / Language', 'Interface Language / 界面语言')}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {pick(
                          '即时切换主面板、锁屏冷静期、白天浮窗与系统托盘语言（顶栏也可一键切换）',
                          'Instantly switch main panel, lockscreen, overlays, and system tray language (also available in top bar).',
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0d12] p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleLanguage('zh-CN')}
                      className={`rounded-lg px-3.5 py-1.5 font-medium transition ${
                        !isEn
                          ? 'bg-[#7aa2f7]/20 text-[#a9c4ff]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      简体中文
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLanguage('en-US')}
                      className={`rounded-lg px-3.5 py-1.5 font-medium transition ${
                        isEn
                          ? 'bg-[#7aa2f7]/20 text-[#a9c4ff]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>
              </section>
              {/* 1. Schedule & Reverse Calculation */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#7aa2f7]" />
                  <h2 className="text-sm font-medium text-slate-100">
                    {pick('入睡时间与倒推缓冲', 'Bedtime & Shutdown Buffer')}
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5">
                    <label className="text-xs text-slate-400">
                      {pick('工作日目标入睡时间（周日–周四晚）', 'Weekday Target Bedtime (Sun–Thu)')}
                    </label>
                    <div className="mt-2 flex items-center justify-between">
                      <input
                        type="time"
                        value={formatTimeOfDay(settings.weekdayBedtime)}
                        onChange={(e) => {
                          const parsed = parseTimeInput(e.target.value);
                          if (parsed) {
                            void window.zaodianApi.updateSettings({ weekdayBedtime: parsed });
                          }
                        }}
                        className="rounded-lg border border-white/10 bg-[#121620] px-3 py-1.5 text-sm text-slate-100 outline-none"
                      />
                      <span className="tabular-nums text-xs text-[#7aa2f7]">
                        {pick('关电脑：', 'PC off: ')}
                        {weekdayShutdownPreview}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5">
                    <label className="text-xs text-slate-400">
                      {pick('周末目标入睡时间（周五、周六晚）', 'Weekend Target Bedtime (Fri–Sat)')}
                    </label>
                    <div className="mt-2 flex items-center justify-between">
                      <input
                        type="time"
                        value={formatTimeOfDay(settings.weekendBedtime)}
                        onChange={(e) => {
                          const parsed = parseTimeInput(e.target.value);
                          if (parsed) {
                            void window.zaodianApi.updateSettings({ weekendBedtime: parsed });
                          }
                        }}
                        className="rounded-lg border border-white/10 bg-[#121620] px-3 py-1.5 text-sm text-slate-100 outline-none"
                      />
                      <span className="tabular-nums text-xs text-[#7aa2f7]">
                        {pick('关电脑：', 'PC off: ')}
                        {weekendShutdownPreview}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      {pick('睡前缓冲时长（倒推关电脑时间）', 'Pre-Bed Buffer (reverse shutdown time)')}
                    </span>
                    <span className="tabular-nums text-[#7aa2f7]">
                      {isEn
                        ? `Lock ${settings.bufferMinutes}m before bedtime`
                        : `提前 ${
                            settings.bufferMinutes === 60
                              ? '1 小时（60 分钟）'
                              : settings.bufferMinutes > 60 && settings.bufferMinutes % 60 === 0
                                ? `${settings.bufferMinutes / 60} 小时（${settings.bufferMinutes} 分钟）`
                                : `${settings.bufferMinutes} 分钟`
                          }锁屏`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={120}
                    step={5}
                    value={settings.bufferMinutes}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        bufferMinutes: Number(e.target.value),
                      })
                    }
                    className="minimal-range mt-2 w-full"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[30, 45, 60, 90].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          void window.zaodianApi.updateSettings({ bufferMinutes: m })
                        }
                        className={`tabular-nums rounded-lg border px-2.5 py-1 text-[11px] transition ${
                          settings.bufferMinutes === m
                            ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                            : 'border-white/10 bg-[#0b0d12] text-slate-400 hover:border-white/20 hover:text-slate-200'
                        }`}
                      >
                        {isEn ? `${m}m` : m === 60 ? '1 小时' : `${m} 分钟`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                  {(['warn30m', 'warn10m', 'warn5m'] as const).map((key) => {
                    const labels = {
                      warn30m: pick('剩余 30 分钟轻提醒', '30m Gentle Warning'),
                      warn10m: pick('剩余 10 分钟灵感收尾弹窗', '10m Wrap-up & Drop Box'),
                      warn5m: pick('剩余 5 分钟顶栏强倒数', '5m Top Countdown Bar'),
                    };
                    return (
                      <label key={key} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.enableWarnings[key]}
                          onChange={(e) =>
                            void window.zaodianApi.updateSettings({
                              enableWarnings: {
                                ...settings.enableWarnings,
                                [key]: e.target.checked,
                              },
                            })
                          }
                          className="accent-[#7aa2f7]"
                        />
                        {labels[key]}
                      </label>
                    );
                  })}
                </div>
              </section>

              {/* 2. System Volume Sync & Sleep Auto-Mute */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-[#7aa2f7]" />
                    <h2 className="text-sm font-medium text-slate-100">
                      {pick('系统音量同步与睡眠自动静音', 'System Volume Sync & Sleep Auto-Mute')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      sharedBreathingAudio.togglePreview(activeTrackId, settings.audio)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs transition ${
                      previewTrackId === activeTrackId
                        ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                        : 'border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {previewTrackId === activeTrackId ? (
                      <>
                        <Square className="h-3 w-3" />
                        {pick('停止试听', 'Stop')}
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        {pick('试听当前音量', 'Test Audio')}
                      </>
                    )}
                  </button>
                </div>

                <SystemVolumeControl
                  volume={volume}
                  label={pick(
                    '实时调节 Windows 系统主音量（双向同步）',
                    'Adjust Windows Master Volume (two-way sync)',
                  )}
                />

                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-4">
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span className="text-slate-200">
                      {pick(
                        '进入 5 分钟冷静期时，自动取消静音并设为舒适引导音量',
                        'Unmute & set gentle guidance volume when entering cooling period',
                      )}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.audio.autoSetCoolingVolume}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          audio: { ...settings.audio, autoSetCoolingVolume: e.target.checked },
                        })
                      }
                      className="accent-[#7aa2f7]"
                    />
                  </label>

                  {settings.audio.autoSetCoolingVolume && (
                    <div className="flex items-center gap-3 pl-2">
                      <span className="text-xs text-slate-400">
                        {pick('冷静期目标音量', 'Cooling Volume')}
                      </span>
                      <input
                        type="range"
                        min={5}
                        max={80}
                        value={settings.audio.coolingVolumePercent}
                        onChange={(e) =>
                          void window.zaodianApi.updateSettings({
                            audio: {
                              ...settings.audio,
                              coolingVolumePercent: Number(e.target.value),
                            },
                          })
                        }
                        className="minimal-range flex-1"
                      />
                      <span className="tabular-nums w-10 text-right text-xs text-[#7aa2f7]">
                        {settings.audio.coolingVolumePercent}%
                      </span>
                    </div>
                  )}

                  <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                    <span className="text-slate-200">
                      {pick(
                        '冷静期结束 / 进入睡眠静置时，自动将 Windows 设为静音',
                        'Auto-mute Windows when cooling finishes / entering overnight sleep',
                      )}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.audio.autoMuteOnSleep}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          audio: { ...settings.audio, autoMuteOnSleep: e.target.checked },
                        })
                      }
                      className="accent-[#7aa2f7]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                    <span className="text-slate-200">
                      {pick(
                        '次日唤醒结算后，自动恢复进入冷静期前的原始系统音量',
                        'Restore original system volume upon next-morning settlement',
                      )}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.audio.autoRestoreVolumeOnWake}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          audio: {
                            ...settings.audio,
                            autoRestoreVolumeOnWake: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#7aa2f7]"
                    />
                  </label>
                </div>
              </section>

              {/* 3. Cooling & Breathing + Built-in Light Music / Mandarin Guidance Audio */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-5">
                <div className="flex items-center gap-2">
                  <Music className="h-4 w-4 text-[#7aa2f7]" />
                  <h2 className="text-sm font-medium text-slate-100">
                    {pick(
                      '冷静期引导音频（轻音乐 / 真人中文睡前引导）',
                      'Cooling Audio (Calm Piano / Guided Relaxation)',
                    )}
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {(
                    [
                      'mandarin_breathing',
                      'mandarin_bodyscan',
                      'piano_gymnopedie',
                      'synth_chime',
                      'custom',
                    ] as CoolingAudioTrackId[]
                  ).map((tid) => {
                    const meta = getCoolingTrackMetaLocalized(tid, lang);
                    const selected = activeTrackId === tid;
                    const isPlaying = previewTrackId === tid;
                    const isCustomEmpty =
                      tid === 'custom' && !settings.audio.customAudioFileName;
                    return (
                      <div
                        key={tid}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                          selected
                            ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/10'
                            : 'border-white/[0.07] bg-[#0b0d12] hover:border-white/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isCustomEmpty) return;
                            void window.zaodianApi.updateSettings({
                              audio: {
                                ...settings.audio,
                                coolingAudioTrack: tid,
                                enableBreathingAudio: true,
                              },
                            });
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-slate-100">
                              {tid === 'custom' && settings.audio.customAudioLabel
                                ? pick(
                                    `自定义：${settings.audio.customAudioLabel}`,
                                    `Custom: ${settings.audio.customAudioLabel}`,
                                  )
                                : meta.label}
                            </span>
                            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                              {meta.badge}
                            </span>
                            {selected && (
                              <span className="rounded-md bg-[#7aa2f7]/20 px-1.5 py-0.5 text-[10px] text-[#a9c4ff]">
                                {pick('当前使用', 'Active')}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{meta.description}</p>
                        </button>

                        <div className="flex shrink-0 items-center gap-2">
                          {tid === 'custom' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await window.zaodianApi.pickCustomAudioFile();
                                if (res.ok && res.label) {
                                  setCustomAudioNotice(
                                    pick(
                                      `已导入并切换至：${res.label}`,
                                      `Imported & selected: ${res.label}`,
                                    ),
                                  );
                                  setTimeout(() => setCustomAudioNotice(null), 3000);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                            >
                              <Upload className="h-3.5 w-3.5 text-[#7aa2f7]" />
                              {settings.audio.customAudioFileName
                                ? pick('更换文件', 'Replace')
                                : pick('选择音频文件', 'Import File')}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isCustomEmpty}
                            onClick={() =>
                              sharedBreathingAudio.togglePreview(tid, settings.audio, lang)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition disabled:opacity-35 ${
                              isPlaying
                                ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/20 text-[#c2d7ff]'
                                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white'
                            }`}
                          >
                            {isPlaying ? (
                              <>
                                <Square className="h-3 w-3" />
                                {pick('停止', 'Stop')}
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3" />
                                {pick('试听', 'Preview')}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {customAudioNotice && (
                  <p className="text-xs text-emerald-300">{customAudioNotice}</p>
                )}

                <div className="border-t border-white/[0.06] pt-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-[#7aa2f7]" />
                    <h3 className="text-xs font-medium text-slate-200">
                      {pick('呼吸环视觉节拍', 'Breathing Ring Cadence')}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(Object.keys(BREATHING_PATTERNS) as BreathingPresetId[]).map((pid) => {
                      const p = getBreathingPatternLocalized(pid, lang);
                      const selected = settings.breathingPreset === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() =>
                            void window.zaodianApi.updateSettings({ breathingPreset: pid })
                          }
                          className={`rounded-xl border p-3 text-left transition ${
                            selected
                              ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/12'
                              : 'border-white/[0.07] bg-[#0b0d12] hover:border-white/15'
                          }`}
                        >
                          <div className="text-xs font-medium text-slate-100">{p.label}</div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                            {p.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-6 pt-1 text-xs text-slate-300">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.audio.enableBreathingAudio}
                        onChange={(e) =>
                          void window.zaodianApi.updateSettings({
                            audio: { ...settings.audio, enableBreathingAudio: e.target.checked },
                          })
                        }
                        className="accent-[#7aa2f7]"
                      />
                      {pick('冷静期自动播放上述引导音频', 'Auto-play selected audio during cooling')}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.audio.enableAmbientNoise}
                        onChange={(e) =>
                          void window.zaodianApi.updateSettings({
                            audio: { ...settings.audio, enableAmbientNoise: e.target.checked },
                          })
                        }
                        className="accent-[#7aa2f7]"
                      />
                      {pick('额外叠加柔和低频白噪音（细雨感）', 'Layer subtle brown rain noise')}
                    </label>
                  </div>
                </div>
              </section>

              {/* 4. Windows Lock Strength & System */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#7aa2f7]" />
                  <h2 className="text-sm font-medium text-slate-100">
                    {pick('Windows 平衡锁护与验收', 'Windows Lock Guard & Settlement')}
                  </h2>
                </div>

                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <div>
                    <div className="text-slate-200">
                      {pick('平衡模式键盘锁护（Win32 钩子）', 'Balanced Keyboard Guard (Win32 Hook)')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {pick(
                        '锁屏时拦截 Win、Alt+Tab、Alt+Esc、Ctrl+Esc；始终放行音量键与 Ctrl+Alt+Del',
                        'Blocks Win, Alt+Tab, Alt+Esc, Ctrl+Esc while locked. Always allows media volume keys & Ctrl+Alt+Del.',
                      )}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.lockStrength.enableKeyboardHook}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        lockStrength: {
                          ...settings.lockStrength,
                          enableKeyboardHook: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#7aa2f7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-slate-200">
                    {pick('多显示器全屏同步覆盖（副屏静息锁屏）', 'Cover all connected displays during lock')}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.lockStrength.coverAllDisplays}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        lockStrength: {
                          ...settings.lockStrength,
                          coverAllDisplays: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#7aa2f7]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-slate-200">
                    {pick('睡前 30 分钟启用边缘轻度暖色滤镜', 'Subtle warm edge tint 30m before shutdown')}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.lockStrength.enableWarmTint}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        lockStrength: {
                          ...settings.lockStrength,
                          enableWarmTint: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#7aa2f7]"
                  />
                </label>

                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                  <div>
                    <div className="text-slate-200">
                      {pick('次日有效睡眠的最短静置时长', 'Minimum Idle Hours for Valid Sleep')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {pick(
                        '锁屏或休眠满此时长后，次日唤醒即结算为有效早睡',
                        'Overnight lock or sleep meeting this duration counts as valid rest.',
                      )}
                    </div>
                  </div>
                  <select
                    value={settings.minSleepHours}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        minSleepHours: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-white/10 bg-[#0b0d12] px-3 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    {[3, 4, 5, 6, 7].map((h) => (
                      <option key={h} value={h}>
                        {pick(`${h} 小时`, `${h} hrs`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3.5 text-xs">
                  <div>
                    <div className="flex items-center gap-2 text-slate-200">
                      <span>{pick('开机静默自启', 'Launch Silently at Startup')}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          settings.lockStrength.launchAtLogin
                            ? 'bg-emerald-400/15 text-emerald-300'
                            : 'bg-white/[0.05] text-slate-500'
                        }`}
                      >
                        {settings.lockStrength.launchAtLogin
                          ? pick('已开启', 'On')
                          : pick('未开启', 'Off')}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {pick(
                        '开机登录 Windows 后静默驻留托盘（不弹主窗、兼容便携版 .exe 与绿色版），防止忘记打开导致缺卡',
                        'Starts minimized in the system tray on Windows login (works for both portable & unpacked builds).',
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.lockStrength.launchAtLogin}
                    onClick={() =>
                      void window.zaodianApi.updateSettings({
                        lockStrength: {
                          ...settings.lockStrength,
                          launchAtLogin: !settings.lockStrength.launchAtLogin,
                        },
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                      settings.lockStrength.launchAtLogin
                        ? 'border-[#7aa2f7]/60 bg-[#7aa2f7]/80'
                        : 'border-white/15 bg-white/[0.08]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        settings.lockStrength.launchAtLogin ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </section>

              {/* 5. Daytime Break Rhythm (Short Eye/Water + Long Stretch) */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#73daca]" />
                    <h2 className="text-sm font-medium text-slate-100">
                      {pick(
                        '白天中场休整（短休护眼 + 长休放松 + 喝水）',
                        'Daytime Breaks (Short Eye Rest + Long Stretch + Water)',
                      )}
                    </h2>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={settings.daytime.enabled}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: { ...settings.daytime, enabled: e.target.checked },
                        })
                      }
                      className="accent-[#73daca]"
                    />
                    {pick('启用白天温和提醒', 'Enable Daytime Breaks')}
                  </label>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-400">
                  {pick(
                    '单一节律不弹窗轰炸：白天绝不强制锁屏、不设拷问，任何休整随时按 Esc 秒退；离开键鼠达到空闲阈值后自动静默清零计时，进入睡前 30 分钟预警后自动退场。',
                    'One calm rhythm with zero spam: never hard-locks during the day, Esc exits instantly, natural idle resets the timer, and pauses automatically 30m before night shutdown.',
                  )}
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('提醒间隔（每轮专注时长）', 'Reminder Interval (Focus Round)')}
                    </label>
                    <select
                      value={settings.daytime.intervalMinutes}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            intervalMinutes: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none"
                    >
                      {[20, 25, 30, 45, 60, 90].map((m) => (
                        <option key={m} value={m}>
                          {pick(`每 ${m} 分钟提醒一次`, `Every ${m} minutes`)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('短休息时长（护眼远眺 · 不打断心流）', 'Short Break Duration (Flow-Safe)')}
                    </label>
                    <select
                      value={settings.daytime.breakDurationSec}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            breakDurationSec: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none"
                    >
                      {[20, 30, 45, 60, 90].map((s) => (
                        <option key={s} value={s}>
                          {s < 60
                            ? pick(`${s} 秒`, `${s}s`)
                            : pick(`${s / 60} 分钟`, `${s / 60}m`)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('长休息周期（几次短休后彻底放松）', 'Long Break Cycle')}
                    </label>
                    <select
                      value={
                        settings.daytime.enableLongBreak
                          ? settings.daytime.longBreakEveryRounds
                          : 0
                      }
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            enableLongBreak: v > 0,
                            longBreakEveryRounds: v > 0 ? v : settings.daytime.longBreakEveryRounds,
                          },
                        });
                      }}
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none"
                    >
                      <option value={0}>{pick('关闭长休息（仅短休息）', 'Disabled (Short breaks only)')}</option>
                      <option value={2}>{pick('每 1 次短休后升级长休（每 2 轮）', 'After 1 short break (every 2 rounds)')}</option>
                      <option value={3}>{pick('每 2 次短休后升级长休（每 3 轮 · 推荐）', 'After 2 short breaks (every 3 rounds · Recommended)')}</option>
                      <option value={4}>{pick('每 3 次短休后升级长休（每 4 轮）', 'After 3 short breaks (every 4 rounds)')}</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('长休息时长（起身走动 + 拉伸 + 接水）', 'Long Break Duration (Stretch & Walk)')}
                    </label>
                    <select
                      disabled={!settings.daytime.enableLongBreak}
                      value={settings.daytime.longBreakDurationSec}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            longBreakDurationSec: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none disabled:opacity-40"
                    >
                      {[180, 300, 480, 600].map((s) => (
                        <option key={s} value={s}>
                          {pick(`${Math.round(s / 60)} 分钟`, `${Math.round(s / 60)} min`)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('休整倒计时视觉形态', 'Rest Countdown Display')}
                    </label>
                    <select
                      value={settings.daytime.displayMode}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            displayMode: e.target.value as 'overlay' | 'mini',
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none"
                    >
                      <option value="overlay">
                        {pick('柔和全屏暗夜遮罩（按 Esc 秒退）', 'Soft Fullscreen Dark Overlay (Esc to exit)')}
                      </option>
                      <option value="mini">
                        {pick('仅右下角小窗倒数（不遮挡屏幕）', 'Corner Mini-Card Only (non-blocking)')}
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">
                      {pick('自然离开自动清零阈值', 'Natural Idle Reset Threshold')}
                    </label>
                    <select
                      value={settings.daytime.idleResetMinutes}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            idleResetMinutes: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none"
                    >
                      {[3, 5, 8, 10].map((m) => (
                        <option key={m} value={m}>
                          {pick(
                            `离开键鼠 ≥ ${m} 分钟自动重置${m === 5 ? '（推荐）' : ''}`,
                            `Reset after ≥ ${m}m away${m === 5 ? ' (Recommended)' : ''}`,
                          )}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-white/[0.06] pt-3 text-xs">
                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-slate-200">
                      {pick('休整倒计时自然结束时播放极轻提示音', 'Play soft chime when break ends')}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.daytime.enableEndChime}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            enableEndChime: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#73daca]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-slate-200">
                      {pick('休整中顺带提醒喝水并记录每日杯数', 'Include hydration reminder & daily water counter')}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.daytime.enableHydration}
                      onChange={(e) =>
                        void window.zaodianApi.updateSettings({
                          daytime: {
                            ...settings.daytime,
                            enableHydration: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#73daca]"
                    />
                  </label>

                  {settings.daytime.enableHydration && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pl-1 pt-1 text-[11px] text-slate-400">
                      <div className="flex items-center gap-2">
                        <span>{pick('每日饮水目标', 'Daily Water Goal')}</span>
                        <select
                          value={settings.daytime.dailyWaterTargetCups}
                          onChange={(e) =>
                            void window.zaodianApi.updateSettings({
                              daytime: {
                                ...settings.daytime,
                                dailyWaterTargetCups: Number(e.target.value),
                              },
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1 text-xs text-slate-200 outline-none"
                        >
                          {[4, 6, 8, 10, 12].map((c) => (
                            <option key={c} value={c}>
                              {pick(`${c} 杯`, `${c} cups`)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>{pick('防起夜停催', 'Pre-Bed Cutoff')}</span>
                        <select
                          value={settings.daytime.hydrationCutoffBeforeBedMinutes}
                          onChange={(e) =>
                            void window.zaodianApi.updateSettings({
                              daytime: {
                                ...settings.daytime,
                                hydrationCutoffBeforeBedMinutes: Number(e.target.value),
                              },
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#0b0d12] px-2.5 py-1 text-xs text-slate-200 outline-none"
                        >
                          <option value={0}>{pick('不自动停催', 'Never mute')}</option>
                          <option value={60}>{pick('目标入睡前 60 分钟', '60m before bedtime')}</option>
                          <option value={90}>{pick('目标入睡前 90 分钟（推荐）', '90m before bedtime (Recommended)')}</option>
                          <option value={120}>{pick('目标入睡前 120 分钟', '120m before bedtime')}</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {cover && !locked && <NightCover replay={cover === 'replay'} onClose={dismissCover} />}

      {/* Hidden Easter Egg Modal: The Great Sleep Theory Certificate */}
      {showGreatSleepEgg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={closeGreatSleepEgg}
        >
          <div
            className="night-certificate w-full max-w-md rounded-3xl border border-[#7aa2f7]/25 bg-[#10141f] p-6 shadow-2xl"
            data-illustrated={night.enabled || undefined}
            role="dialog"
            aria-modal="true"
            aria-label="大睡理论 · 桌面端践行认证"
            onClick={(e) => e.stopPropagation()}
          >
            {night.enabled && <div className="night-seal"><NightRoom /></div>}
            <div className="relative flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-[#a9c4ff]">
                <Sparkles className="h-3 w-3" />
                THE GREAT SLEEP THEORY · 隐藏彩蛋
              </span>
              <button
                type="button"
                autoFocus
                onClick={closeGreatSleepEgg}
                className="rounded-lg p-1 text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
                title="关闭 (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="night-certificate-title relative mt-4 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#7aa2f7]/25 bg-[#7aa2f7]/12 text-[#8cb0ff]">
                <Moon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  大睡理论 · 桌面端践行认证
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  AI 负责卷，人负责睡。把更好的身体，留给更强的模型。
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/[0.06] bg-[#0b0d12] px-3.5 py-2.5">
              <span className="text-[11px] text-slate-400">当前践行评级</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${greatSleepRank.badgeClass}`}
              >
                {greatSleepRank.title}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-white/[0.06] bg-[#0b0d12] p-3 text-center">
                <div className="text-[10px] text-slate-500">已攒睡眠红利</div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#73daca]">
                  {stats.totalPerfectNights}
                  <span className="ml-0.5 text-[11px] font-normal text-slate-400">晚</span>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0b0d12] p-3 text-center">
                <div className="text-[10px] text-slate-500">早睡连击</div>
                <div className="tabular-nums mt-1 text-lg font-semibold text-[#7aa2f7]">
                  {stats.currentEarlyStreak}
                  <span className="ml-0.5 text-[11px] font-normal text-slate-400">晚</span>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0b0d12] p-3 text-center">
                <div className="text-[10px] text-slate-500">连熬风险</div>
                <div
                  className={`tabular-nums mt-1 text-lg font-semibold ${
                    stats.currentLateNightStreak > 0 ? 'text-rose-300' : 'text-slate-300'
                  }`}
                >
                  {stats.currentLateNightStreak}
                  <span className="ml-0.5 text-[11px] font-normal text-slate-400">晚</span>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>今日大睡箴言</span>
                <button
                  type="button"
                  onClick={() =>
                    setEggQuoteIdx((prev) => (prev + 1) % GREAT_SLEEP_QUOTES.length)
                  }
                  className="text-[#7aa2f7] transition hover:text-[#a9c4ff]"
                >
                  换一句
                </button>
              </div>
              <p key={eggQuoteIdx} className="night-quote mt-1.5 text-xs leading-relaxed text-slate-200">
                「{GREAT_SLEEP_QUOTES[eggQuoteIdx]}」
              </p>
            </div>

            {confirmEggSleep ? (
              <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5">
                <p className="text-[11px] leading-relaxed text-amber-200">
                  这会立即开启<strong>真实多屏全屏锁屏</strong>（含键盘拦截与 5 分钟冷静期）。如果只是想先试看效果，建议改用可随时退出的演练预览。
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEggSleep(false)}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/[0.08]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeGreatSleepEgg();
                      void window.zaodianApi.startSimulation('COOLING');
                    }}
                    className="rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-3 py-1.5 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/30"
                  >
                    改用演练预览（随时退）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeGreatSleepEgg();
                      void window.zaodianApi.sleepNow();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-300"
                  >
                    <Moon className="h-3 w-3" />
                    确认立刻锁屏
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmEggSleep(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08]"
                >
                  <Moon className="h-3.5 w-3.5 text-[#7aa2f7]" />
                  立刻践行大睡
                </button>
                <button
                  type="button"
                  onClick={closeGreatSleepEgg}
                  className="rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                >
                  今晚一定早睡
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
