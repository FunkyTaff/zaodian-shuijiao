import { Menu, Tray, nativeImage } from 'electron';
import { formatTimeOfDay, isLockscreenPhase, type NightPhase } from '@zaodian/core';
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

const PHASE_LABELS: Record<NightPhase, string> = {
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

export interface TrayCallbacks {
  onShowMain: () => void;
  onSleepNow: () => void;
  onToggleMute: () => void;
  onStartDaytimeRest: (kind?: 'short' | 'long') => void;
  onAddWaterCup: () => void;
  onSetDaytimeDnd: (preset: number | 'today' | null) => void;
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
    const phaseLabel = PHASE_LABELS[state.session.phase];
    const locked = isLockscreenPhase(state.session.phase);

    const daytimeMinLeft = Math.max(0, Math.ceil(state.daytimeSummary.remainingWorkSec / 60));
    const nextKindLabel = state.daytimeSummary.nextBreakKind === 'long' ? '长休' : '短休';
    const daytimeLine = !state.settings.daytime.enabled
      ? '白天中场休整：已关闭'
      : state.daytime.phase === 'PAUSED_DND'
        ? `白天免打扰中（剩余 ${state.daytimeSummary.dndRemainingMinutes ?? 0} 分钟）`
        : state.daytime.phase === 'RESTING'
          ? `正在${state.daytime.currentBreakKind === 'long' ? '长休息' : '短休息'}中`
          : state.daytime.phase === 'PAUSED_NIGHT'
            ? '白天提醒已退场（进入夜间模式）'
            : `距下次${nextKindLabel}：约 ${daytimeMinLeft} 分钟 · 饮水 ${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups} 杯`;

    this.tray.setToolTip(`早点睡觉 · 今晚 ${shutdownStr} 锁屏\n${phaseLabel}\n${daytimeLine}`);

    const menuTemplate: Electron.MenuItemConstructorOptions[] = [
      {
        label: `早点睡觉 · ${phaseLabel}`,
        enabled: false,
      },
      {
        label: `今晚关电脑时间：${shutdownStr}`,
        enabled: false,
      },
      {
        label: daytimeLine,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: '打开主面板',
        click: () => this.callbacks.onShowMain(),
      },
      {
        label: `立刻${nextKindLabel}（护眼 / 起身 / 喝水）`,
        enabled: !locked && state.session.phase === 'IDLE',
        click: () => this.callbacks.onStartDaytimeRest(),
      },
      {
        label: `喝了一杯水（今日 ${state.daytime.today.waterCups}/${state.settings.daytime.dailyWaterTargetCups} 杯）`,
        click: () => this.callbacks.onAddWaterCup(),
      },
      {
        label: '白天专注免打扰',
        enabled: !locked && state.settings.daytime.enabled,
        submenu: [
          {
            label: '暂停提醒 30 分钟',
            click: () => this.callbacks.onSetDaytimeDnd(30),
          },
          {
            label: '暂停提醒 60 分钟',
            click: () => this.callbacks.onSetDaytimeDnd(60),
          },
          {
            label: '暂停提醒 2 小时',
            click: () => this.callbacks.onSetDaytimeDnd(120),
          },
          {
            label: '今日暂停白天提醒',
            click: () => this.callbacks.onSetDaytimeDnd('today'),
          },
          { type: 'separator' },
          {
            label: '立即恢复白天提醒',
            enabled: state.daytime.phase === 'PAUSED_DND',
            click: () => this.callbacks.onSetDaytimeDnd(null),
          },
        ],
      },
      { type: 'separator' },
      {
        label: '现在就睡（立即进入 5 分钟冷静期）',
        enabled: !locked,
        click: () => this.callbacks.onSleepNow(),
      },
      {
        label: state.volume.muted
          ? `取消系统静音（当前 ${state.volume.volumePercent}%）`
          : `系统一键静音（当前 ${state.volume.volumePercent}%）`,
        click: () => this.callbacks.onToggleMute(),
      },
      { type: 'separator' },
      {
        label: locked ? '锁屏期间不可直接退出' : '退出「早点睡觉」',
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
