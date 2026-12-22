import {
  COOLING_AUDIO_TRACKS,
  resolveCoolingTrackFileName,
  type AppLanguage,
  type AudioAutomationSettings,
  type CoolingAudioTrackId,
} from '@zaodian/core';

const PIANO_BED_SRC = './audio/piano-gymnopedie.ogg';

export function resolveCoolingAudioSrc(
  trackId: CoolingAudioTrackId,
  audioSettings: AudioAutomationSettings,
  language: AppLanguage = 'zh-CN',
): { src: string | null; loop: boolean; withPianoBed: boolean } {
  if (trackId === 'synth_chime') {
    return { src: null, loop: false, withPianoBed: false };
  }
  if (trackId === 'custom') {
    if (!audioSettings.customAudioFileName) {
      return { src: null, loop: true, withPianoBed: false };
    }
    return {
      src: `zaodian-audio://local/${encodeURIComponent(audioSettings.customAudioFileName)}`,
      loop: true,
      withPianoBed: false,
    };
  }
  const meta = COOLING_AUDIO_TRACKS[trackId];
  const fileName = resolveCoolingTrackFileName(trackId, language);
  if (!meta || !fileName) return { src: null, loop: false, withPianoBed: false };
  const isVoiceGuide =
    trackId === 'mandarin_breathing' || trackId === 'mandarin_bodyscan';
  return {
    src: `./audio/${fileName}`,
    loop: meta.loop,
    withPianoBed: isVoiceGuide,
  };
}

/**
 * 冷静期音频引擎：
 * - 语音引导（中文呼吸 5分33秒 / 中文身体扫描 4分09秒）自动叠加低音量萨蒂钢琴轻音乐铺底；
 *   即使正念语音中有静默留白或语音提前结束，轻音乐也会平滑渐强续接，绝不戛然而止。
 * - 支持纯轻音乐循环、自定义本地音频、极简合成提示音与低频细雨白噪音。
 * - 最终输出音量由 Windows 系统主音量直接控制，与锁屏右上角滑块双向同步。
 */
