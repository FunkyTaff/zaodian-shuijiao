import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Feather,
  Flame,
  Lock,
  Moon,
  Power,
  ShieldAlert,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  BREATHING_PATTERNS,
  resolveQuestionText,
  validateInterrogationAnswer,
  type CoolingAudioTrackId,
  type InterrogationAnswer,
  type PowerActionType,
} from '@zaodian/core';
import type { DesktopAppState } from '../../../shared/ipc.js';
import { SystemVolumeControl } from '../components/SystemVolumeControl.js';
import { NightRoom, useNightShift } from '../components/NightShift.js';
import {
  resolveCoolingAudioSrc,
  sharedBreathingAudio,
} from '../utils/breathingAudio.js';
import {
  getBreathingPatternLocalized,
  getCoolingTrackMetaLocalized,
  getPowerActionLabel,
  getSnoozeWarningLocalized,
  useI18n,
} from '../i18n.js';

function formatClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const SLEEP_PRESETS = [15, 30, 60, 90];

const ScheduledSleepCard: React.FC<{
  now: number;
  markLastCommitmentDone?: boolean;
  compact?: boolean;
  onScheduled?: () => void;
}> = ({ now, markLastCommitmentDone, compact = false, onScheduled }) => {
  const { lang, pick } = useI18n();
  const [minutes, setMinutes] = useState(30);
  const [customInput, setCustomInput] = useState('30');
  const [powerAction, setPowerAction] = useState<PowerActionType>('sleep');
  const [error, setError] = useState<string | null>(null);

  const previewTime = formatClock(now + Math.max(1, minutes) * 60_000);
  const actionLabel = getPowerActionLabel(powerAction, lang);

  const handleConfirm = async () => {
    setError(null);
    const res = await window.zaodianApi.scheduleSleepAfter(
      minutes,
      markLastCommitmentDone,
      powerAction,
    );
    if (!res.ok) {
      setError(res.reason ?? pick('设定失败', 'Failed to schedule'));
    } else {
      onScheduled?.();
    }
  };

  return (
    <div
      className={`w-full rounded-2xl border border-white/[0.08] bg-[#10141f]/90 text-left ${
        compact ? 'p-4' : 'p-4.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="night-timer-title flex items-center gap-2 text-xs font-medium text-slate-200">
          <Timer className="h-3.5 w-3.5 text-[#7aa2f7]" />
          <span>
            {pick('AI 还在后台卷？设个定时电源，你先去睡', 'AI still grinding? Schedule power action and go sleep')}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#080a10] p-0.5 text-[11px]">
          {(['sleep', 'hibernate', 'shutdown'] as PowerActionType[]).map((act) => (
            <button
              key={act}
              type="button"
              onClick={() => setPowerAction(act)}
              className={`rounded-md px-2 py-0.5 transition ${
                powerAction === act
                  ? act === 'shutdown'
                    ? 'bg-rose-500/25 text-rose-200'
                    : 'bg-[#7aa2f7]/20 text-[#a9c4ff]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {getPowerActionLabel(act, lang)}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-1.5 text-[11px] text-slate-400">
        {powerAction === 'sleep' &&
          pick(
            `立刻静音锁屏，后台继续运行。预计 ${previewTime} 自动睡眠，唤醒后可继续工作。`,
            `Mute & lock now while tasks keep running. Auto-sleep around ${previewTime} (keeps all windows).`,
          )}
        {powerAction === 'hibernate' &&
          pick(
            `立刻静音锁屏，后台继续运行。预计 ${previewTime} 自动休眠，保留当前窗口。`,
            `Mute & lock now while tasks keep running. Auto-hibernate around ${previewTime} (zero power draw, keeps windows).`,
          )}
        {powerAction === 'shutdown' &&
          pick(
            `立刻静音锁屏，预计 ${previewTime} 自动关机。所有程序都将关闭，请先保存进度。`,
            `Mute & lock now, then auto shut down around ${previewTime} (closes all apps—save important work first).`,
          )}
      </p>

      <div className="night-timer-controls mt-3 flex flex-wrap items-center gap-2">
        {SLEEP_PRESETS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMinutes(m);
              setCustomInput(String(m));
            }}
            className={`tabular-nums rounded-xl border px-3 py-1.5 text-xs transition ${
              minutes === m
                ? 'border-[#7aa2f7]/55 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                : 'border-white/10 bg-[#080a10] text-slate-300 hover:border-white/20'
            }`}
          >
            {pick(`${m} 分钟`, `${m}m`)}
          </button>
        ))}

        <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080a10] px-2.5 py-1">
          <input
            type="number"
            min={1}
            max={480}
            value={customInput}
            onChange={(e) => {
              setCustomInput(e.target.value);
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 480) {
                setMinutes(Math.round(parsed));
              }
            }}
            className="tabular-nums w-12 bg-transparent text-center text-xs text-slate-100 outline-none select-text"
            aria-label={pick('自定义定时分钟数', 'Custom delay minutes')}
          />
          <span className="text-[11px] text-slate-500">{pick('分钟', 'min')}</span>
        </div>

        <button
          type="button"
          onClick={() => void handleConfirm()}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            powerAction === 'shutdown'
              ? 'bg-rose-400/90 text-slate-950 hover:bg-rose-300'
              : 'bg-[#7aa2f7]/90 text-slate-950 hover:bg-[#94b6ff]'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          {pick(`静音锁屏，到点${actionLabel}`, `Lock & ${actionLabel} on Timer`)}
        </button>
      </div>

      {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
    </div>
  );
};

