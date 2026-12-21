import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Droplets,
  Eye,
  Expand,
  Feather,
  Flame,
  FolderOpen,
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
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  BREATHING_PATTERNS,
  COOLING_AUDIO_TRACKS,
  computeShutdownTimeOfDay,
  formatTimeOfDay,
  isLockscreenPhase,
  type BreathingPresetId,
  type CoolingAudioTrackId,
  type QuestionItem,
  type SettlementTier,
  type SleepDayRecord,
  type TimeOfDay,
} from '@zaodian/core';
import type { DesktopAppState, SimulationTarget } from '../../../shared/ipc.js';
import { SystemVolumeControl } from '../components/SystemVolumeControl.js';
import { NightCover, NightPreferences, NightRoom, useNightShift } from '../components/NightShift.js';
import { sharedBreathingAudio } from '../utils/breathingAudio.js';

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

export const MainPanelView: React.FC<{ state: DesktopAppState; startWithCover?: boolean }> = ({
  state, startWithCover = false,
}) => {
  const [tab, setTab] = useState<NavTab>('overview');
  const { settings, schedule, session, stats, volume, questions, inspirations, records } =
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

  // Tonight override state
  const [overrideInput, setOverrideInput] = useState('23:00');
  const [overrideMsg, setOverrideMsg] = useState<string | null>(null);

  // Quick tired-self quote
  const [tiredQuote, setTiredQuote] = useState('');
  const [tiredSaved, setTiredSaved] = useState(false);

  // Inspiration manual input
  const [newInspiration, setNewInspiration] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New question form
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionCat, setNewQuestionCat] =
    useState<QuestionItem['category']>('impulse');
  const [newQuestionHigh, setNewQuestionHigh] = useState(true);
  const [questionError, setQuestionError] = useState<string | null>(null);

  // Ledger calendar state
  const nowDate = new Date(state.now);
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth()); // 0-11
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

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

  // Automatically stop preview if entering lockscreen so tracks never overlap
  useEffect(() => {
    if (session.phase === 'COOLING' || session.phase === 'LOCKED_READY') {
      sharedBreathingAudio.stopTrack(150);
    }
  }, [session.phase]);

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

  const simTargets: Array<{ id: SimulationTarget; label: string }> = [
    { id: 'WARN_30M', label: '30m 预警' },
    { id: 'WARN_10M', label: '10m 灵感弹窗' },
    { id: 'WARN_5M', label: '5m 顶栏倒数' },
    { id: 'COOLING', label: '冷静期（完整体验）' },
    { id: 'LOCKED_READY', label: '冷静完成态' },
    { id: 'SNOOZE_LOCKED', label: '贪睡承诺追问' },
    { id: 'MORNING_SETTLEMENT', label: '次日结算' },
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
    { id: 'overview', label: '今晚概览', icon: <Moon className="h-4 w-4" /> },
    { id: 'ledger', label: '睡眠账本', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'inspirations', label: '灵感投递箱', icon: <Feather className="h-4 w-4" /> },
    { id: 'questions', label: '拷问题库', icon: <HelpCircle className="h-4 w-4" /> },
    { id: 'settings', label: '偏好设置', icon: <Settings className="h-4 w-4" /> },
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
            title="早点睡觉 · AI 负责卷，人负责睡"
          >
            <Moon key={eggClicks} className="night-logo h-4 w-4 text-[#7aa2f7] transition group-hover:rotate-[-10deg] group-hover:text-[#9cbcff]" data-tapped={eggClicks > 0 || undefined} />
            <span className="text-xs font-semibold tracking-wider text-slate-200">
              早点睡觉
            </span>
          </button>
          <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-400">
            V1.2 · Windows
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
              演练模式运行中
            </span>
          )}
        </div>
        <div className="titlebar-no-drag flex items-center gap-2">
          {session.isSimulation && (
            <button
              type="button"
              onClick={() => void window.zaodianApi.stopSimulation()}
              className="rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[11px] text-indigo-200 transition hover:bg-indigo-500/25"
            >
              退出演练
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
                  {item.id === 'inspirations' && inspirations.length > 0 && (
                    <span className="tabular-nums ml-auto text-[10px] text-slate-500">
                      {inspirations.length}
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
                  连续熬夜 {stats.currentLateNightStreak} 晚
                </div>
                <p className="mt-1 text-[11px] opacity-80">
                  {stats.currentLateNightStreak >= 2
                    ? '高危：已达连熬红线，今晚务必执行冷却期！'
                    : '今晚守住底线，别拿健康去追模型迭代速度。'}
                </p>
              </div>
            ) : stats.currentEarlyStreak === 0 && stats.weeklyMissedNights > 0 ? (
              <div className="rounded-xl border border-slate-500/30 bg-slate-800/40 p-3 text-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                  近 7 天未打卡 {stats.weeklyMissedNights} 晚
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  连早睡已中断；如没开电脑可去睡眠账本诚实补录。
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-emerald-200">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <Sparkles className="h-3.5 w-3.5" />
                  连续早睡 {stats.currentEarlyStreak} 晚
                </div>
                <p className="mt-1 text-[11px] text-emerald-200/70">
                  AI 负责卷，人负责睡——把好身体留给更强的模型。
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
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          早安 · 昨晚睡眠结算（{state.lastSettledRecord?.nightKey}）
                        </span>
                        {state.lastSettledRecord && (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                              TIER_META[state.lastSettledRecord.settlementTier].badgeClass
                            }`}
                          >
                            {TIER_META[state.lastSettledRecord.settlementTier].label}
                          </span>
                        )}
                      </div>
                      {state.lastSettledRecord && (
                        <p className="mt-1.5 text-xs text-slate-300">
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
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.dismissMorningSettlement()}
                      className="shrink-0 rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                    >
                      收入账本
                    </button>
                  </div>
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
                        今晚作息（{schedule.isWeekend ? '周末夜' : '工作日夜'}
                        {schedule.isOverridden ? ' · 临时调整' : ''}）
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">目标入睡 {bedtimeStr}</span>
                      <span>·</span>
                      <span className="tabular-nums">缓冲 {settings.bufferMinutes} 分钟</span>
                    </div>

                    <div className="night-digits mt-3 flex items-start gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">倒推关电脑时间</div>
                        <div className="tabular-nums mt-0.5 text-4xl font-semibold tracking-tight text-slate-100">
                          {shutdownStr}
                        </div>
                      </div>
                      <div className="mt-3 h-10 w-px self-center bg-white/10" />
                      <div>
                        <div className="text-[11px] text-slate-500">距离锁屏冷静期还有</div>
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
                      ? '确认白天立刻全屏锁屏？（再点确认）'
                      : '现在就睡（进入 5 分钟冷静期）'}
                  </button>
                </div>

                {/* One-time Tonight Override Strip */}
                <div className="night-override mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {state.canModifyTonight
                        ? '今晚一次性临时调整目标入睡时间（进入 30 分钟预警前有效）：'
                        : '已进入睡前 30 分钟着陆窗口，今晚时间表已锁定'}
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
                          setOverrideMsg(res.ok ? '已仅对今晚生效' : res.reason ?? '修改失败');
                          setTimeout(() => setOverrideMsg(null), 2500);
                        }}
                        className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                      >
                        应用今晚
                      </button>
                      {schedule.isOverridden && (
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.clearTonightOverride()}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                          还原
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
                        白天中场休整 · 护眼 / 起身 / 喝水
                      </h2>
                      {!settings.daytime.enabled ? (
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
                          已关闭
                        </span>
                      ) : state.daytime.phase === 'PAUSED_DND' ? (
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/12 px-2 py-0.5 text-[10px] text-amber-200">
                          免打扰中 · 剩余 {state.daytimeSummary.dndRemainingMinutes ?? 0}m
                        </span>
                      ) : state.daytime.phase === 'PAUSED_NIGHT' ? (
                        <span className="rounded-full border border-[#7aa2f7]/30 bg-[#7aa2f7]/12 px-2 py-0.5 text-[10px] text-[#a9c4ff]">
                          已自动让位于夜间早睡流程
                        </span>
                      ) : (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${
                            state.daytimeSummary.nextBreakKind === 'long'
                              ? 'border-[#73daca]/35 bg-[#73daca]/12 text-[#73daca]'
                              : 'border-[#7aa2f7]/30 bg-[#7aa2f7]/12 text-[#a9c4ff]'
                          }`}
                        >
                          下一轮：
                          {state.daytimeSummary.nextBreakKind === 'long'
                            ? `长休息（${Math.round(settings.daytime.longBreakDurationSec / 60)}m 彻底放松）`
                            : `短休息（${settings.daytime.breakDurationSec}s 不打断心流）`}
                        </span>
                      )}
                    </div>

                    {/* Cycle progress dots + countdown */}
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">距下次休整</div>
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
                        <div className="text-[11px] text-slate-500">当前连续用屏</div>
                        <div
                          className={`tabular-nums mt-0.5 text-xl font-medium ${
                            state.daytimeSummary.continuousSittingMinutes >= 90
                              ? 'text-amber-300'
                              : 'text-slate-200'
                          }`}
                        >
                          {state.daytimeSummary.continuousSittingMinutes} 分钟
                        </div>
                      </div>
                      {settings.daytime.enableLongBreak && (
                        <>
                          <div className="h-8 w-px bg-white/10" />
                          <div>
                            <div className="text-[11px] text-slate-500">
                              循环节律（第 {state.daytimeSummary.roundInCycle}/
                              {state.daytimeSummary.longBreakEveryRounds} 轮）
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
                                          ? `第 ${roundNum} 轮：长休息（起身彻底放松）`
                                          : `第 ${roundNum} 轮：短休息（远眺护眼+喝水）`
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
                                      <span>{isLongDot ? '长休' : '短休'}</span>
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
                            今日饮水
                          </span>
                          <span className="tabular-nums text-xs font-semibold text-sky-200">
                            {state.daytime.today.waterCups} / {settings.daytime.dailyWaterTargetCups} 杯
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void window.zaodianApi.addWaterCup(-1)}
                            disabled={state.daytime.today.waterCups <= 0}
                            className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-[#0b0d12] text-slate-400 hover:text-white disabled:opacity-35"
                            title="撤销一杯"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void window.zaodianApi.addWaterCup(1)}
                            className="inline-flex h-6 items-center gap-1 rounded-lg bg-sky-400/20 px-2.5 text-[11px] font-medium text-sky-200 transition hover:bg-sky-400/30"
                          >
                            <Plus className="h-3 w-3" />
                            喝了一杯
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-white/[0.07] bg-[#0b0d12] px-3.5 py-2.5 text-[11px] text-slate-400 space-y-0.5">
                      <div>
                        今日累计用屏{' '}
                        <strong className="tabular-nums text-slate-100">
                          {state.daytime.today.totalActiveMinutes >= 60
                            ? `${Math.floor(state.daytime.today.totalActiveMinutes / 60)}h ${state.daytime.today.totalActiveMinutes % 60}m`
                            : `${state.daytime.today.totalActiveMinutes} 分钟`}
                        </strong>
                      </div>
                      <div>
                        今日休整{' '}
                        <strong className="tabular-nums text-slate-100">
                          {state.daytime.today.completedShortBreaks}
                        </strong>{' '}
                        短 /{' '}
                        <strong className="tabular-nums text-[#73daca]">
                          {state.daytime.today.completedLongBreaks}
                        </strong>{' '}
                        长
                        {(state.daytime.today.skippedBreaks ?? 0) > 0 && (
                          <span className="ml-1.5 text-amber-300/90">
                            · 未休 {state.daytime.today.skippedBreaks}
                          </span>
                        )}
                      </div>
                      <div>
                        离开 ≥{settings.daytime.idleResetMinutes}m 清零{' '}
                        <strong className="tabular-nums text-slate-200">
                          {state.daytime.today.naturalIdleResets}
                        </strong>{' '}
                        次
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action strip: Rest now / Focus DND / Instant Preview */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] pt-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.startDaytimeRest('short')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7]/18 px-3 py-1.5 font-medium text-[#a9c4ff] transition hover:bg-[#7aa2f7]/28"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      短休 {settings.daytime.breakDurationSec}s
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.startDaytimeRest('long')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#73daca]/15 px-3 py-1.5 font-medium text-[#73daca] transition hover:bg-[#73daca]/25"
                    >
                      <Coffee className="h-3.5 w-3.5" />
                      长休 {Math.round(settings.daytime.longBreakDurationSec / 60)}m
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-slate-500">免打扰：</span>
                    {state.daytime.phase === 'PAUSED_DND' ? (
                      <button
                        type="button"
                        onClick={() => void window.zaodianApi.setDaytimeDnd(null)}
                        className="rounded-lg border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-amber-200 hover:bg-amber-400/25"
                      >
                        恢复提醒
                      </button>
                    ) : (
                      <>
                        {[
                          [30, '30m'],
                          [60, '1h'],
                          ['today', '今日'],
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
                        系统音量与睡眠静音
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        sharedBreathingAudio.togglePreview(activeTrackId, settings.audio)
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
                          停止试听
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3" />
                          试听引导音频
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-4">
                    <SystemVolumeControl volume={volume} label="实时同步 Windows 系统主音量" />
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      冷静期音频：
                      <strong className="text-slate-200">
                        {activeTrackId === 'custom'
                          ? settings.audio.customAudioLabel ?? '自定义音频'
                          : COOLING_AUDIO_TRACKS[activeTrackId].label}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      冷静期自动音量：
                      <strong className="text-slate-200">
                        {settings.audio.autoSetCoolingVolume
                          ? `${settings.audio.coolingVolumePercent}%`
                          : '关闭'}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      入睡自动静音：
                      <strong className="text-slate-200">
                        {settings.audio.autoMuteOnSleep ? '开启' : '关闭'}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1">
                      次日恢复音量：
                      <strong className="text-slate-200">
                        {settings.audio.autoRestoreVolumeOnWake ? '开启' : '关闭'}
                      </strong>
                    </span>
                  </div>
                </section>

                {/* Quick Tired-Self Quote Card */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-300" />
                    <h2 className="text-sm font-medium text-slate-100">
                      此刻很累或刚病好？给上头的自己留句拷问
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    最管用的刹车来自疲惫时的真实体会。这里写下的句子会在深夜拷问页顶部高亮展示。
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={tiredQuote}
                      onChange={(e) => setTiredQuote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveTiredQuote();
                      }}
                      placeholder="例如：头晕嗓子疼的感觉真的太难受了，别再连熬了！"
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400/50"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveTiredQuote()}
                      disabled={!tiredQuote.trim()}
                      className="rounded-xl bg-amber-400/90 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
                    >
                      存入高危题库
                    </button>
                  </div>
                  {tiredSaved && (
                    <p className="mt-2 text-xs text-emerald-300">
                      已记入高冲击题库，下次半夜试图解锁时会优先提示给你。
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
                    <span className="font-medium text-slate-300">演练与浮窗预览</span>
                    <span className="text-[11px] text-slate-500">
                      1:1 体验夜间锁屏与白天浮窗 · 不污染真实账本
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
                      退出演练
                    </button>
                  )}
                </div>

                {(simDrawerOpen || session.isSimulation) && (
                  <div className="border-t border-white/[0.06] px-4 pb-4 pt-3 space-y-3">
                    <div>
                      <div className="text-[11px] text-slate-500">夜间早睡流程演练</div>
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
                      <div className="text-[11px] text-slate-500">白天休整浮窗预览</div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.previewDaytimePrompt('short')}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-[#7aa2f7]/40 hover:bg-[#7aa2f7]/15"
                        >
                          预览短休浮窗
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.zaodianApi.previewDaytimePrompt('long')}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-[#73daca]/40 hover:bg-[#73daca]/15"
                        >
                          预览长休浮窗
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
                  <div className="text-xs text-slate-400">当前连续早睡</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-emerald-300">
                    {stats.currentEarlyStreak} <span className="text-xs font-normal text-slate-500">晚</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">连续熬夜警告</div>
                  <div
                    className={`tabular-nums mt-2 text-2xl font-semibold ${
                      stats.currentLateNightStreak >= 2
                        ? 'text-rose-400'
                        : stats.currentLateNightStreak === 1
                          ? 'text-amber-300'
                          : 'text-slate-200'
                    }`}
                  >
                    {stats.currentLateNightStreak} <span className="text-xs font-normal text-slate-500">晚</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">近 7 天未打卡</div>
                  <div
                    className={`tabular-nums mt-2 text-2xl font-semibold ${
                      stats.weeklyMissedNights > 0 ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {stats.weeklyMissedNights} <span className="text-xs font-normal text-slate-500">晚</span>
                  </div>
                  <div className="tabular-nums mt-1 text-[10px] text-slate-500">
                    累计缺卡 {stats.totalMissedNights} 晚
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">近 7 天累计透支</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-amber-200">
                    {stats.weeklyOverdraftMinutes} <span className="text-xs font-normal text-slate-500">分钟</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4">
                  <div className="text-xs text-slate-400">完美早睡累计</div>
                  <div className="tabular-nums mt-2 text-2xl font-semibold text-[#7aa2f7]">
                    {stats.totalPerfectNights} <span className="text-xs font-normal text-slate-500">晚</span>
                  </div>
                </div>
              </div>

              {/* Monthly Calendar Heatmap */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-slate-100">
                    月度打卡日历 · {calYear} 年 {calMonth + 1} 月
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
                  {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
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
                        className={`tabular-nums flex h-11 flex-col items-center justify-center rounded-xl border text-xs transition ${
                          cell.record
                            ? TIER_META[cell.record.settlementTier].cellClass
                            : 'border-white/[0.06] bg-[#0d1018] text-slate-400 hover:border-white/15'
                        } ${selectedDayKey === cell.key ? 'ring-2 ring-[#7aa2f7]' : ''}`}
                      >
                        <span>{cell.day}</span>
                        {cell.record && (
                          <span className="text-[9px] opacity-80">
                            {cell.record.settlementTier === 'missed'
                              ? '缺卡'
                              : cell.record.settlementTier === 'interrupted'
                                ? '逃生'
                                : cell.record.settlementTier === 'overdraft' &&
                                    cell.record.snoozeCount === 0
                                  ? '熬夜'
                                  : cell.record.snoozeCount > 0
                                    ? `延${cell.record.snoozeCount}`
                                    : '早睡'}
                          </span>
                        )}
                      </button>
                    ),
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-emerald-400/50" /> 完美早睡
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-amber-400/45" /> 贪睡 1 次及时收手
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-rose-500/50" /> 多次熬夜/中断逃生
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded border border-dashed border-slate-400/70 bg-slate-700/60" />{' '}
                    未打卡（当天未开软件）
                  </span>
                </div>
              </section>

              {/* Selected Day Detail & Interrogation Archive */}
              {selectedDayKey && (
                <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-slate-100">
                      {selectedDayKey} 详情复盘
                    </h3>
                    {selectedRecord && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                          TIER_META[selectedRecord.settlementTier].badgeClass
                        }`}
                      >
                        {TIER_META[selectedRecord.settlementTier].label}
                      </span>
                    )}
                  </div>
                  {!selectedRecord ? (
                    <p className="mt-3 text-xs text-slate-500">该晚暂无记录。</p>
                  ) : (
                    <div className="mt-3 space-y-3 text-xs text-slate-300">
                      {selectedRecord.settlementTier === 'missed' ? (
                        <p className="text-slate-400">
                          当晚未打开「早点睡觉」或未完成夜间打卡，系统已自动记为「未打卡」并中断连续早睡统计。
                        </p>
                      ) : selectedRecord.manualBackfill ? (
                        <p className="text-slate-400">
                          该晚记录来自你的事后诚实补录（当晚未通过桌面端自动结算）。
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-4">
                          <span>静置时长：{(selectedRecord.idleDurationMinutes / 60).toFixed(1)} 小时</span>
                          <span>贪睡次数：{selectedRecord.snoozeCount} 次</span>
                          <span>透支时长：{selectedRecord.overdraftMinutes} 分钟</span>
                        </div>
                      )}

                      {(selectedRecord.settlementTier === 'missed' ||
                        selectedRecord.manualBackfill) && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <span className="text-[11px] text-slate-400">诚实补录：</span>
                          <button
                            type="button"
                            onClick={() =>
                              void window.zaodianApi.backfillNightRecord(
                                selectedRecord.nightKey,
                                'perfect',
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                              selectedRecord.settlementTier === 'perfect'
                                ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-200'
                                : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20'
                            }`}
                          >
                            当晚没开电脑，确实早睡了
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void window.zaodianApi.backfillNightRecord(
                                selectedRecord.nightKey,
                                'overdraft',
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                              selectedRecord.settlementTier === 'overdraft'
                                ? 'border-rose-400/50 bg-rose-500/25 text-rose-200'
                                : 'border-rose-400/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                            }`}
                          >
                            当晚其实熬夜了
                          </button>
                          {selectedRecord.manualBackfill && (
                            <button
                              type="button"
                              onClick={() =>
                                void window.zaodianApi.backfillNightRecord(
                                  selectedRecord.nightKey,
                                  'missed',
                                )
                              }
                              className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                            >
                              还原为未打卡
                            </button>
                          )}
                        </div>
                      )}
                      {selectedRecord.commitments.length > 0 && (
                        <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <div className="text-[11px] text-slate-400">当晚写下的单任务承诺：</div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-200">
                            {selectedRecord.commitments.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {selectedRecord.interrogations.length > 0 && (
                        <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3">
                          <div className="text-[11px] text-slate-400">深夜拷问回答存档：</div>
                          <div className="mt-2 space-y-2.5">
                            {selectedRecord.interrogations.map((rec) =>
                              rec.answers.map((a, idx) => (
                                <div key={`${rec.id}-${idx}`} className="border-l-2 border-amber-400/40 pl-3">
                                  <div className="text-[11px] text-slate-400">{a.questionText}</div>
                                  <div className="mt-0.5 text-slate-200">{a.answer}</div>
                                </div>
                              )),
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* TAB 3: INSPIRATION INBOX */}
          {tab === 'inspirations' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium text-slate-100">灵感投递箱</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    你在睡前 10 分钟和 5 分钟冷静期写下的灵感，都会同步存为本地 Markdown 文件。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.openInspirationsFolder()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[#7aa2f7]" />
                  打开 Markdown 目录
                </button>
              </div>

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
                  placeholder="随手记一条留给明天开发的新点子…"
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
                  记录
                </button>
              </div>

              {groupedInspirations.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.06] bg-[#121620] p-10 text-center text-xs text-slate-500">
                  还没有投递过灵感。今晚在 10 分钟收尾提醒或 5 分钟冷静期写下的想法会自动出现在这里。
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
                                      ? '冷静期投递'
                                      : note.source === 'warn_10m'
                                        ? '10 分钟预警'
                                        : '手动记录'}
                                  </span>
                                </div>
                                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                                  {note.content}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(note.content);
                                  setCopiedId(note.id);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                className="shrink-0 rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:text-white"
                                title="复制内容"
                              >
                                {copiedId === note.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: QUESTION BANK */}
          {tab === 'questions' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-base font-medium text-slate-100">清醒拷问题库</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  深夜申请退出锁屏时随机抽取（避开最近刚答过的题），星标高冲击问题会优先命中。
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#121620] p-4 space-y-3">
                <textarea
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  rows={2}
                  placeholder="在清醒时写一道专治深夜上头的拷问问题…"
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
                      <option value="impulse">创作冲动类</option>
                      <option value="health">身体透支类</option>
                      <option value="tomorrow">明日精力类</option>
                      <option value="self_quote">疲惫自留警句</option>
                    </select>
                    <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        checked={newQuestionHigh}
                        onChange={(e) => setNewQuestionHigh(e.target.checked)}
                        className="accent-[#7aa2f7]"
                      />
                      高冲击优先抽取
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
                        setQuestionError(res.reason ?? '添加失败');
                      } else {
                        setNewQuestionText('');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加至题库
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
                      <p className="text-xs leading-relaxed text-slate-200">{q.text}</p>
                      <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500">
                        <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-slate-400">
                          {q.category === 'health'
                            ? '身体透支'
                            : q.category === 'tomorrow'
                              ? '明日精力'
                              : q.category === 'self_quote'
                                ? '自留警句'
                                : '创作冲动'}
                        </span>
                        {q.highImpact && (
                          <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-300">
                            高冲击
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
                        title="切换高冲击标记"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await window.zaodianApi.deleteQuestion(q.id);
                          if (!res.ok) setQuestionError(res.reason ?? '无法删除');
                        }}
                        className="rounded-lg border border-white/10 p-1.5 text-slate-500 transition hover:border-rose-400/30 hover:text-rose-300"
                        title="删除题目"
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
              {/* 1. Schedule & Reverse Calculation */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#7aa2f7]" />
                  <h2 className="text-sm font-medium text-slate-100">入睡时间与倒推缓冲</h2>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5">
                    <label className="text-xs text-slate-400">工作日目标入睡时间（周日–周四晚）</label>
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
                        关电脑：{weekdayShutdownPreview}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-[#0b0d12] p-3.5">
                    <label className="text-xs text-slate-400">周末目标入睡时间（周五、周六晚）</label>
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
                        关电脑：{weekendShutdownPreview}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">睡前缓冲时长（倒推关电脑时间）</span>
                    <span className="tabular-nums text-[#7aa2f7]">
                      提前{' '}
                      {settings.bufferMinutes === 60
                        ? '1 小时（60 分钟）'
                        : settings.bufferMinutes > 60 && settings.bufferMinutes % 60 === 0
                          ? `${settings.bufferMinutes / 60} 小时（${settings.bufferMinutes} 分钟）`
                          : `${settings.bufferMinutes} 分钟`}
                      锁屏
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
                        {m === 60 ? '1 小时' : `${m} 分钟`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                  {(['warn30m', 'warn10m', 'warn5m'] as const).map((key) => {
                    const labels = {
                      warn30m: '剩余 30 分钟轻提醒',
                      warn10m: '剩余 10 分钟灵感收尾弹窗',
                      warn5m: '剩余 5 分钟顶栏强倒数',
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
                      系统音量同步与睡眠自动静音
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
                        停止试听
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        试听当前音量
                      </>
                    )}
                  </button>
                </div>

                <SystemVolumeControl volume={volume} label="实时调节 Windows 系统主音量（双向同步）" />

                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#0b0d12] p-4">
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span className="text-slate-200">
                      进入 5 分钟冷静期时，自动取消静音并设为舒适引导音量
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
                      <span className="text-xs text-slate-400">冷静期目标音量</span>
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
                      冷静期结束 / 进入睡眠静置时，自动将 Windows 设为静音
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
                      次日唤醒结算后，自动恢复进入冷静期前的原始系统音量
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
                    冷静期引导音频（轻音乐 / 真人中文睡前引导）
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
                    const meta = COOLING_AUDIO_TRACKS[tid];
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
                                ? `自定义：${settings.audio.customAudioLabel}`
                                : meta.label}
                            </span>
                            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                              {meta.badge}
                            </span>
                            {selected && (
                              <span className="rounded-md bg-[#7aa2f7]/20 px-1.5 py-0.5 text-[10px] text-[#a9c4ff]">
                                当前使用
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
                                  setCustomAudioNotice(`已导入并切换至：${res.label}`);
                                  setTimeout(() => setCustomAudioNotice(null), 3000);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                            >
                              <Upload className="h-3.5 w-3.5 text-[#7aa2f7]" />
                              {settings.audio.customAudioFileName ? '更换文件' : '选择音频文件'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isCustomEmpty}
                            onClick={() =>
                              sharedBreathingAudio.togglePreview(tid, settings.audio)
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
                                停止
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3" />
                                试听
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
                    <h3 className="text-xs font-medium text-slate-200">呼吸环视觉节拍</h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(Object.keys(BREATHING_PATTERNS) as BreathingPresetId[]).map((pid) => {
                      const p = BREATHING_PATTERNS[pid];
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
                      冷静期自动播放上述引导音频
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
                      额外叠加柔和低频白噪音（细雨感）
                    </label>
                  </div>
                </div>
              </section>

              {/* 4. Windows Lock Strength & System */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#7aa2f7]" />
                  <h2 className="text-sm font-medium text-slate-100">Windows 平衡锁护与验收</h2>
                </div>

                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <div>
                    <div className="text-slate-200">平衡模式键盘锁护（Win32 钩子）</div>
                    <div className="text-[11px] text-slate-500">
                      锁屏时拦截 Win、Alt+Tab、Alt+Esc、Ctrl+Esc；始终放行音量键与 Ctrl+Alt+Del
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
                  <span className="text-slate-200">多显示器全屏同步覆盖（副屏静息锁屏）</span>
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
                  <span className="text-slate-200">睡前 30 分钟启用边缘轻度暖色滤镜</span>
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
                    <div className="text-slate-200">次日有效睡眠的最短静置时长</div>
                    <div className="text-[11px] text-slate-500">
                      锁屏或休眠满此时长后，次日唤醒即结算为有效早睡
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
                        {h} 小时
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-slate-200">开机静默自启（打包安装后生效）</span>
                  <input
                    type="checkbox"
                    checked={settings.lockStrength.launchAtLogin}
                    onChange={(e) =>
                      void window.zaodianApi.updateSettings({
                        lockStrength: {
                          ...settings.lockStrength,
                          launchAtLogin: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#7aa2f7]"
                  />
                </label>
              </section>

              {/* 5. Daytime Break Rhythm (Short Eye/Water + Long Stretch) */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#121620] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#73daca]" />
                    <h2 className="text-sm font-medium text-slate-100">
                      白天中场休整（短休护眼 + 长休放松 + 喝水）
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
                    启用白天温和提醒
                  </label>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-400">
                  单一节律不弹窗轰炸：白天绝不强制锁屏、不设拷问，任何休整随时按 Esc 秒退；离开键鼠达到空闲阈值后自动静默清零计时，进入睡前 30 分钟预警后自动退场。
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-1.5">
                    <label className="text-slate-300">提醒间隔（每轮专注时长）</label>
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
                          每 {m} 分钟提醒一次
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">短休息时长（护眼远眺 · 不打断心流）</label>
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
                          {s < 60 ? `${s} 秒` : `${s / 60} 分钟`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">长休息周期（几次短休后彻底放松）</label>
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
                      <option value={0}>关闭长休息（仅短休息）</option>
                      <option value={2}>每 1 次短休后升级长休（每 2 轮）</option>
                      <option value={3}>每 2 次短休后升级长休（每 3 轮 · 推荐）</option>
                      <option value={4}>每 3 次短休后升级长休（每 4 轮）</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">长休息时长（起身走动 + 拉伸 + 接水）</label>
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
                          {Math.round(s / 60)} 分钟
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">休整倒计时视觉形态</label>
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
                      <option value="overlay">柔和全屏暗夜遮罩（按 Esc 秒退）</option>
                      <option value="mini">仅右下角小窗倒数（不遮挡屏幕）</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">自然离开自动清零阈值</label>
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
                          离开键鼠 ≥ {m} 分钟自动重置{m === 5 ? '（推荐）' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-white/[0.06] pt-3 text-xs">
                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-slate-200">休整倒计时自然结束时播放极轻提示音</span>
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
                    <span className="text-slate-200">休整中顺带提醒喝水并记录每日杯数</span>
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
                        <span>每日饮水目标</span>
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
                              {c} 杯
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>防起夜停催</span>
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
                          <option value={0}>不自动停催</option>
                          <option value={60}>目标入睡前 60 分钟</option>
                          <option value={90}>目标入睡前 90 分钟（推荐）</option>
                          <option value={120}>目标入睡前 120 分钟</option>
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
