import React, { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import type { SystemVolumeState } from '@zaodian/core';
import { useI18n } from '../i18n.js';

interface SystemVolumeControlProps {
  volume: SystemVolumeState;
  compact?: boolean;
  label?: string;
}

export const SystemVolumeControl: React.FC<SystemVolumeControlProps> = ({
  volume,
  compact = false,
  label,
}) => {
  const { pick } = useI18n();
  const [localPct, setLocalPct] = useState(volume.volumePercent);
  const draggingRef = useRef(false);
  const throttleRef = useRef<number | null>(null);

  useEffect(() => {
    if (!draggingRef.current) {
      setLocalPct(volume.volumePercent);
    }
  }, [volume.volumePercent]);

  const commitVolume = (next: number) => {
    setLocalPct(next);
    if (throttleRef.current != null) {
      window.clearTimeout(throttleRef.current);
    }
    throttleRef.current = window.setTimeout(() => {
      void window.zaodianApi.setSystemVolume(next);
      if (volume.muted && next > 0) {
        void window.zaodianApi.setSystemMuted(false);
      }
    }, 30);
  };

  const toggleMute = () => {
    void window.zaodianApi.setSystemMuted(!volume.muted);
  };

  const Icon = volume.muted || localPct === 0 ? VolumeX : localPct < 45 ? Volume1 : Volume2;

  if (compact) {
    return (
      <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-[#121620]/85 px-3.5 py-1.5 backdrop-blur-md">
        <button
          type="button"
          onClick={toggleMute}
          title={volume.muted ? pick('取消系统静音', 'Unmute system audio') : pick('静音系统音量', 'Mute system audio')}
          className="flex items-center justify-center text-slate-300 transition hover:text-white"
        >
          <Icon className={`h-4 w-4 ${volume.muted ? 'text-rose-400' : 'text-[#7aa2f7]'}`} />
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={volume.muted ? 0 : localPct}
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          onMouseUp={() => {
            draggingRef.current = false;
          }}
          onChange={(e) => commitVolume(Number(e.target.value))}
          className="minimal-range w-24"
          aria-label={pick('系统音量', 'System volume')}
        />
        <span className="tabular-nums w-9 text-right text-xs text-slate-300">
          {volume.muted ? pick('静音', 'Mute') : `${localPct}%`}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{label}</span>
          <span className="tabular-nums text-slate-300">
            {volume.supported
              ? volume.muted
                ? pick('系统已静音', 'System muted')
                : pick(`Windows 系统音量 ${localPct}%`, `Windows Volume ${localPct}%`)
              : pick('未连接 Windows 音量服务', 'Windows audio bridge unavailable')}
          </span>
        </div>
      )}
      <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
        <button
          type="button"
          onClick={toggleMute}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
            volume.muted
              ? 'border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
              : 'border-white/10 bg-white/[0.04] text-[#7aa2f7] hover:bg-white/[0.08]'
          }`}
          title={volume.muted ? pick('取消静音', 'Unmute') : pick('一键静音', 'Mute')}
        >
          <Icon className="h-4 w-4" />
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={volume.muted ? 0 : localPct}
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          onMouseUp={() => {
            draggingRef.current = false;
          }}
          onChange={(e) => commitVolume(Number(e.target.value))}
          className="minimal-range flex-1"
          aria-label={pick('Windows 系统音量', 'Windows system volume')}
        />
        <button
          type="button"
          onClick={toggleMute}
          className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-300 transition hover:border-white/20 hover:text-white"
        >
          {volume.muted ? pick('恢复声音', 'Unmute') : pick('一键静音', 'Mute')}
        </button>
      </div>
    </div>
  );
};
