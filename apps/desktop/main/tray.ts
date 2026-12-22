import { Menu, Tray, nativeImage } from 'electron';
import {
  formatTimeOfDay,
  isLockscreenPhase,
  type AppLanguage,
  type NightPhase,
} from '@zaodian/core';
import type { DesktopAppState } from '../shared/ipc.js';

/**
 * 程序化生成一个简洁的 16x16 暗夜月牙图标（零外部图标文件依赖）
 */
function createCrescentTrayIcon(): Electron.NativeImage {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4, 0);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx1 = x - 7.5;
      const dy1 = y - 7.5;
      const r1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);

      const dx2 = x - 10.2;
      const dy2 = y - 6.0;
      const r2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);

      const inMoon = r1 <= 6.2 && r2 >= 4.9;
      if (inMoon) {
        const idx = (y * size + x) * 4;
        // Soft pale moon blue-silver (#A9C4FF)
        buf[idx] = 169; // B (Electron createFromBitmap uses BGRA on Windows)
        buf[idx + 1] = 196; // G
        buf[idx + 2] = 255; // R
        buf[idx + 3] = 255; // A
      }
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

const PHASE_LABELS_ZH: Record<NightPhase, string> = {
  IDLE: '白天正常模式',
  WARN_30M: '距离关电脑 ≤ 30 分钟',
  WARN_10M: '距离关电脑 ≤ 10 分钟（准备收尾）',
  WARN_5M: '距离关电脑 ≤ 5 分钟（最终倒数）',
  COOLING: '5 分钟冷静期中',
  LOCKED_READY: '冷静期完成 · 晚安着陆',
  INTERROGATING: '清醒拷问审核中',
  SNOOZE_CONFIG: '贪睡配置中',
  SNOOZING: '贪睡收尾倒计时中',
  SNOOZE_WARN: '贪睡即将到期',
  SNOOZE_LOCKED: '贪睡到期 · 再次锁屏',
  SLEEP_MONITORING: '夜间静置睡眠监控中',
  MORNING_SETTLEMENT: '次日睡眠结算待查看',
};

const PHASE_LABELS_EN: Record<NightPhase, string> = {
  IDLE: 'Daytime Active',
  WARN_30M: 'Shutdown in ≤ 30m',
  WARN_10M: 'Shutdown in ≤ 10m (Wrap-up)',
  WARN_5M: 'Shutdown in ≤ 5m (Final Countdown)',
  COOLING: '5-Min Cooling Lock',
  LOCKED_READY: 'Cooling Done · Goodnight Landing',
  INTERROGATING: 'Sober Interrogation',
  SNOOZE_CONFIG: 'Configuring Snooze',
  SNOOZING: 'Snooze Countdown',
  SNOOZE_WARN: 'Snooze Ending Soon',
  SNOOZE_LOCKED: 'Snooze Ended · Re-locked',
  SLEEP_MONITORING: 'Overnight Sleep Monitoring',
  MORNING_SETTLEMENT: 'Morning Settlement Ready',
};

export interface TrayCallbacks {
  onShowMain: () => void;
  onSleepNow: () => void;
  onToggleMute: () => void;
  onStartDaytimeRest: (kind?: 'short' | 'long') => void;
  onAddWaterCup: () => void;
  onSetDaytimeDnd: (preset: number | 'today' | null) => void;
  onSetLanguage: (lang: AppLanguage) => void;
  onQuit: () => void;
}

export class AppTrayManager {
  private tray: Tray | null = null;

  constructor(private readonly callbacks: TrayCallbacks) {}

  init(initialState: DesktopAppState): void {
    const icon = createCrescentTrayIcon();
    this.tray = new Tray(icon);
    this.tray.on('double-click', () => this.callbacks.onShowMain());
    this.update(initialState);
  }