const PersistentInspirationDock: React.FC<{
  tonightCount: number;
}> = ({ tonightCount }) => {
  const { pick } = useI18n();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const handleSubmit = async () => {
    if (!text.trim()) return;
    const res = await window.zaodianApi.addInspiration(text, 'cooling_unload');
    if (res.ok) {
      setText('');
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
    }
  };

  return (
    <div className="fixed bottom-14 left-8 z-30">
      {open ? (
        <div className="w-88 rounded-2xl border border-white/12 bg-[#10141f]/96 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#a9c4ff]">
              <Feather className="h-3.5 w-3.5" />
              <span>{pick('灵感投递箱（随时封存到明天）', 'Idea Drop Box (saved for tomorrow)')}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
              title={pick('收起灵感盒子', 'Collapse')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            rows={3}
            placeholder={pick(
              '突然冒出的点子直接扔进来…（Ctrl+Enter 投递，自动写本地 Markdown）',
              'Drop a sudden idea here… (Ctrl+Enter to save to local Markdown)',
            )}
            className="mt-2.5 w-full resize-none rounded-xl border border-white/10 bg-[#080a10] p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/55 select-text"
            autoFocus
          />
          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-[11px] text-emerald-300">
              {justSaved
                ? pick('已安全存盘到 inspirations/', 'Saved safely to inspirations/')
                : tonightCount > 0
                  ? pick(`今晚已记录 ${tonightCount} 条`, `${tonightCount} note(s) tonight`)
                  : pick('无需解锁手机或电脑', 'No need to unlock')}
            </span>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!text.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#7aa2f7] px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-[#94b6ff] disabled:opacity-40"
            >
              {pick('投递', 'Drop')}
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#121620]/88 px-4 py-2 text-xs text-slate-300 shadow-lg backdrop-blur-md transition hover:border-[#7aa2f7]/45 hover:text-white"
        >
          <Feather className="h-3.5 w-3.5 text-[#7aa2f7]" />
          <span>{pick('灵感投递箱', 'Idea Drop Box')}</span>
          {tonightCount > 0 && (
            <span className="tabular-nums rounded-full bg-[#7aa2f7]/20 px-1.5 py-0.2 text-[10px] text-[#a9c4ff]">
              {tonightCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
};

export const SecondaryLockView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#07090e] text-slate-400 select-none">
      <div className="relative flex items-center justify-center">
        <div className="h-52 w-52 animate-pulse rounded-full bg-[#7aa2f7]/[0.05] blur-2xl" />
        <div className="absolute flex flex-col items-center">
          <span className="tabular-nums text-5xl font-light tracking-widest text-slate-200/80">
            {formatClock(state.now)}
          </span>
          <span className="mt-3 text-xs tracking-[0.25em] text-slate-500">
            {pick('早点睡觉 · 静息锁屏', 'ZAODIAN · REST LOCK')}
          </span>
        </div>
      </div>
    </div>
  );
};

export const PrimaryLockView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { lang, pick } = useI18n();
  const { session, settings, stats, coolingProgress, volume } = state;
  const night = useNightShift(settings);
  const guarding = session.scheduledSleepAt != null && !session.scheduledSleepTriggered;

  // Unload inspiration state
  const [unloadText, setUnloadText] = useState('');
  const [unloadSavedCount, setUnloadSavedCount] = useState(0);

  // Interrogation answers
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [pasteWarning, setPasteWarning] = useState<string | null>(null);
  const [interrogationError, setInterrogationError] = useState<string | null>(null);

  // Snooze config state
  const [selectedSnoozeMin, setSelectedSnoozeMin] = useState<number>(
    state.nextSnoozeTier.allowedMinutes[0] ?? 10,
  );
  const [commitmentText, setCommitmentText] = useState('');
  const [snoozeError, setSnoozeError] = useState<string | null>(null);

  // Sleep monitoring notice, power feedback & shutdown confirm
  const [sleepMessage, setSleepMessage] = useState<string | null>(null);
  const [powerNotice, setPowerNotice] = useState<string | null>(null);
  const [confirmingShutdown, setConfirmingShutdown] = useState(false);
  const [showMonitorTimerPicker, setShowMonitorTimerPicker] = useState(false);

  // Hidden Emergency Escape state (5 rapid clicks -> 5s hold -> 8-char code)
  const [escapeClicks, setEscapeClicks] = useState(0);
  const escapeClickTimer = useRef<number | null>(null);
  const [escapeModalOpen, setEscapeModalOpen] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdUnlocked, setHoldUnlocked] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const [escapeInput, setEscapeInput] = useState('');
  const [escapeError, setEscapeError] = useState<string | null>(null);

  // Sync default snooze minute when tier changes
  useEffect(() => {
    if (!state.nextSnoozeTier.allowedMinutes.includes(selectedSnoozeMin)) {
      setSelectedSnoozeMin(state.nextSnoozeTier.allowedMinutes[0] ?? 10);
    }
  }, [state.nextSnoozeTier, selectedSnoozeMin]);

  // Breathing phase calculation & Web Audio synthesizer
  const pattern = BREATHING_PATTERNS[settings.breathingPreset];
  const cycleSec = pattern.inhaleSec + pattern.holdSec + pattern.exhaleSec;
  const isBreathingActive =
    session.phase === 'COOLING' && coolingProgress?.subPhase === 'BREATHE';

  const breathCycleState = useMemo(() => {
    if (!isBreathingActive || !coolingProgress) {
      return {
        stage: 'inhale' as const,
        label: pick('准备呼吸', 'Get Ready'),
        secLeft: 0,
        scale: 1,
      };
    }
    const breatheElapsed = Math.max(0, coolingProgress.elapsedSec - coolingProgress.unloadSec);
    const pos = breatheElapsed % cycleSec;
    if (pos < pattern.inhaleSec) {
      return {
        stage: 'inhale' as const,
        label: pick('缓慢吸气', 'Inhale Slowly'),
        secLeft: pattern.inhaleSec - pos,
        scale: 1.24,
      };
    }
    if (pos < pattern.inhaleSec + pattern.holdSec) {
      return {
        stage: 'hold' as const,
        label: pick('轻柔屏息', 'Hold Gently'),
        secLeft: pattern.inhaleSec + pattern.holdSec - pos,
        scale: 1.24,
      };
    }
    return {
      stage: 'exhale' as const,
      label: pick('悠长呼气', 'Exhale Long'),
      secLeft: cycleSec - pos,
      scale: 0.86,
    };
  }, [isBreathingActive, coolingProgress, cycleSec, pattern, lang]);

  const lastBreathStageRef = useRef<string | null>(null);
  const activeTrackId: CoolingAudioTrackId =
    settings.audio.coolingAudioTrack ?? 'mandarin_breathing';
  const isEndingFade =
    isBreathingActive && (coolingProgress?.remainingTotalSec ?? 99) <= 6;

  // Manage built-in light music / Mandarin voice guidance / custom audio during BREATHE
  useEffect(() => {
    if (!isBreathingActive || !settings.audio.enableBreathingAudio) {
      sharedBreathingAudio.stopTrack(1500, { preserveActiveFade: true });
      return;
    }

    if (isEndingFade) {
      sharedBreathingAudio.stopTrack(5800, { preserveActiveFade: true });
      return;
    }

    if (activeTrackId === 'synth_chime') {
      sharedBreathingAudio.stopTrack(600);
      return;
    }

    const { src, loop, withPianoBed } = resolveCoolingAudioSrc(
      activeTrackId,
      settings.audio,
      lang,
    );
    if (src) {
      sharedBreathingAudio.startTrack(src, { loop, fadeInMs: 1200, withPianoBed });
    } else {
      sharedBreathingAudio.stopTrack(600);
    }
  }, [
    isBreathingActive,
    isEndingFade,
    settings.audio.enableBreathingAudio,
    activeTrackId,
    settings.audio.customAudioFileName,
    lang,
  ]);

  // Manage Web Audio synth chime (when synth_chime selected) + optional ambient noise
  useEffect(() => {
    if (!isBreathingActive || isEndingFade) {
      lastBreathStageRef.current = null;
      sharedBreathingAudio.setAmbientNoise(false, isEndingFade ? 4800 : 1200);
      return;
    }

    sharedBreathingAudio.setAmbientNoise(settings.audio.enableAmbientNoise);

    const shouldPlaySynth =
      settings.audio.enableBreathingAudio &&
      (activeTrackId === 'synth_chime' ||
        (activeTrackId === 'custom' && !settings.audio.customAudioFileName));

    if (shouldPlaySynth && lastBreathStageRef.current !== breathCycleState.stage) {
      lastBreathStageRef.current = breathCycleState.stage;
      sharedBreathingAudio.playPhaseCue(breathCycleState.stage);
    }
  }, [
    isBreathingActive,
    isEndingFade,
    breathCycleState.stage,
    settings.audio.enableBreathingAudio,
    settings.audio.enableAmbientNoise,
    activeTrackId,
    settings.audio.customAudioFileName,
  ]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      sharedBreathingAudio.stopTrack(200);
      sharedBreathingAudio.setAmbientNoise(false);
    };
  }, []);

  const handleSaveUnload = async () => {
    if (!unloadText.trim()) return;
    const res = await window.zaodianApi.addInspiration(unloadText, 'cooling_unload');
    if (res.ok) {
      setUnloadText('');
      setUnloadSavedCount((c) => c + 1);
    }
  };

  const handleSubmitInterrogation = async () => {
    const active = session.activeInterrogation;
    if (!active) return;
    setInterrogationError(null);
    const answers: InterrogationAnswer[] = active.questions.map((q) => ({
      questionId: q.id,
      questionText: q.text,
      answer: answersMap[q.id] ?? '',
    }));
    const res = await window.zaodianApi.submitInterrogation(answers);
    if (!res.ok) {
      setInterrogationError(res.reason ?? '请认真完成所有回答');
    } else {
      setAnswersMap({});
    }
  };

  const handleConfirmSnooze = async () => {
    setSnoozeError(null);
    const res = await window.zaodianApi.confirmSnooze(selectedSnoozeMin, commitmentText);
    if (!res.ok) {
      setSnoozeError(res.reason ?? '提交失败');
    } else {
      setCommitmentText('');
    }
  };

  const handleEscapeDotClick = () => {
    if (escapeClickTimer.current) window.clearTimeout(escapeClickTimer.current);
    const next = escapeClicks + 1;
    if (next >= 5) {
      setEscapeClicks(0);
      setEscapeModalOpen(true);
      setHoldProgress(0);
      setHoldUnlocked(false);
      setEscapeInput('');
      setEscapeError(null);
    } else {
      setEscapeClicks(next);
      escapeClickTimer.current = window.setTimeout(() => setEscapeClicks(0), 2500);
    }
  };

  const startHold = () => {
    if (holdUnlocked) return;
    const started = Date.now();
    holdTimer.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / 5000) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimer.current) window.clearInterval(holdTimer.current);
        setHoldUnlocked(true);
      }
    }, 50);
  };

  const cancelHold = () => {
    if (holdTimer.current) {
      window.clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
    if (!holdUnlocked) setHoldProgress(0);
  };

  const handleEscapeSubmit = async () => {
    const res = await window.zaodianApi.triggerEmergencyEscape(escapeInput);
    if (!res.ok) {
      setEscapeError(res.reason ?? '应急码不正确');
    } else {
      setEscapeModalOpen(false);
    }
  };

  const lastSnooze = session.snoozes[session.snoozes.length - 1];
  const sleepElapsedMin = session.sleepStartedAt
    ? Math.max(0, Math.floor((state.now - session.sleepStartedAt) / 60_000))
    : 0;

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#07090e] text-slate-100 select-none"
      data-night-motion={night.animated || undefined}
      data-night-art={night.enabled || undefined}
      data-night-paused={night.paused || escapeModalOpen || undefined}
    >
      {/* Top Status Bar with ALWAYS-AVAILABLE Bidirectional System Volume Sync */}
      <header className="z-20 flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[#7aa2f7]">
            <Moon className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium tracking-wide text-slate-200">
                {pick('早点睡觉', 'Zaodian · Sleep Early')}
              </span>
              {session.isSimulation && (
                <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[11px] text-indigo-300">
                  {pick(
                    '完整演练模式（1:1 真实时长与门槛 · 不计入真实账本）',
                    'Full Drill Mode (1:1 real timing · does not affect ledger)',
                  )}
                </span>
              )}
              {state.keyboardHookActive && (
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-400">
                  {pick('平衡锁护已开启', 'Keyboard Guard On')}
                </span>
              )}
            </div>
            <span className="tabular-nums text-xs text-slate-500">
              {pick('当前时间 ', 'Current time ')}
              {formatClock(state.now)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Bidirectional Windows System Volume Control */}
          <SystemVolumeControl volume={volume} compact />

          {session.isSimulation && (
            <button
              type="button"
              onClick={() => void window.zaodianApi.stopSimulation()}
              className="rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3.5 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/30"
            >
              {pick('退出演练', 'Exit Drill')}
            </button>
          )}
        </div>
      </header>

      {/* Main Centered Lockscreen Stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 pb-10">
        {/* PHASE 1: COOLING (UNLOAD -> BREATHE) */}
        {session.phase === 'COOLING' && coolingProgress && (
          <div className="flex w-full max-w-xl flex-col items-center">
            {coolingProgress.subPhase === 'UNLOAD' ? (
              <div className="w-full rounded-3xl border border-white/[0.08] bg-[#10141f]/90 p-7 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#7aa2f7]">
                    <Feather className="h-4 w-4" />
                    <span className="text-xs font-medium tracking-wider uppercase">
                      {pick('冷静期 · 阶段一：思维卸载', 'Cooling · Step 1: Mind Unload')}
                    </span>
                  </div>
                  <span className="tabular-nums text-xs text-slate-400">
                    {pick(
                      `本阶段剩余 ${formatMMSS(coolingProgress.remainingSubPhaseSec)} · 总剩余 ${formatMMSS(coolingProgress.remainingTotalSec)}`,
                      `Step ${formatMMSS(coolingProgress.remainingSubPhaseSec)} · Total ${formatMMSS(coolingProgress.remainingTotalSec)}`,
                    )}
                  </span>
                </div>

                <h1 className="mt-4 text-xl font-medium text-slate-100">
                  {pick('把脑子里还在打转的点子倒出来', 'Empty the ideas still spinning in your head')}
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  {pick(
                    '无需解锁电脑，内容会自动存进本地 Markdown 灵感箱，明天打开直接续上。',
                    'No need to unlock. Notes save directly to your local Markdown inbox for tomorrow morning.',
                  )}
                </p>

                <textarea
                  value={unloadText}
                  onChange={(e) => setUnloadText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveUnload();
                    }
                  }}
                  rows={5}
                  placeholder={pick(
                    '写下下一条 Prompt、想调的参数或突发灵感…（Ctrl+Enter 投递）',
                    'Drop tomorrow’s prompt, tweaks, or sudden ideas… (Ctrl+Enter to drop)',
                  )}
                  className="mt-4 w-full resize-none rounded-2xl border border-white/10 bg-[#080a10] p-4 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/60 select-text"
                  autoFocus
                />

                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-emerald-300/90">
                    {unloadSavedCount > 0
                      ? pick(`今晚已安全投递 ${unloadSavedCount} 条灵感`, `${unloadSavedCount} idea(s) safely saved tonight`)
                      : pick('投递后立刻落盘保存', 'Saved to disk immediately')}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void window.zaodianApi.skipUnload()}
                      className="rounded-xl border border-white/10 px-3.5 py-2 text-xs text-slate-300 transition hover:border-white/20 hover:text-white"
                    >
                      {pick('已清空，进入呼吸引导', 'Done, Start Breathing')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveUnload()}
                      disabled={!unloadText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7aa2f7] px-4 py-2 text-xs font-medium text-slate-950 transition hover:bg-[#91b4ff] disabled:opacity-40"
                    >
                      {pick('投递灵感', 'Drop Idea')}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center">
                <span className="text-xs tracking-[0.2em] text-slate-400 uppercase">
                  {pick('冷静期 · 神经降频 · ', 'Cooling · Wind Down · ')}
                  {getBreathingPatternLocalized(settings.breathingPreset, lang).label}
                </span>

                {/* Smooth Animated Breathing Ring */}
                <div className="relative my-10 flex h-64 w-64 items-center justify-center">
                  <div
                    className="absolute h-56 w-56 rounded-full bg-[#7aa2f7]/15 blur-2xl transition-transform ease-in-out"
                    style={{
                      transform: `scale(${breathCycleState.scale})`,
                      transitionDuration:
                        breathCycleState.stage === 'inhale'
                          ? `${pattern.inhaleSec}s`
                          : breathCycleState.stage === 'exhale'
                            ? `${pattern.exhaleSec}s`
                            : '0.6s',
                    }}
                  />
                  <div
                    className="flex h-44 w-44 flex-col items-center justify-center rounded-full border border-[#7aa2f7]/40 bg-[#101625]/80 shadow-[0_0_50px_rgba(122,162,247,0.14)] transition-transform ease-in-out"
                    style={{
                      transform: `scale(${breathCycleState.scale})`,
                      transitionDuration:
                        breathCycleState.stage === 'inhale'
                          ? `${pattern.inhaleSec}s`
                          : breathCycleState.stage === 'exhale'
                            ? `${pattern.exhaleSec}s`
                            : '0.6s',
                    }}
                  >
                    <span className="text-xl font-medium tracking-wider text-slate-100">
                      {breathCycleState.label}
                    </span>
                    <span className="tabular-nums mt-1 text-xs text-[#7aa2f7]">
                      {breathCycleState.secLeft} {pick('秒', 's')}
                    </span>
                  </div>
                </div>

                <div className="tabular-nums text-3xl font-light tracking-widest text-slate-200">
                  {formatMMSS(coolingProgress.remainingTotalSec)}
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {pick(
                    '离开键盘，放松肩颈与下颌；倒计时结束后将自动静音进入晚安状态。',
                    'Hands off the keyboard, relax your shoulders & jaw. Audio fades gently into sleep mute when done.',
                  )}
                </p>

                {/* Quick audio toggles & track switcher inside cooling screen */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  {(
                    [
                      'mandarin_breathing',
                      'mandarin_bodyscan',
                      'piano_gymnopedie',
                      'synth_chime',
                      ...(settings.audio.customAudioFileName ? (['custom'] as const) : []),
                    ] as CoolingAudioTrackId[]
                  ).map((tid) => {
                    const shortLabel =
                      tid === 'custom'
                        ? settings.audio.customAudioLabel ?? pick('自定义音频', 'Custom Audio')
                        : getCoolingTrackMetaLocalized(tid, lang).shortLabel;
                    const selected =
                      settings.audio.enableBreathingAudio && activeTrackId === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() =>
                          void window.zaodianApi.updateSettings({
                            audio: {
                              ...settings.audio,
                              enableBreathingAudio: true,
                              coolingAudioTrack: tid,
                            },
                          })
                        }
                        className={`rounded-full border px-3 py-1.5 text-xs transition ${
                          selected
                            ? 'border-[#7aa2f7]/50 bg-[#7aa2f7]/18 text-[#c2d7ff]'
                            : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
                        }`}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      void window.zaodianApi.updateSettings({
                        audio: {
                          ...settings.audio,
                          enableBreathingAudio: !settings.audio.enableBreathingAudio,
                        },
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                      !settings.audio.enableBreathingAudio
                        ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {settings.audio.enableBreathingAudio
                      ? pick('暂停引导音', 'Pause Audio')
                      : pick('开启引导音', 'Resume Audio')}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void window.zaodianApi.updateSettings({
                        audio: {
                          ...settings.audio,
                          enableAmbientNoise: !settings.audio.enableAmbientNoise,
                        },
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                      settings.audio.enableAmbientNoise
                        ? 'border-[#7aa2f7]/40 bg-[#7aa2f7]/15 text-[#a9c4ff]'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Waves className="h-3.5 w-3.5" />
                    {pick(
                      `白噪音：${settings.audio.enableAmbientNoise ? '开' : '关'}`,
                      `Rain Noise: ${settings.audio.enableAmbientNoise ? 'On' : 'Off'}`,
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-9 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => void window.zaodianApi.skipCoolingToReady()}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-2 text-xs text-emerald-200/90 transition hover:border-emerald-400/45 hover:bg-emerald-400/15"
              >
                <Power className="h-3.5 w-3.5" />
                {pick(
                  '已经很困？跳过引导，直接睡眠 / 休眠 / 关机',
                  'Already sleepy? Skip guide & Sleep / Hibernate / Shut Down',
                )}
              </button>

              <button
                type="button"
                onClick={() => void window.zaodianApi.startInterrogation()}
                className="text-xs text-slate-500 underline-offset-4 transition hover:text-slate-300 hover:underline"
              >
                {pick(
                  '仍有急事，申请退出锁屏（需通过清醒拷问）',
                  'Urgent task? Request unlock (requires sober interrogation)',
                )}
              </button>
            </div>
          </div>
        )}

        {/* PHASE 2: LOCKED_READY (5 min cooling finished, NOT auto-unlocked!) */}
        {session.phase === 'LOCKED_READY' && (
          <div className="night-complete flex w-full max-w-lg flex-col items-center text-center">
            {night.enabled ? (
              <div className="night-ready" aria-hidden="true">
                <span className="night-sprite night-cat" />
                <span className="night-sprite night-dream" />
                <CheckCircle2 size={22} />
              </div>
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
            )}
            <h1 className="mt-5 text-2xl font-medium text-slate-100">
              {pick('5 分钟冷静期已完成', 'Cooling Period Complete')}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {volume.muted
                ? pick(
                    '系统音量已自动静音——AI 负责卷，人负责睡，把好身体留给更强的模型。',
                    'System audio is muted—AI grinds, humans sleep. Save a healthier you for stronger models.',
                  )
                : pick(
                    '大脑已平稳降频，现在就关屏去睡，把饱满的精力留给明天的自己和更强的模型。',
                    'Your mind has wound down. Power off now and save your energy for tomorrow.',
                  )}
            </p>

            <div className="mt-7 flex w-full flex-col gap-3">
              <button
                type="button"
                onClick={async () => {
                  setPowerNotice(null);
                  const res = await window.zaodianApi.sleepSystemNow();
                  if (!res.ok && res.reason) setPowerNotice(res.reason);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7aa2f7] py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-[#94b6ff]"
              >
                <Power className="h-4 w-4" />
                {pick('立刻睡眠（秒醒 · 保留全部窗口）', 'Sleep Now (Instant wake · Keeps windows)')}
              </button>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    setPowerNotice(null);
                    const res = await window.zaodianApi.hibernateSystemNow();
                    if (!res.ok && res.reason) setPowerNotice(res.reason);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                  title={pick('将内存写入硬盘后彻底断电，次日开机恢复全部窗口', 'Save RAM to disk and power off completely')}
                >
                  <Moon className="h-3.5 w-3.5 text-[#7aa2f7]" />
                  {pick('休眠断电', 'Hibernate')}
                </button>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.enterSleepMonitoring()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  {pick('保持静音锁屏', 'Stay Locked')}
                </button>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.lockWorkstationNow()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {pick('系统锁屏', 'Lock Windows')}
                </button>
              </div>
              <ScheduledSleepCard now={state.now} />
              <div className="flex items-center justify-center pt-1">
                {!confirmingShutdown ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingShutdown(true)}
                    className="text-xs text-slate-500 transition hover:text-rose-300"
                  >
                    {pick('全部进度已保存，直接彻底关机…', 'Everything saved — Shut Down PC…')}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs">
                    <span className="text-rose-200">
                      {pick('关机会关闭所有未保存窗口，确认关机？', 'Shutting down closes all unsaved windows. Confirm?')}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmingShutdown(false);
                        const res = await window.zaodianApi.shutdownSystemNow();
                        if (!res.ok && res.reason) setPowerNotice(res.reason);
                      }}
                      className="rounded-lg bg-rose-500 px-2.5 py-1 font-semibold text-white hover:bg-rose-400"
                    >
                      {pick('确认关机', 'Shut Down')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingShutdown(false)}
                      className="rounded-lg border border-white/15 px-2.5 py-1 text-slate-300 hover:text-white"
                    >
                      {pick('取消', 'Cancel')}
                    </button>
                  </div>
                )}
              </div>
              {powerNotice && (
                <p className="text-xs text-amber-300">{powerNotice}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void window.zaodianApi.startInterrogation()}
              className="mt-8 text-xs text-slate-500 underline-offset-4 transition hover:text-slate-300 hover:underline"
            >
              {pick('我还是想继续用电脑（进入清醒拷问）', 'Still need the PC (Enter Sober Interrogation)')}
            </button>
          </div>
        )}

        {/* PHASE 3: SNOOZE_LOCKED (Commitment Replay Spotlight!) */}
        {session.phase === 'SNOOZE_LOCKED' && (
          <div className="flex w-full max-w-xl flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1 text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {pick(
                `今晚第 ${session.snoozeCount} 次贪睡到期 · 累计透支 ${session.overdraftMinutes} 分钟`,
                `Snooze #${session.snoozeCount} ended · ${session.overdraftMinutes}m overdraft tonight`,
              )}
            </div>

            <h1 className="mt-5 text-xl font-normal text-slate-400">
              {pick(
                '时间到了。十几分钟前你亲手写下只做这一件事：',
                'Time is up. Earlier you promised to finish only this one thing:',
              )}
            </h1>

            <blockquote className="mt-5 w-full rounded-3xl border border-amber-400/25 bg-[#141722] px-7 py-6 text-2xl font-medium leading-relaxed text-amber-100 shadow-2xl">
              “{lastSnooze?.commitment ?? pick('完成最后收尾并立刻睡觉', 'Wrap up and go straight to bed')}”
            </blockquote>

            <p className="mt-4 text-sm text-slate-400">
              {pick('做完了吗？别顺手再开新坑了。', 'Is it done? Resist starting anything new.')}
            </p>

            <div className="mt-8 flex w-full flex-col gap-3">
              <button
                type="button"
                onClick={() => void window.zaodianApi.sleepSystemNow(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400/90 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
              >
                <Power className="h-4 w-4" />
                {pick('做完了，立刻静音睡眠去睡', 'Done — Mute & Sleep Now')}
              </button>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.hibernateSystemNow(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                >
                  {pick('做完了，休眠断电', 'Done — Hibernate')}
                </button>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.enterSleepMonitoring(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                >
                  {pick('做完了，保持静音锁屏', 'Done — Stay Locked')}
                </button>
              </div>
              <ScheduledSleepCard now={state.now} markLastCommitmentDone />
            </div>

            <button
              type="button"
              onClick={() => void window.zaodianApi.startInterrogation()}
              className="mt-8 text-xs text-rose-300/80 underline-offset-4 transition hover:text-rose-200 hover:underline"
            >
              {pick(
                `还没收尾完，再次申请续命（门槛将升级至第 ${state.nextSnoozeTier.tierIndex} 阶）`,
                `Not done yet — Request another snooze (escalates to Tier ${state.nextSnoozeTier.tierIndex})`,
              )}
            </button>
          </div>
        )}

        {/* PHASE 4: INTERROGATING (Sober Interrogation + Reality Shock + Forced Cooldown) */}
        {session.phase === 'INTERROGATING' && session.activeInterrogation && (
          <div className="w-full max-w-2xl">
            {/* Reality Data Shock Banner */}
            <div className="mb-5 rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] p-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
                  <Flame className="h-3.5 w-3.5" />
                  {pick('现实状态提示', 'Reality Check')}
                </span>
                <span className="tabular-nums text-slate-200">
                  {pick('连续熬夜：', 'Late streak: ')}
                  <strong className="text-rose-300">
                    {pick(`${stats.currentLateNightStreak} 晚`, `${stats.currentLateNightStreak}d`)}
                  </strong>
                </span>
                <span className="tabular-nums text-slate-200">
                  {pick('今晚已贪睡：', 'Snoozes tonight: ')}
                  <strong className="text-amber-300">
                    {pick(`${session.snoozeCount} 次`, `${session.snoozeCount}`)}
                  </strong>
                  {pick(`（透支 ${session.overdraftMinutes} 分钟）`, ` (${session.overdraftMinutes}m overdraft)`)}
                </span>
                <span className="tabular-nums text-slate-200">
                  {pick('本周累计透支：', '7d overdraft: ')}
                  <strong className="text-amber-300">
                    {pick(`${stats.weeklyOverdraftMinutes} 分钟`, `${stats.weeklyOverdraftMinutes}m`)}
                  </strong>
                </span>
              </div>
              {stats.latestTiredQuote && (
                <p className="mt-2 border-t border-rose-400/15 pt-2 text-xs text-rose-200/90">
                  {pick('疲惫时的你曾留话：「', 'Exhausted you left this note: “')}
                  {stats.latestTiredQuote.text}
                  {pick('」', '”')}
                </p>
              )}
            </div>

            {/* Forced Silent Cooldown Wait after submitting Tier 2/3 answers */}
            {session.activeInterrogation.waitEndsAt ? (
              <div className="flex flex-col items-center rounded-3xl border border-white/10 bg-[#10141f] p-10 text-center">
                <ShieldAlert className="h-10 w-10 text-amber-300" />
                <h2 className="mt-4 text-xl font-medium text-slate-100">
                  {pick('回答已归档 · 强制静默冷却中', 'Answers Logged · Mandatory Silent Cooldown')}
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-400">
                  {pick(
                    '连续续命会触发强制空白等待。什么也别干，就静坐着问自己最后一遍：真的非熬不可吗？',
                    'Repeated snoozes require a silent pause. Sit still and ask yourself once more: is this truly worth staying up for?',
                  )}
                </p>
                <div className="tabular-nums mt-7 text-5xl font-light text-amber-200">
                  {formatMMSS((session.activeInterrogation.waitEndsAt - state.now) / 1000)}
                </div>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.enterSleepMonitoring()}
                  className="mt-8 rounded-2xl bg-emerald-400/90 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
                >
                  {pick('我清醒了，不等了，现在去睡', 'I’m awake to it — Go to Sleep Now')}
                </button>
              </div>
            ) : (
              <div className="rounded-3xl border border-white/[0.08] bg-[#10141f]/95 p-6 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-medium text-slate-100">
                      {pick('清醒拷问', 'Sober Interrogation')}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {pick(
                        `必须逐题亲手输入回答（每题至少 ${session.activeInterrogation.minCharsPerAnswer} 个有效字，已禁用复制粘贴与重复灌水）。`,
                        `Type honest answers manually (min ${session.activeInterrogation.minCharsPerAnswer} chars each; paste & filler spam disabled).`,
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void window.zaodianApi.cancelInterrogation()}
                    className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/[0.06]"
                  >
                    {pick('算了，回去睡觉', 'Never Mind, Sleep')}
                  </button>
                </div>

                {pasteWarning && (
                  <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    {pasteWarning}
                  </div>
                )}

                <div className="mt-4 space-y-4">
                  {session.activeInterrogation.questions.map((q, idx) => {
                    const val = answersMap[q.id] ?? '';
                    const check = validateInterrogationAnswer(
                      val,
                      session.activeInterrogation!.minCharsPerAnswer,
                    );
                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl border border-white/[0.07] bg-[#090c12] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm leading-relaxed text-slate-200">
                            <span className="mr-1.5 text-[#7aa2f7]">{idx + 1}.</span>
                            {resolveQuestionText(q, lang)}
                          </p>
                          <span
                            className={`tabular-nums shrink-0 text-[11px] ${
                              check.valid ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          >
                            {check.effectiveLength}/{session.activeInterrogation!.minCharsPerAnswer}{' '}
                            {pick('字', 'ch')}
                          </span>
                        </div>
                        <textarea
                          value={val}
                          onChange={(e) =>
                            setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          onPaste={(e) => {
                            e.preventDefault();
                            setPasteWarning(
                              pick(
                                '已禁用粘贴，请用自己的大脑亲手写下真实回答。',
                                'Paste is disabled—type your honest answer manually.',
                              ),
                            );
                            setTimeout(() => setPasteWarning(null), 3000);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setPasteWarning(
                              pick(
                                '已禁用拖拽填充，请亲手输入回答。',
                                'Drag-and-drop is disabled—type your answer manually.',
                              ),
                            );
                            setTimeout(() => setPasteWarning(null), 3000);
                          }}
                          rows={2}
                          placeholder={pick('认真写下你的真实想法…', 'Write your honest answer…')}
                          className="mt-2.5 w-full resize-none rounded-xl border border-white/10 bg-[#0d111a] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#7aa2f7]/50 select-text"
                        />
                        {val.length > 0 && !check.valid && (
                          <p className="mt-1 text-[11px] text-amber-300/90">{check.reason}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {interrogationError && (
                  <p className="mt-3 text-xs text-rose-300">{interrogationError}</p>
                )}

                <div className="mt-5 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    {pick(
                      '所有回答将永久记入睡眠账本供白天复盘',
                      'All answers are permanently archived in your Sleep Ledger',
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSubmitInterrogation()}
                    className="rounded-xl bg-amber-400/90 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
                  >
                    {pick('提交回答并进入贪睡设定', 'Submit & Configure Snooze')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PHASE 5: SNOOZE_CONFIG (Stepped Alarm Snooze + Single-Task Commitment) */}
        {session.phase === 'SNOOZE_CONFIG' && (
          <div className="w-full max-w-lg rounded-3xl border border-white/[0.08] bg-[#10141f]/95 p-7 shadow-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              {pick(
                `第 ${state.nextSnoozeTier.tierIndex} 阶贪睡续命（不提供整晚放行）`,
                `Tier ${state.nextSnoozeTier.tierIndex} Snooze (no all-night bypass)`,
              )}
            </div>
            <h2 className="mt-3 text-xl font-medium text-slate-100">
              {pick('设定下一次锁屏倒计时与唯一收尾目标', 'Set Next Lock Timer & Single Wrap-Up Goal')}
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              {getSnoozeWarningLocalized(state.nextSnoozeTier.tierIndex, lang)}
            </p>

            <div className="mt-5">
              <label className="text-xs text-slate-400">
                {pick('选择本次续命时长', 'Select Snooze Duration')}
              </label>
              <div className="mt-2 flex gap-2.5">
                {state.nextSnoozeTier.allowedMinutes.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setSelectedSnoozeMin(mins)}
                    className={`tabular-nums flex-1 rounded-2xl border py-3 text-sm font-medium transition ${
                      selectedSnoozeMin === mins
                        ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                        : 'border-white/10 bg-[#090c12] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {pick(`${mins} 分钟`, `${mins} min`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <label className="text-xs text-slate-400">
                {pick(
                  '写下本次唯一收尾承诺（到期再次锁屏时将首屏追问）',
                  'Write your single wrap-up commitment (replayed when timer expires)',
                )}
              </label>
              <input
                type="text"
                value={commitmentText}
                onChange={(e) => setCommitmentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleConfirmSnooze();
                }}
                placeholder={pick(
                  '例如：只跑完当前这轮改动并 git commit',
                  'e.g. Finish running tests and git commit',
                )}
                className="mt-2 w-full rounded-xl border border-white/10 bg-[#090c12] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400/60 select-text"
                autoFocus
              />
            </div>

            {snoozeError && <p className="mt-2 text-xs text-rose-300">{snoozeError}</p>}

            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void window.zaodianApi.enterSleepMonitoring()}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.06]"
              >
                {pick('放弃续命，现在就睡', 'Cancel & Sleep Now')}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSnooze()}
                className="rounded-xl bg-amber-400/90 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
              >
                {pick(`确认并解锁 ${selectedSnoozeMin} 分钟`, `Unlock for ${selectedSnoozeMin}m`)}
              </button>
            </div>
          </div>
        )}

        {/* PHASE 6: SLEEP_MONITORING (Dim Quiet Overnight Lock) */}
        {session.phase === 'SLEEP_MONITORING' && (
          <div className="night-watch flex w-full max-w-lg flex-col items-center text-center">
            {night.enabled ? (
              <div key={guarding ? 'guard' : 'rest'} className="night-monitor" data-guarding={guarding || undefined} data-compact={showMonitorTimerPicker || undefined}>
                <NightRoom sleeping={!guarding} />
              </div>
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.02] text-slate-500">
                <Moon className="h-9 w-9" />
              </div>
            )}
            <div className="tabular-nums mt-6 text-5xl font-light tracking-widest text-slate-300/85">
              {formatClock(state.now)}
            </div>
            <p className="mt-3 text-sm text-slate-400">
              {pick(
                `晚安 · 静置睡眠监控中（已静置 ${Math.floor(sleepElapsedMin / 60)} 小时 ${sleepElapsedMin % 60} 分钟）`,
                `Goodnight · Overnight Monitoring (${Math.floor(sleepElapsedMin / 60)}h ${sleepElapsedMin % 60}m idle)`,
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {!volume.muted
                ? pick('可点击右上角快速静音，安心去睡', 'Use top-right control to mute audio')
                : guarding
                  ? pick('系统已静音，AI 后台继续卷，你先睡个好觉', 'System muted—AI keeps grinding while you rest')
                  : pick('系统已静音。今晚就到这里，晚安。', 'System muted for uninterrupted sleep. Goodnight.')}
            </p>

            {/* Scheduled Delayed Power Action Status Pill */}
            {session.scheduledSleepAt != null && !session.scheduledSleepTriggered && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#7aa2f7]/30 bg-[#7aa2f7]/10 px-4 py-2.5 text-xs text-[#a9c4ff]">
                <Timer className="h-4 w-4 shrink-0" />
                <span className="tabular-nums">
                  {pick(
                    `后台任务护航中 · 将于 ${formatClock(session.scheduledSleepAt)} 自动${getPowerActionLabel(session.scheduledPowerAction ?? 'sleep', lang)}（剩余 ${formatMMSS((session.scheduledSleepAt - state.now) / 1000)}）`,
                    `Task guard active · Auto ${getPowerActionLabel(session.scheduledPowerAction ?? 'sleep', lang)} at ${formatClock(session.scheduledSleepAt)} (${formatMMSS((session.scheduledSleepAt - state.now) / 1000)} left)`,
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.cancelScheduledSleep()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-0.5 text-[11px] text-slate-200 transition hover:bg-white/10"
                >
                  <X className="h-3 w-3" />
                  {pick('取消定时', 'Cancel')}
                </button>
              </div>
            )}

            {session.scheduledSleepTriggered && session.isSimulation && (
              <div className="mt-5 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">
                {pick(
                  `演练模式：定时${getPowerActionLabel(session.scheduledPowerAction ?? 'sleep', lang)}倒计时已到达（演练不实际关闭电源）`,
                  `Drill mode: Scheduled ${getPowerActionLabel(session.scheduledPowerAction ?? 'sleep', lang)} timer reached (power action skipped in drill).`,
                )}
              </div>
            )}

            {sleepMessage && (
              <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                {sleepMessage}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  setSleepMessage(null);
                  const res = await window.zaodianApi.wakeAndSettle();
                  if (!res.ok) {
                    setSleepMessage(
                      res.reason ?? pick('尚未达到夜间静置时长', 'Minimum sleep duration not reached yet'),
                    );
                  }
                }}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-5 py-2.5 text-xs text-slate-200 transition hover:bg-white/[0.08]"
              >
                {pick('早安 · 结算昨晚并解锁', 'Good Morning · Settle & Unlock')}
              </button>
              <button
                type="button"
                onClick={() => void window.zaodianApi.sleepSystemNow()}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-400 transition hover:text-slate-200"
              >
                {pick('立刻睡眠', 'Sleep Now')}
              </button>
              <button
                type="button"
                onClick={() => void window.zaodianApi.hibernateSystemNow()}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-400 transition hover:text-slate-200"
              >
                {pick('休眠断电', 'Hibernate')}
              </button>
              {(!session.scheduledSleepAt || session.scheduledSleepTriggered) && (
                <button
                  type="button"
                  onClick={() => setShowMonitorTimerPicker((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-400 transition hover:border-[#7aa2f7]/40 hover:text-[#a9c4ff]"
                >
                  <Timer className="h-3.5 w-3.5" />
                  {showMonitorTimerPicker
                    ? pick('收起定时电源', 'Hide Timer')
                    : pick('设定定时睡眠/关机', 'Schedule Power')}
                </button>
              )}
            </div>

            {showMonitorTimerPicker &&
              (!session.scheduledSleepAt || session.scheduledSleepTriggered) && (
                <div className="mt-4 w-full">
                  <ScheduledSleepCard
                    now={state.now}
                    compact
                    onScheduled={() => setShowMonitorTimerPicker(false)}
                  />
                </div>
              )}

            <button
              type="button"
              onClick={() => void window.zaodianApi.startInterrogation()}
              className="mt-8 text-xs text-slate-600 underline-offset-4 transition hover:text-slate-400 hover:underline"
            >
              {pick('提前申请退出锁屏（需通过清醒拷问）', 'Request early unlock (requires sober interrogation)')}
            </button>
          </div>
        )}
      </main>

      {/* Persistent Inspiration Drop Box across ALL lockscreen stages (except UNLOAD which already shows it centered) */}
      {!(session.phase === 'COOLING' && coolingProgress?.subPhase === 'UNLOAD') && (
        <PersistentInspirationDock
          tonightCount={
            state.inspirations.filter((n) => n.nightKey === session.nightKey).length
          }
        />
      )}

      {/* Ultra-subtle Bottom-Right Emergency Escape Trigger (5 rapid clicks) */}
      <footer className="z-20 flex items-center justify-between px-8 py-4 text-[11px] text-slate-600">
        <span>
          {pick(
            'Ctrl+Alt+Del 始终保留系统兜底 · 物理音量键照常生效',
            'Ctrl+Alt+Del always remains available · Hardware volume keys stay active',
          )}
        </span>
        <button
          type="button"
          onClick={handleEscapeDotClick}
          className="cursor-default px-2 py-1 text-slate-700 transition hover:text-slate-500"
          title={pick('紧急逃生入口（连续点击 5 次）', 'Emergency escape (click 5 times)')}
        >
          {escapeClicks > 0
            ? pick(`紧急逃生 (${escapeClicks}/5)`, `Escape (${escapeClicks}/5)`)
            : '·'}
        </button>
      </footer>

      {/* Emergency Escape Modal */}
      {escapeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-rose-400/30 bg-[#121620] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-rose-300">
              {pick('紧急逃生通道', 'Emergency Escape')}
            </h3>
            <p className="mt-1.5 text-xs text-slate-400">
              {pick(
                '仅用于真正的突发急事。触发后将立刻卸载键盘钩子并退出锁屏，本次记录会如实标记为「紧急逃生」。',
                'For genuine emergencies only. Immediately releases the keyboard guard and exits lockscreen, logged as Escaped.',
              )}
            </p>

            {!holdUnlocked ? (
              <div className="mt-5">
                <button
                  type="button"
                  onMouseDown={startHold}
                  onMouseUp={cancelHold}
                  onMouseLeave={cancelHold}
                  className="relative w-full overflow-hidden rounded-2xl border border-rose-400/30 bg-rose-500/10 py-3.5 text-xs font-medium text-rose-200"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-rose-500/25 transition-all"
                    style={{ width: `${holdProgress}%` }}
                  />
                  <span className="relative z-10">
                    {pick(
                      `按住此处 5 秒解锁应急码 (${Math.round(holdProgress)}%)`,
                      `Hold for 5 seconds to reveal code (${Math.round(holdProgress)}%)`,
                    )}
                  </span>
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#080a10] py-3 text-center">
                  <div className="text-[11px] text-slate-500">
                    {pick('请输入以下 8 位应急码', 'Enter this 8-character code')}
                  </div>
                  <div className="tabular-nums mt-1 font-mono text-2xl font-semibold tracking-[0.25em] text-rose-200">
                    {state.emergencyCode}
                  </div>
                </div>
                <input
                  type="text"
                  value={escapeInput}
                  onChange={(e) => setEscapeInput(e.target.value.toUpperCase())}
                  placeholder={pick('输入 8 位应急码', 'Type 8-character code')}
                  className="w-full rounded-xl border border-white/10 bg-[#080a10] px-3.5 py-2.5 text-center font-mono text-sm tracking-widest text-slate-100 outline-none focus:border-rose-400/50 select-text"
                  autoFocus
                />
                {escapeError && <p className="text-xs text-rose-300">{escapeError}</p>}
                <button
                  type="button"
                  onClick={() => void handleEscapeSubmit()}
                  className="w-full rounded-xl bg-rose-500/90 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-400"
                >
                  {pick('确认紧急退出锁屏', 'Confirm Emergency Unlock')}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setEscapeModalOpen(false)}
              className="mt-4 w-full rounded-xl border border-white/10 py-2 text-xs text-slate-400 transition hover:text-slate-200"
            >
              {pick('取消，返回锁屏', 'Cancel & Stay Locked')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
