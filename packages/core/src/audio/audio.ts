import type {
  AudioAutomationSettings,
  SystemVolumeState,
  VolumeSnapshot,
} from '../types.js';

/**
 * 跨端系统音量桥接抽象（Windows 对接 Core Audio COM，未来 Android 对接 AudioManager）
 */
export interface ISystemAudioBridge {
  getVolume(): Promise<SystemVolumeState>;
  setVolume(volumePercent: number): Promise<SystemVolumeState>;
  setMuted(muted: boolean): Promise<SystemVolumeState>;
  subscribe(listener: (state: SystemVolumeState) => void): () => void;
}

export type AudioAction =
  | { type: 'NONE' }
  | {
      type: 'SET_VOLUME_AND_UNMUTE';
      volumePercent: number;
      captureSnapshot: boolean;
    }
  | { type: 'MUTE_SYSTEM' }
  | { type: 'RESTORE_SNAPSHOT'; snapshot: VolumeSnapshot };

export function clampVolumePercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * 进入 5 分钟冷静期时的音量动作规划
 */
export function planAudioOnEnterCooling(
  settings: AudioAutomationSettings,
  hasExistingSnapshot: boolean,
): AudioAction {
  if (!settings.autoSetCoolingVolume) {
    return { type: 'NONE' };
  }
  return {
    type: 'SET_VOLUME_AND_UNMUTE',
    volumePercent: clampVolumePercent(settings.coolingVolumePercent),
    captureSnapshot: !hasExistingSnapshot,
  };
}

/**
 * 冷静期结束或正式进入睡眠静置态时的音量动作规划
 */
export function planAudioOnSleepReady(settings: AudioAutomationSettings): AudioAction {
  if (!settings.autoMuteOnSleep) {
    return { type: 'NONE' };
  }
  return { type: 'MUTE_SYSTEM' };
}

/**
 * 次日唤醒结算或正常退出锁屏时的音量恢复规划
 */
export function planAudioOnWakeOrExit(
  settings: AudioAutomationSettings,
  snapshot?: VolumeSnapshot,
): AudioAction {
  if (!settings.autoRestoreVolumeOnWake || !snapshot) {
    return { type: 'NONE' };
  }
  return {
    type: 'RESTORE_SNAPSHOT',
    snapshot: {
      ...snapshot,
      volumePercent: clampVolumePercent(snapshot.volumePercent),
    },
  };
}