  update(state: DesktopAppState): void {
    if (!this.tray) return;
    const shutdownDate = new Date(state.schedule.shutdownAt);
    const shutdownStr = formatTimeOfDay({
      hour: shutdownDate.getHours(),
      minute: shutdownDate.getMinutes(),
    });
    const isEn = state.settings.language === 'en-US';
    const pick = (zh: string, en: string) => (isEn ? en : zh);
    const phaseLabel = isEn
      ? PHASE_LABELS_EN[state.session.phase]
      : PHASE_LABELS_ZH[state.session.phase];
    const locked = isLockscreenPhase(state.session.phase);

    const daytimeMinLeft = Math.max(0, Math.ceil(state.daytimeSummary.remainingWorkSec / 60));
    const nextKindLabel =
      state.daytimeSummary.nextBreakKind === 'long'
        ? pick('长休', 'Long Break')
        : pick('短休', 'Short Break');
    const daytimeLine = !state.settings.daytime.enabled
      ? pick('白天中场休整：已关闭', 'Daytime Breaks: Off')
      : state.daytime.phase === 'PAUSED_DND'
        ? pick(
            `白天免打扰中（剩余 ${state.daytimeSummary.dndRemainingMinutes ?? 0} 分钟）`,
            `Daytime DND (${state.daytimeSummary.dndRemainingMinutes ?? 0}m left)`,
          )
        : state.daytime.phase === 'RESTING'
          ? pick(
              `正在${state.daytime.currentBreakKind === 'long' ? '长休息' : '短休息'}中`,
              state.daytime.currentBreakKind === 'long' ? 'On Long Break' : 'On Short Break',
            )
          : state.daytime.phase === 'PAUSED_NIGHT'
            ? pick('白天提醒已退场（进入夜间模式）', 'Daytime Paused (Night Flow)')
            : pick(
                `距下次${nextKindLabel}：约 ${daytimeMinLeft} 分钟 · 饮水 ${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups} 杯`,
                `Next ${nextKindLabel}: ~${daytimeMinLeft}m · Water ${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups}`,
              );

    this.tray.setToolTip(
      pick(
        `早点睡觉 · 今晚 ${shutdownStr} 锁屏\n${phaseLabel}\n${daytimeLine}`,
        `Zaodian · Lock at ${shutdownStr}\n${phaseLabel}\n${daytimeLine}`,
      ),
    );

    const menuTemplate: Electron.MenuItemConstructorOptions[] = [
      {
        label: pick(`早点睡觉 · ${phaseLabel}`, `Zaodian · ${phaseLabel}`),
        enabled: false,
      },
      {
        label: pick(`今晚关电脑时间：${shutdownStr}`, `Tonight PC Shutdown: ${shutdownStr}`),
        enabled: false,
      },
      {
        label: daytimeLine,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: pick('打开主面板', 'Open Dashboard'),
        click: () => this.callbacks.onShowMain(),
      },
      {
        label: pick(
          `立刻${nextKindLabel}（护眼 / 起身 / 喝水）`,
          `Start ${nextKindLabel} (Eyes / Stretch / Water)`,
        ),
        enabled: !locked && state.session.phase === 'IDLE',
        click: () => this.callbacks.onStartDaytimeRest(),
      },
      {
        label: pick(
          `喝了一杯水（今日 ${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups} 杯）`,
          `Log +1 Water Cup (${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups})`,
        ),
        click: () => this.callbacks.onAddWaterCup(),
      },
      {
        label: pick('白天专注免打扰', 'Daytime Focus DND'),
        enabled: !locked && state.settings.daytime.enabled,
        submenu: [
          {
            label: pick('暂停提醒 30 分钟', 'Pause 30m'),
            click: () => this.callbacks.onSetDaytimeDnd(30),
          },
          {
            label: pick('暂停提醒 60 分钟', 'Pause 1h'),
            click: () => this.callbacks.onSetDaytimeDnd(60),
          },
          {
            label: pick('暂停提醒 2 小时', 'Pause 2h'),
            click: () => this.callbacks.onSetDaytimeDnd(120),
          },
          {
            label: pick('今日暂停白天提醒', 'Pause for Today'),
            click: () => this.callbacks.onSetDaytimeDnd('today'),
          },
          { type: 'separator' },
          {
            label: pick('立即恢复白天提醒', 'Resume Breaks'),
            enabled: state.daytime.phase === 'PAUSED_DND',
            click: () => this.callbacks.onSetDaytimeDnd(null),
          },
        ],
      },
      { type: 'separator' },
      {
        label: pick('现在就睡（立即进入 5 分钟冷静期）', 'Sleep Now (5m Cooling)'),
        enabled: !locked,
        click: () => this.callbacks.onSleepNow(),
      },
      {
        label: state.volume.muted
          ? pick(
              `取消系统静音（当前 ${state.volume.volumePercent}%）`,
              `Unmute System (${state.volume.volumePercent}%)`,
            )
          : pick(
              `系统一键静音（当前 ${state.volume.volumePercent}%）`,
              `Mute System (${state.volume.volumePercent}%)`,
            ),
        click: () => this.callbacks.onToggleMute(),
      },
      {
        label: '语言 / Language',
        submenu: [
          {
            label: '简体中文',
            type: 'radio',
            checked: !isEn,
            click: () => this.callbacks.onSetLanguage('zh-CN'),
          },
          {
            label: 'English',
            type: 'radio',
            checked: isEn,
            click: () => this.callbacks.onSetLanguage('en-US'),
          },
        ],
      },
      { type: 'separator' },
      {
        label: locked
          ? pick('锁屏期间不可直接退出', 'Locked — Cannot Quit Directly')
          : pick('退出「早点睡觉」', 'Quit Zaodian'),
        enabled: !locked,
        click: () => this.callbacks.onQuit(),
      },
    ];

    this.tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
  }

  dispose(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
