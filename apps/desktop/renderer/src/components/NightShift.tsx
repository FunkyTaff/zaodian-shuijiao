import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronsRight, MoonStar, Play, X } from 'lucide-react';
import type { DesktopSettings } from '../../../shared/ipc.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function useNightShift(settings: DesktopSettings) {
  const [reduced, setReduced] = useState(reduceMotion.matches);
  const [paused, setPaused] = useState(() => document.hidden || !document.hasFocus());
  const mode = settings.nightScene ?? 'animated';

  useEffect(() => {
    const update = () => {
      setReduced(reduceMotion.matches);
      setPaused(document.hidden || !document.hasFocus());
    };
    update();
    reduceMotion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      reduceMotion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, []);

  return {
    mode,
    enabled: mode !== 'off',
    animated: mode === 'animated' && !reduced,
    reduced,
    paused,
    intro: settings.showNightIntro ?? true,
    chime: settings.moonChime ?? true,
  };
}

type NightStyle = ReturnType<typeof useNightShift>;

// The 480 × 270 background and independent sprite strips were drawn in promo-video/room.js.
// Each strip ends with a duplicate of frame 0, so CSS steps loop without a seam.
export const NightRoom = memo(function NightRoom({
  interactive = false,
  sleeping = false,
  paused = false,
}: {
  interactive?: boolean;
  sleeping?: boolean;
  paused?: boolean;
}) {
  const room = useRef<HTMLDivElement>(null);
  const [reaction, setReaction] = useState<'cat' | 'agent' | null>(null);

  useEffect(() => {
    const target = room.current!;
    const observer = new IntersectionObserver(([entry]) => {
      target.toggleAttribute('data-onscreen', entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!reaction) return;
    const timer = window.setTimeout(() => setReaction(null), 1450);
    return () => window.clearTimeout(timer);
  }, [reaction]);

  return (
    <div
      className="night-room"
      ref={room}
      data-paused={paused || undefined}
      data-reaction={interactive ? reaction : undefined}
      data-dozing={sleeping || undefined}
      aria-hidden={interactive ? undefined : true}
    >
      <img className="night-room-base" src="./night-shift/midnight.png" alt="" draggable={false} />
      <span className="night-sprite night-agent" />
      <span className="night-sprite night-cat" />
      <span className="night-sprite night-dream" />
      <span className="night-star" />
      {interactive && (
        <>
          <button
            type="button"
            className="night-hit night-agent"
            aria-label="和夜班机器人打招呼"
            title="和夜班机器人打招呼"
            onClick={() => setReaction('agent')}
          />
          <button
            type="button"
            className="night-hit night-cat"
            aria-label="摸摸橘猫"
            title="摸摸橘猫"
            onClick={() => setReaction('cat')}
          />
          {reaction && <span key={reaction} className="night-heart" />}
        </>
      )}
    </div>
  );
});

export function NightCover({ replay, onClose }: { replay: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    // A single opening on a normal launch. A replay stays up until explicitly dismissed.
    const timer = replay ? undefined : window.setTimeout(onClose, 2350);
    const hide = () => { if (document.hidden) onClose(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [onClose, replay]);

  return (
    <dialog
      className="night-cover"
      ref={dialog}
      aria-label="早点睡觉 · 大睡理论"
      onCancel={onClose}
      onClick={onClose}
      data-replay={replay || undefined}
    >
      <NightRoom />
      <div className="night-cover-copy">
        <div className="night-brand">
          <MoonStar aria-hidden="true" />
          大睡理论 <span>THE GREAT SLEEP THEORY</span>
        </div>
        <h1>AI 负责卷，<br /><span>人负责睡。</span></h1>
        <div className="night-credit">早点睡觉 <span>Windows 防熬夜锁屏工具</span></div>
      </div>
      <button type="button" className="night-skip">
        {replay ? <><X size={14} /> 关闭封面</> : <>点击跳过 <ChevronsRight size={14} /></>}
      </button>
    </dialog>
  );
}

const modes = [['animated', '动态'], ['still', '静态'], ['off', '关闭']] as const;

export function NightPreferences({ night, onReplay }: { night: NightStyle; onReplay: () => void }) {
  return (
    <section className="night-prefs rounded-2xl border border-white/[0.08] bg-[#121620] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-medium text-slate-100">
          <MoonStar className="h-4 w-4 text-[#ffd593]" /> 像素夜班
        </h2>
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0d12] p-1" role="group" aria-label="像素夜班场景">
          {modes.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={night.mode === value}
              onClick={() => void window.zaodianApi.updateSettings({ nightScene: value })}
              className="rounded-lg px-4 py-1.5 text-xs text-slate-400 hover:text-white aria-pressed:bg-[#7aa2f7]/20 aria-pressed:text-[#bdceff]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        {night.mode === 'off'
          ? '保留简洁界面，隐藏封面和像素场景。'
          : night.reduced && night.mode === 'animated'
            ? '系统已开启减少动态效果，场景保持静止，启动时跳过封面。'
            : night.animated
              ? '点点今晚概览里的橘猫和机器人。静置锁屏时，夜景会慢慢暗下来。'
              : '保留橘猫和机器人，停止动效，启动时跳过封面。'}
      </p>
      {night.enabled && (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/[0.06] pt-3 text-xs text-slate-300">
          <label className="flex items-center gap-2 has-disabled:opacity-50">
            <input
              type="checkbox"
              disabled={!night.animated}
              checked={night.animated && night.intro}
              onChange={(e) => void window.zaodianApi.updateSettings({ showNightIntro: e.target.checked })}
              className="accent-[#7aa2f7]"
            />
            启动时显示封面
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={night.chime}
              onChange={(e) => void window.zaodianApi.updateSettings({ moonChime: e.target.checked })}
              className="accent-[#7aa2f7]"
            />
            点击月亮时播放轻音
          </label>
          <button type="button" onClick={onReplay} className="ml-auto inline-flex items-center gap-1.5 text-[#a9c4ff] hover:text-white">
            <Play size={12} /> 重看封面
          </button>
        </div>
      )}
    </section>
  );
}
