import React, { useEffect } from 'react';
import {
  Check,
  Clock,
  Coffee,
  Droplets,
  Eye,
  Footprints,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import type { DesktopAppState } from '../../../shared/ipc.js';
import { useI18n } from '../i18n.js';

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function formatDurationLabel(sec: number, isEn: boolean): string {
  if (sec < 60) return isEn ? `${sec}s` : `${sec} 秒`;
  const m = Math.round(sec / 60);
  return isEn ? `${m}m` : `${m} 分钟`;
}

/**
 * 白天中场休整提醒浮窗（右下角非抢焦点）：
 * - 用户正在高频打字时先呈现极简小胶囊（不打断心流）
 * - 停手数秒或点击胶囊后平滑展开三步微清单卡片（护眼 / 起身 / 喝水）
 * - 连续推迟 >= 2 次时边框柔和转为琥珀暖黄，温和提醒真实连续用屏时长
 */
export const DaytimePromptView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { isEn, pick } = useI18n();
  const { daytime, daytimeSummary, settings } = state;
  const isLong = daytimeSummary.nextBreakKind === 'long';
  const isAmber = daytimeSummary.isAmberUrgent;
  const durationLabel = formatDurationLabel(daytimeSummary.currentBreakDurationSec, isEn);

  // Compact flow-safe pill while user is actively typing
  if (!daytime.promptExpanded) {
    return (
      <div className="flex h-screen w-screen items-center justify-center p-1.5">
        <button
          type="button"
          onClick={() => void window.zaodianApi.expandDaytimePrompt()}
          className={`flex w-full items-center justify-between gap-2.5 rounded-full border px-4 py-2 text-left shadow-2xl backdrop-blur-xl transition ${
            isAmber
              ? 'border-amber-400/40 bg-[#181410]/95 text-amber-200'
              : isLong
                ? 'border-teal-400/35 bg-[#0f171c]/95 text-teal-200'
                : 'border-[#7aa2f7]/35 bg-[#121620]/95 text-[#c2d7ff]'
          }`}
        >
          <span className="flex items-center gap-2 text-xs font-medium">
            {isLong ? (
              <Coffee className="h-3.5 w-3.5 shrink-0 text-[#73daca]" />
            ) : (
              <Eye className="h-3.5 w-3.5 shrink-0 text-[#7aa2f7]" />
            )}
            <span>
              {isLong
                ? pick(`该长休息了（${durationLabel}）`, `Long break due (${durationLabel})`)
                : pick(`短休护眼（${durationLabel}）`, `Eye break (${durationLabel})`)}
            </span>
          </span>
          <span className="text-[11px] opacity-70">
            {pick('停手自动展开', 'Expands on pause')}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center p-2">
      <div
        className={`flex h-full w-full flex-col justify-between rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${
          isAmber
            ? 'border-amber-400/40 bg-[#15141a]/96'
            : isLong
              ? 'border-[#73daca]/35 bg-[#10171d]/96'
              : 'border-[#7aa2f7]/30 bg-[#121620]/96'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-xl ${
                  isAmber
                    ? 'bg-amber-400/15 text-amber-300'
                    : isLong
                      ? 'bg-[#73daca]/15 text-[#73daca]'
                      : 'bg-[#7aa2f7]/15 text-[#7aa2f7]'
                }`}
              >
                {isLong ? (
                  <Coffee className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      isAmber
                        ? 'text-amber-300'
                        : isLong
                          ? 'text-[#73daca]'
                          : 'text-[#a9c4ff]'
                    }`}
                  >
                    {isLong
                      ? pick(`长休息 · 彻底放松 ${durationLabel}`, `Long Break · Full Reset (${durationLabel})`)
                      : pick(`短休息 · 不打断心流 ${durationLabel}`, `Short Break · Flow-Safe (${durationLabel})`)}
                  </span>
                  {daytime.isSimulation && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {pick('预览', 'Preview')}
                    </span>
                  )}
                </div>
                <div className="tabular-nums text-[11px] text-slate-400">
                  {daytimeSummary.continuousSittingMinutes > 0
                    ? pick(
                        `已连续用屏 ${daytimeSummary.continuousSittingMinutes} 分钟`,
                        `${daytimeSummary.continuousSittingMinutes}m continuous screen time`,
                      )
                    : pick(
                        `周期第 ${daytimeSummary.roundInCycle}/${daytimeSummary.longBreakEveryRounds} 轮`,
                        `Round ${daytimeSummary.roundInCycle}/${daytimeSummary.longBreakEveryRounds}`,
                      )}
                  {daytime.snoozeCount > 0 &&
                    pick(` · 已推迟 ${daytime.snoozeCount} 次`, ` · Snoozed ${daytime.snoozeCount}x`)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void window.zaodianApi.skipDaytimePrompt()}
              className="rounded-lg p-1 text-slate-500 transition hover:bg-white/5 hover:text-slate-300"
              title={pick('关闭提醒（记为未休息，保留当前轮次）', 'Dismiss (marks as skipped, keeps round)')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Unified micro-checklist */}
          <div className="mt-3 space-y-1.5 rounded-xl border border-white/[0.06] bg-[#0b0d12]/80 px-3 py-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 shrink-0 text-[#7aa2f7]" />
              <span>
                {isLong
                  ? pick('离开屏幕远眺或闭目养神，让视觉神经彻底降噪', 'Step away and rest your eyes to fully decompress')
                  : pick('抬头远眺窗外或闭眼 20 秒，眨眼放松睫状肌', 'Look 20 ft away or close your eyes for 20 seconds')}
              </span>
            </div>
            {isLong && (
              <div className="flex items-center gap-2">
                <Footprints className="h-3.5 w-3.5 shrink-0 text-[#73daca]" />
                <span>
                  {pick('起身离开工位走动，转动肩颈、伸展腰背', 'Stand up, walk around, and stretch your shoulders & back')}
                </span>
              </div>
            )}
            {daytimeSummary.showHydration && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span>
                    {isLong
                      ? pick('顺手去接满一杯温水', 'Refill a cup of water')
                      : pick('顺手喝几口水', 'Take a sip of water')}
                    {isEn ? ' (' : '（今日 '}
                    <span className="tabular-nums text-sky-300">
                      {daytime.today.waterCups}/{settings.daytime.dailyWaterTargetCups}
                    </span>
                    {isEn ? ' cups)' : ' 杯）'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void window.zaodianApi.addWaterCup(1)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium transition ${
                    daytime.hydratedThisBreak
                      ? 'bg-emerald-400/15 text-emerald-300'
                      : 'bg-sky-400/15 text-sky-300 hover:bg-sky-400/25'
                  }`}
                >
                  {daytime.hydratedThisBreak ? (
                    <>
                      <Check className="h-3 w-3" />
                      {pick('已喝', 'Done')}
                    </>
                  ) : (
                    pick('+1 杯', '+1 Cup')
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void window.zaodianApi.startDaytimeRest(daytime.currentBreakKind)}
            className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-950 transition ${
              isLong
                ? 'bg-[#73daca] hover:bg-[#8de7da]'
                : 'bg-[#7aa2f7] hover:bg-[#91b4ff]'
            }`}
          >
            {pick(`现在休整（${durationLabel}）`, `Start Break (${durationLabel})`)}
          </button>
          <button
            type="button"
            onClick={() => void window.zaodianApi.snoozeDaytimePrompt()}
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08]"
          >
            <Clock className="h-3 w-3" />
            +{settings.daytime.snoozeMinutes}m
          </button>
          <button
            type="button"
            onClick={() => void window.zaodianApi.skipDaytimePrompt()}
            className="rounded-xl border border-white/[0.07] px-2.5 py-2 text-xs text-slate-400 transition hover:text-slate-200"
            title={pick('记为未休息，轮次不推进', 'Record as skipped without advancing round')}
          >
            {pick('暂不休', 'Skip')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const DaytimeRestView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  const { daytime, daytimeSummary, settings } = state;
  const isLong = daytime.currentBreakKind === 'long';
  const isMini = settings.daytime.displayMode === 'mini';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void window.zaodianApi.endDaytimeRest();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isMini) {
    return (
      <div className="flex h-screen w-screen items-center justify-center p-2">
        <div
          className={`flex h-full w-full flex-col justify-between rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${
            isLong
              ? 'border-[#73daca]/35 bg-[#0e151b]/95'
              : 'border-[#7aa2f7]/35 bg-[#111520]/95'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`flex items-center gap-1.5 text-xs font-semibold ${
                isLong ? 'text-[#73daca]' : 'text-[#a9c4ff]'
              }`}
            >
              {isLong ? <Coffee className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {isLong
                ? pick('长休息 · 彻底放松', 'Long Break · Full Reset')
                : pick('短休息 · 远眺护眼', 'Short Break · Eye Rest')}
            </span>
            <button
              type="button"
              onClick={() => void window.zaodianApi.endDaytimeRest()}
              className="rounded-lg px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-slate-200"
            >
              {pick('结束', 'End')}
            </button>
          </div>

          <div className="flex items-baseline justify-between">
            <div className="tabular-nums text-4xl font-light tracking-tight text-slate-100">
              {formatMMSS(daytimeSummary.restRemainingSec)}
            </div>
            {daytimeSummary.showHydration && (
              <button
                type="button"
                onClick={() => void window.zaodianApi.addWaterCup(1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3 py-1.5 text-xs text-sky-300 transition hover:bg-sky-400/20"
              >
                <Droplets className="h-3.5 w-3.5" />
                {daytime.hydratedThisBreak
                  ? pick('已喝一杯', 'Hydrated')
                  : pick('顺手喝水 +1', 'Water +1')}
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-400">
            {isLong
              ? pick('起身走动、舒展肩颈，倒计时结束轻声提醒归位。', 'Walk and stretch; a soft chime will signal when time is up.')
              : pick('视线离开代码，远眺窗外 20 秒，让眼睛松一口气。', 'Look away from the screen for 20s and let your eyes relax.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center px-6 text-center select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(20, 28, 42, 0.90) 0%, rgba(8, 10, 15, 0.94) 72%)',
        backdropFilter: 'blur(14px)',
      }}
    >
      <div className="max-w-lg space-y-6">
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium ${
            isLong
              ? 'border-[#73daca]/30 bg-[#73daca]/10 text-[#73daca]'
              : 'border-[#7aa2f7]/30 bg-[#7aa2f7]/10 text-[#a9c4ff]'
          }`}
        >
          {isLong ? <Coffee className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>
            {isLong
              ? pick('彻底放松 · 长休息', 'Full Reset · Long Break')
              : pick(
                  `短休息 · 第 ${daytimeSummary.roundInCycle}/${daytimeSummary.longBreakEveryRounds} 轮`,
                  `Short Break · Round ${daytimeSummary.roundInCycle}/${daytimeSummary.longBreakEveryRounds}`,
                )}
          </span>
          {daytime.isSimulation && (
            <span className="opacity-70">{pick('（体验预览）', '(Preview)')}</span>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-medium tracking-wide text-slate-100">
            {isLong
              ? pick('离开座位走动几分钟，给大脑和身体充个电', 'Step away from your desk and recharge')
              : pick('把视线从屏幕移开，远眺窗外 20 秒', 'Look away from the screen for 20 seconds')}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {isLong
              ? pick('伸展肩颈腰背、倒杯温水走一圈；倒计时结束后会响一声轻提示音。', 'Stretch your shoulders & back, grab some water. A soft chime will play when done.')
              : pick('不用中断思路，只是让眼睛松弛一下、顺手喝口水，马上回到心流。', 'Keep your mental flow—just relax your eyes, take a sip, and return refreshed.')}
          </p>
        </div>

        <div className="tabular-nums py-2 text-7xl font-extralight tracking-tight text-slate-50">
          {formatMMSS(daytimeSummary.restRemainingSec)}
        </div>

        {/* Gentle 3-step guide */}
        <div className="grid grid-cols-3 gap-2.5 text-left">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
            <Eye className="h-4 w-4 text-[#7aa2f7]" />
            <div className="mt-1.5 text-xs font-medium text-slate-200">
              {pick('远眺护眼', 'Rest Eyes')}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {pick('看远处或闭眼深呼吸', 'Look far or close eyes')}
            </div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
            <Footprints className="h-4 w-4 text-[#73daca]" />
            <div className="mt-1.5 text-xs font-medium text-slate-200">
              {isLong ? pick('起身拉伸', 'Stand & Stretch') : pick('沉肩抬头', 'Drop Shoulders')}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {isLong
                ? pick('离开工位走动活动腰背', 'Walk around & stretch')
                : pick('放松下垂双肩与颈椎', 'Unclench neck & jaw')}
            </div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
            <Droplets className="h-4 w-4 text-sky-400" />
            <div className="mt-1.5 text-xs font-medium text-slate-200">
              {daytimeSummary.hydrationMutedForBedtime
                ? pick('临睡免催水', 'Bedtime Cutoff')
                : pick('顺手喝水', 'Hydrate')}
            </div>
            <div className="tabular-nums mt-0.5 text-[11px] text-slate-400">
              {daytimeSummary.hydrationMutedForBedtime
                ? pick('睡前减少饮水防起夜', 'Less water near bed')
                : pick(
                    `今日 ${daytime.today.waterCups}/${settings.daytime.dailyWaterTargetCups} 杯`,
                    `Today ${daytime.today.waterCups}/${settings.daytime.dailyWaterTargetCups} cups`,
                  )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {daytimeSummary.showHydration && (
            <button
              type="button"
              onClick={() => void window.zaodianApi.addWaterCup(1)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-medium transition ${
                daytime.hydratedThisBreak
                  ? 'border-emerald-400/35 bg-emerald-400/12 text-emerald-200'
                  : 'border-sky-400/30 bg-sky-400/12 text-sky-200 hover:bg-sky-400/20'
              }`}
            >
              {daytime.hydratedThisBreak ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {pick(`已记录喝水（${daytime.today.waterCups} 杯）`, `Logged (${daytime.today.waterCups} cups)`)}
                </>
              ) : (
                <>
                  <Droplets className="h-3.5 w-3.5" />
                  {pick('顺手喝了一杯（+1）', 'Drank a Cup (+1)')}
                </>
              )}
            </button>
          )}

          {isLong && (
            <button
              type="button"
              onClick={() => void window.zaodianApi.lockWorkstationForDaytime()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#73daca]/30 bg-[#73daca]/12 px-4 py-2.5 text-xs font-medium text-[#9ceee2] transition hover:bg-[#73daca]/20"
            >
              <Lock className="h-3.5 w-3.5" />
              {pick('起身离开 · 锁定 Windows', 'Step Away · Lock Windows')}
            </button>
          )}

          <button
            type="button"
            onClick={() => void window.zaodianApi.endDaytimeRest()}
            className="rounded-xl border border-white/12 bg-white/[0.06] px-5 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
          >
            {pick('提前结束，回到工作（Esc）', 'Return to Work (Esc)')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const DaytimeRestSecondaryView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  const { daytime, daytimeSummary } = state;
  const isLong = daytime.currentBreakKind === 'long';
  const d = new Date(state.now);
  const clockStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void window.zaodianApi.endDaytimeRest();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center text-center select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, rgba(16, 22, 34, 0.90) 0%, rgba(7, 9, 14, 0.95) 70%)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div className="tabular-nums text-6xl font-extralight tracking-wider text-slate-500/80">
        {clockStr}
      </div>
      <div className="tabular-nums mt-3 text-xs tracking-wide text-slate-500">
        {isLong ? pick('长休息中', 'Long break') : pick('短休息护眼中', 'Short eye break')} ·{' '}
        {pick('剩余 ', '')}
        {formatMMSS(daytimeSummary.restRemainingSec)}
        {pick('', ' left')}
      </div>
      <div className="mt-2 text-[11px] text-slate-600">
        {pick('按 Esc 随时返回工作', 'Press Esc to return to work')}
      </div>
    </div>
  );
};
