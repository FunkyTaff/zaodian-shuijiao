import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Feather,
  Flame,
  FolderOpen,
  HelpCircle,
  Moon,
  Music,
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
} from 'lucide-react';
import {
  BREATHING_PATTERNS,
  COOLING_AUDIO_TRACKS,
  computeShutdownTimeOfDay,
  formatTimeOfDay,
  type BreathingPresetId,
  type CoolingAudioTrackId,
  type QuestionItem,
  type SettlementTier,
  type SleepDayRecord,
  type TimeOfDay,
} from '@zaodian/core';
import type { DesktopAppState, SimulationTarget } from '../../../shared/ipc.js';
import { SystemVolumeControl } from '../components/SystemVolumeControl.js';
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
};

export const MainPanelView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const [tab, setTab] = useState<NavTab>('overview');
  const { settings, schedule, session, stats, volume, questions, inspirations, records } =
    state;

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
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0d12] text-slate-100">
      {/* Custom Minimal Dark Titlebar */}
      <header className="titlebar-drag flex h-[38px] shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0b0d12] pl-4 pr-36">
        <div className="flex items-center gap-2.5">
          <Moon className="h-4 w-4 text-[#7aa2f7]" />
          <span className="text-xs font-semibold tracking-wider text-slate-200">
            早点睡觉
          </span>
          <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-400">
            V1.0 · Windows
          </span>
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

      <div className="flex min-h-0 flex-1">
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
                    : '今晚守住底线，别形成连熬生病循环。'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-emerald-200">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <Sparkles className="h-3.5 w-3.5" />
                  连续早睡 {stats.currentEarlyStreak} 晚
                </div>
                <p className="mt-1 text-[11px] text-emerald-200/70">
                  保持精力满格，白天才是主策划的黄金时间。
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="min-w-0 flex-1 overflow-y-auto p-6">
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
              <section className="rounded-3xl border border-white/[0.08] bg-[#121620] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>
                        今晚作息（{schedule.isWeekend ? '周末夜' : '工作日夜'}
                        {schedule.isOverridden ? ' · 临时调整' : ''}）
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">目标入睡 {bedtimeStr}</span>
                      <span>·</span>
                      <span className="tabular-nums">缓冲 {settings.bufferMinutes} 分钟</span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">倒推关电脑时间</div>
                        <div className="tabular-nums mt-0.5 text-4xl font-semibold tracking-tight text-slate-100">
                          {shutdownStr}
                        </div>
                      </div>
                      <div className="h-10 w-px bg-white/10" />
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
                    onClick={() => void window.zaodianApi.sleepNow()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#7aa2f7] px-5 py-3 text-xs font-semibold text-slate-950 transition hover:bg-[#91b4ff]"
                  >
                    <Moon className="h-4 w-4" />
                    现在就睡（进入 5 分钟冷静期）
                  </button>
                </div>

                {/* One-time Tonight Override Strip */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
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

              {/* Daytime Simulation / Drill Mode Strip */}
              <section className="rounded-2xl border border-dashed border-white/12 bg-[#10141d] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Play className="h-4 w-4 text-indigo-300" />
                    <h2 className="text-sm font-medium text-slate-200">
                      白天演练模式（一键体验全流程 · 不污染真实账本）
                    </h2>
                  </div>
                  {session.isSimulation && (
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.stopSimulation()}
                      className="rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-xs text-indigo-200 hover:bg-indigo-500/30"
                    >
                      退出演练并恢复
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  全部按 1:1 真实时长、真实引导音频与真实拷问门槛运行，随时可点右上角「退出演练」，不污染你的真实睡眠账本。
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2">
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
              </section>
            </div>
          )}

          {/* TAB 2: SLEEP LEDGER */}
          {tab === 'ledger' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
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
                            {cell.record.snoozeCount > 0 ? `延${cell.record.snoozeCount}` : '早睡'}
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
                      <div className="flex flex-wrap gap-4">
                        <span>静置时长：{(selectedRecord.idleDurationMinutes / 60).toFixed(1)} 小时</span>
                        <span>贪睡次数：{selectedRecord.snoozeCount} 次</span>
                        <span>透支时长：{selectedRecord.overdraftMinutes} 分钟</span>
                      </div>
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
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
