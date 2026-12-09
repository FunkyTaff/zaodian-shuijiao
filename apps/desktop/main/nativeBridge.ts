import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { app } from 'electron';
import {
  clampVolumePercent,
  type ISystemAudioBridge,
  type SystemVolumeState,
} from '@zaodian/core';

interface HelperEvent {
  event: 'ready' | 'volume' | 'keys_locked' | 'action' | 'error';
  volumePercent?: number;
  muted?: boolean;
  supported?: boolean;
  enabled?: boolean;
  action?: string;
  ok?: boolean;
  message?: string;
}

export class WindowsNativeBridge implements ISystemAudioBridge {
  private child: ChildProcessWithoutNullStreams | null = null;
  private volumeState: SystemVolumeState = {
    volumePercent: 35,
    muted: false,
    supported: false,
  };
  private keysLocked = false;
  private volumeListeners = new Set<(state: SystemVolumeState) => void>();
  private keyLockListeners = new Set<(locked: boolean) => void>();
  private pendingVolumeResolvers: Array<(state: SystemVolumeState) => void> = [];

  start(): void {
    if (process.platform !== 'win32') return;
    const exePath = this.resolveHelperExecutable();
    if (!exePath) {
      console.warn('[nativeBridge] WinLockHelper.exe not found; running in fallback mode.');
      return;
    }

    try {
      const child = spawn(exePath, ['--parent-pid', String(process.pid)], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      this.child = child;
      const rl = readline.createInterface({ input: child.stdout });
      rl.on('line', (line) => this.handleLine(line));

      child.stdin.on('error', (err) => {
        console.warn('[WinLockHelper stdin error]', err.message);
        if (this.child === child) {
          this.child = null;
          this.keysLocked = false;
          this.notifyKeyLockListeners();
        }
      });

      child.on('error', (err) => {
        console.warn('[WinLockHelper process error]', err.message);
        if (this.child === child) {
          this.child = null;
          this.keysLocked = false;
          this.notifyKeyLockListeners();
        }
      });

      child.stderr.on('data', (chunk) => {
        console.warn('[WinLockHelper stderr]', chunk.toString('utf-8').trim());
      });

      child.on('exit', (code) => {
        console.log(`[WinLockHelper] exited with code ${code}`);
        if (this.child === child) {
          this.child = null;
          this.keysLocked = false;
          this.notifyKeyLockListeners();
        }
      });
    } catch (err) {
      console.error('[nativeBridge] Failed to spawn WinLockHelper:', err);
    }
  }

  private resolveHelperExecutable(): string | null {
    const candidates = [
      // Development & workspace build output
      path.resolve(
        app.getAppPath(),
        'native-win/bin/Release/net10.0-windows/WinLockHelper.exe',
      ),
      path.resolve(
        app.getAppPath(),
        'native-win/bin/Debug/net10.0-windows/WinLockHelper.exe',
      ),
      // Packaged resources path
      path.resolve(process.resourcesPath ?? '', 'native-win/WinLockHelper.exe'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed) as HelperEvent;
      if (msg.event === 'ready' || msg.event === 'volume') {
        this.volumeState = {
          volumePercent: clampVolumePercent(msg.volumePercent ?? 0),
          muted: Boolean(msg.muted),
          supported: Boolean(msg.supported),
        };
        this.flushVolumeResolvers();
        this.notifyVolumeListeners();
      } else if (msg.event === 'keys_locked') {
        this.keysLocked = Boolean(msg.enabled);
        this.notifyKeyLockListeners();
      } else if (msg.event === 'error') {
        console.warn('[WinLockHelper error]', msg.message);
      }
    } catch {
      // ignore non-json noise
    }
  }

  private send(payload: Record<string, unknown>): boolean {
    const child = this.child;
    if (
      !child ||
      child.killed ||
      child.exitCode !== null ||
      child.stdin.destroyed ||
      !child.stdin.writable
    ) {
      return false;
    }
    try {
      child.stdin.write(`${JSON.stringify(payload)}\n`, (err) => {
        if (err && this.child === child) {
          console.warn('[WinLockHelper write failed]', err.message);
          this.child = null;
          this.keysLocked = false;
          this.notifyKeyLockListeners();
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  private flushVolumeResolvers(): void {
    const list = this.pendingVolumeResolvers.splice(0);
    for (const resolve of list) {
      resolve({ ...this.volumeState });
    }
  }

  private notifyVolumeListeners(): void {
    const snapshot = { ...this.volumeState };
    for (const fn of this.volumeListeners) {
      fn(snapshot);
    }
  }

  private notifyKeyLockListeners(): void {
    for (const fn of this.keyLockListeners) {
      fn(this.keysLocked);
    }
  }

  getCachedVolume(): SystemVolumeState {
    return { ...this.volumeState };
  }

  isKeyboardHookActive(): boolean {
    return this.keysLocked;
  }

  async getVolume(): Promise<SystemVolumeState> {
    if (!this.send({ cmd: 'get_volume' })) {
      return { ...this.volumeState };
    }
    return this.waitForNextVolume(600);
  }

  async setVolume(volumePercent: number): Promise<SystemVolumeState> {
    const clamped = clampVolumePercent(volumePercent);
    this.volumeState = { ...this.volumeState, volumePercent: clamped };
    if (!this.send({ cmd: 'set_volume', volumePercent: clamped })) {
      this.notifyVolumeListeners();
      return { ...this.volumeState };
    }
    return this.waitForNextVolume(600);
  }

  async setMuted(muted: boolean): Promise<SystemVolumeState> {
    this.volumeState = { ...this.volumeState, muted };
    if (!this.send({ cmd: 'set_mute', muted })) {
      this.notifyVolumeListeners();
      return { ...this.volumeState };
    }
    return this.waitForNextVolume(600);
  }

  private waitForNextVolume(timeoutMs: number): Promise<SystemVolumeState> {
    return new Promise((resolve) => {
      let settled = false;
      const wrapped = (state: SystemVolumeState) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(state);
        }
      };
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          const idx = this.pendingVolumeResolvers.indexOf(wrapped);
          if (idx >= 0) this.pendingVolumeResolvers.splice(idx, 1);
          resolve({ ...this.volumeState });
        }
      }, timeoutMs);
      this.pendingVolumeResolvers.push(wrapped);
    });
  }

  subscribe(listener: (state: SystemVolumeState) => void): () => void {
    this.volumeListeners.add(listener);
    return () => {
      this.volumeListeners.delete(listener);
    };
  }

  subscribeKeyLock(listener: (locked: boolean) => void): () => void {
    this.keyLockListeners.add(listener);
    return () => {
      this.keyLockListeners.delete(listener);
    };
  }

  setKeyboardLock(enabled: boolean): void {
    if (!this.send({ cmd: 'lock_keys', enabled })) {
      this.keysLocked = false;
      this.notifyKeyLockListeners();
    }
  }

  setTaskbarHidden(hidden: boolean): void {
    this.send({ cmd: 'hide_taskbar', hidden });
  }

  sleepSystem(): boolean {
    return this.send({ cmd: 'sleep_system' });
  }

  hibernateSystem(): boolean {
    return this.send({ cmd: 'hibernate_system' });
  }

  shutdownSystem(): boolean {
    return this.send({ cmd: 'shutdown_system' });
  }

  lockWorkstation(): boolean {
    return this.send({ cmd: 'lock_workstation' });
  }

  dispose(): void {
    if (this.child && !this.child.killed) {
      this.send({ cmd: 'lock_keys', enabled: false });
      this.send({ cmd: 'hide_taskbar', hidden: false });
      this.send({ cmd: 'quit' });
      const ref = this.child;
      setTimeout(() => {
        if (!ref.killed) {
          try {
            ref.kill();
          } catch {
            // ignore
          }
        }
      }, 400);
    }
    this.child = null;
  }
}