export class BreathingAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private activeSrc: string | null = null;
  private fadeTimer: number | null = null;

  private bedEl: HTMLAudioElement | null = null;
  private bedFadeTimer: number | null = null;
  private playToken = 0;
  private fadingOut = false;

  private previewTrackId: CoolingAudioTrackId | null = null;
  private previewListeners = new Set<(trackId: CoolingAudioTrackId | null) => void>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private clearFade(): void {
    if (this.fadeTimer != null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private clearBedFade(): void {
    if (this.bedFadeTimer != null) {
      window.clearInterval(this.bedFadeTimer);
      this.bedFadeTimer = null;
    }
  }

  private fadeElementTo(
    el: HTMLAudioElement,
    targetVol: number,
    durationMs: number,
    isBed: boolean,
    onDone?: () => void,
  ): void {
    if (isBed) this.clearBedFade();
    else this.clearFade();

    const startVol = el.volume;
    if (durationMs <= 0) {
      el.volume = Math.max(0, Math.min(1, targetVol));
      onDone?.();
      return;
    }

    const started = Date.now();
    const isFadingDown = targetVol < startVol;
    const timer = window.setInterval(() => {
      const activeRef = isBed ? this.bedEl : this.audioEl;
      if (!activeRef || activeRef !== el) {
        window.clearInterval(timer);
        return;
      }
      const t = Math.min(1, (Date.now() - started) / durationMs);
      // 淡出采用人耳更自然的缓出平方曲线，避免线性淡出最后 0.3 秒“掉崖”戛然而止
      const eased = isFadingDown ? 1 - (1 - t) * (1 - t) : t * t;
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
      if (t >= 1) {
        window.clearInterval(timer);
        if (isBed) this.bedFadeTimer = null;
        else this.fadeTimer = null;
        onDone?.();
      }
    }, 30);

    if (isBed) this.bedFadeTimer = timer;
    else this.fadeTimer = timer;
  }

  private notifyPreviewListeners(): void {
    for (const fn of this.previewListeners) {
      fn(this.previewTrackId);
    }
  }

  subscribePreview(listener: (trackId: CoolingAudioTrackId | null) => void): () => void {
    this.previewListeners.add(listener);
    listener(this.previewTrackId);
    return () => {
      this.previewListeners.delete(listener);
    };
  }

  /**
   * 播放内置轻音乐 / 中文语音引导 / 自定义音频，带柔和淡入与可选钢琴铺底续接
   */
  startTrack(
    src: string,
    options?: { loop?: boolean; fadeInMs?: number; withPianoBed?: boolean },
  ): void {
    if (typeof window === 'undefined') return;
    const loop = options?.loop ?? false;
    const fadeInMs = options?.fadeInMs ?? 1200;
    const withPianoBed = options?.withPianoBed ?? false;

    if (this.audioEl && this.activeSrc === src) {
      this.audioEl.loop = loop;
      if (this.audioEl.paused) {
        void this.audioEl.play().catch(() => {});
      }
      return;
    }

    this.stopTrackImmediate();
    this.fadingOut = false;
    const token = ++this.playToken;

    const el = new Audio(src);
    el.loop = loop;
    el.volume = 0.02;

    if (withPianoBed) {
      const bed = new Audio(PIANO_BED_SRC);
      bed.loop = true;
      bed.volume = 0.01;
      this.bedEl = bed;
      void bed
        .play()
        .then(() => {
          if (this.playToken === token && this.bedEl === bed) {
            this.fadeElementTo(bed, 0.24, 1800, true);
          } else {
            try {
              bed.pause();
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    }

    el.addEventListener('ended', () => {
      if (this.playToken !== token) return;
      if (!el.loop) {
        // 若已经进入冷静期尾声慢淡出，绝不再把背景钢琴拉高
        if (this.fadingOut) return;
        // Voice guidance finished: smoothly swell background piano so it NEVER abruptly cuts to silence!
        if (this.bedEl) {
          this.fadeElementTo(this.bedEl, 0.88, 2200, true);
        } else if (this.previewTrackId !== null) {
          this.previewTrackId = null;
          this.notifyPreviewListeners();
        }
      }
    });

    this.audioEl = el;
    this.activeSrc = src;

    void el
      .play()
      .then(() => {
        if (this.playToken === token && this.audioEl === el) {
          this.fadeElementTo(el, 1.0, fadeInMs, false);
        } else {
          try {
            el.pause();
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // Ignore expected AbortError during rapid track switching
      });
  }

  isFadingOut(): boolean {
    return this.fadingOut;
  }

  stopTrack(fadeOutMs = 700, options?: { preserveActiveFade?: boolean }): void {
    this.previewTrackId = null;
    this.notifyPreviewListeners();

    const el = this.audioEl;
    const bed = this.bedEl;
    if (!el && !bed) {
      this.fadingOut = false;
      return;
    }

    // 若已经在进行更长、更柔和的尾声淡出，不被短淡出打断
    if (options?.preserveActiveFade && this.fadingOut) {
      return;
    }

    if (fadeOutMs <= 0) {
      this.stopTrackImmediate();
      return;
    }

    this.fadingOut = true;

    if (el) {
      this.fadeElementTo(el, 0, fadeOutMs, false, () => {
        if (this.audioEl === el) {
          try {
            el.pause();
            el.currentTime = 0;
            el.src = '';
          } catch {
            // ignore
          }
          this.audioEl = null;
          this.activeSrc = null;
          if (!this.bedEl) this.fadingOut = false;
        }
      });
    }

    if (bed) {
      this.fadeElementTo(bed, 0, fadeOutMs, true, () => {
        if (this.bedEl === bed) {
          try {
            bed.pause();
            bed.currentTime = 0;
            bed.src = '';
          } catch {
            // ignore
          }
          this.bedEl = null;
          if (!this.audioEl) this.fadingOut = false;
        }
      });
    }
  }

  private stopTrackImmediate(): void {
    this.playToken++;
    this.fadingOut = false;
    this.clearFade();
    this.clearBedFade();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
        this.audioEl.src = '';
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
    if (this.bedEl) {
      try {
        this.bedEl.pause();
        this.bedEl.currentTime = 0;
        this.bedEl.src = '';
      } catch {
        // ignore
      }
      this.bedEl = null;
    }
    this.activeSrc = null;
  }

  /**
   * 设置页 / 概览页一键试听或停止试听
   */
  togglePreview(
    trackId: CoolingAudioTrackId,
    audioSettings: AudioAutomationSettings,
    language: AppLanguage = 'zh-CN',
  ): void {
    if (this.previewTrackId === trackId) {
      this.stopTrack(250);
      return;
    }

    this.stopTrackImmediate();

    if (trackId === 'synth_chime') {
      this.previewTrackId = null;
      this.notifyPreviewListeners();
      this.playPhaseCue('inhale');
      return;
    }

    const { src, loop, withPianoBed } = resolveCoolingAudioSrc(
      trackId,
      audioSettings,
      language,
    );
    if (!src) {
      this.previewTrackId = null;
      this.notifyPreviewListeners();
      return;
    }

    this.previewTrackId = trackId;
    this.notifyPreviewListeners();
    this.startTrack(src, { loop, fadeInMs: 500, withPianoBed });
  }

  /**
   * 播放柔和的呼吸阶段合成提示音（synth_chime 模式）
   */
  playPhaseCue(phase: 'inhale' | 'hold' | 'exhale'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);

    osc.type = 'sine';
    osc2.type = 'triangle';

    if (phase === 'inhale') {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(293.66, now + 1.4);
      osc2.frequency.setValueAtTime(329.63, now);
      osc2.frequency.exponentialRampToValueAtTime(440, now + 1.4);
    } else if (phase === 'hold') {
      osc.frequency.setValueAtTime(293.66, now);
      osc.frequency.setValueAtTime(440, now);
    } else {
      osc.frequency.setValueAtTime(293.66, now);
      osc.frequency.exponentialRampToValueAtTime(196, now + 1.8);
      osc2.frequency.setValueAtTime(440, now);
      osc2.frequency.exponentialRampToValueAtTime(293.66, now + 1.8);
    }

    const duration = phase === 'hold' ? 0.9 : 1.9;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(phase === 'hold' ? 0.08 : 0.14, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.25, now);

    osc.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  // Five quiet notes from the film. Only explicit logo clicks call this method.
  playMoonNote(step: number): void {
    const midi = [62, 66, 69, 73, 76][step - 1];
    if (!midi || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    for (const harmonic of [1, 2]) {
      const start = now + (harmonic === 1 ? 0 : 0.024);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = frequency * harmonic;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(harmonic === 1 ? 0.035 : 0.008, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.52);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.54);
    }
  }

  /**
   * 白天中场休整卡片弹出时的柔和单音轻提醒（不刺耳、避免错过视觉浮窗）
   */
  playDaytimePromptChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now); // Soft A4

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.75);
  }

  /**
   * 白天中场休整结束时的极轻双音正弦提示音（柔和不刺耳，闭眼或起身接水时可听见）
   */
  playDaytimeEndChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 392.0, offset: 0, dur: 0.75, peak: 0.085 }, // G4
      { freq: 523.25, offset: 0.22, dur: 1.15, peak: 0.095 }, // C5
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now + n.offset);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.offset);

      gain.gain.setValueAtTime(0.0001, now + n.offset);
      gain.gain.linearRampToValueAtTime(n.peak, now + n.offset + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.offset + n.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.offset);
      osc.stop(now + n.offset + n.dur + 0.05);
    }
  }

  /**
   * 开关柔和低频棕噪音（类似夜晚细雨/低风）
   */
  setAmbientNoise(enabled: boolean, fadeOutMs = 900): void {
    if (!enabled) {
      if (this.noiseGain && this.ctx) {
        const now = this.ctx.currentTime;
        const tc = Math.max(0.15, fadeOutMs / 3000);
        this.noiseGain.gain.cancelScheduledValues(now);
        this.noiseGain.gain.setTargetAtTime(0.0001, now, tc);
      }
      if (this.noiseNode) {
        const node = this.noiseNode;
        setTimeout(() => {
          try {
            node.stop();
            node.disconnect();
          } catch {
            // ignore
          }
        }, Math.max(450, fadeOutMs + 120));
        this.noiseNode = null;
      }
      return;
    }

    if (this.noiseNode) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 1.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.noiseNode = src;
    this.noiseGain = gain;
  }

  dispose(): void {
    this.stopTrackImmediate();
    this.setAmbientNoise(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const sharedBreathingAudio = new BreathingAudioEngine();
