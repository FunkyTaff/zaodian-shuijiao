import path from 'node:path';
import { BrowserWindow, app, screen } from 'electron';
import type { DesktopAppState, WindowViewMode } from '../shared/ipc.js';

export class WindowManager {
  private mainWindow: BrowserWindow | null = null;
  private warningWindow: BrowserWindow | null = null;
  private currentWarningView: WindowViewMode | null = null;
  private warmTintWindows: BrowserWindow[] = [];
  private lockWindows: BrowserWindow[] = [];
  private daytimePromptWindow: BrowserWindow | null = null;
  private daytimePromptExpanded = false;
  private daytimeRestWindows: BrowserWindow[] = [];
  private daytimeRestMode: 'overlay' | 'mini' | null = null;
  private isQuitting = false;
  private lockActive = false;
  private allowCloseLock = false;
  private focusTimer: NodeJS.Timeout | null = null;
  private lastCoverAllDisplays = true;
  private latestState: DesktopAppState | null = null;

  private readonly preloadPath: string;
  private readonly rendererHtmlPath: string;

  constructor() {
    this.preloadPath = path.join(app.getAppPath(), 'dist-electron/preload.cjs');
    this.rendererHtmlPath = path.join(app.getAppPath(), 'dist-renderer/index.html');

    screen.on('display-added', () => this.handleDisplaysChanged());
    screen.on('display-removed', () => this.handleDisplaysChanged());
    screen.on('display-metrics-changed', () => this.handleDisplaysChanged());
  }

  setQuitting(quitting: boolean): void {
    this.isQuitting = quitting;
  }

  private async loadView(win: BrowserWindow, view: WindowViewMode): Promise<void> {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl) {
      await win.loadURL(`${devUrl}/?view=${encodeURIComponent(view)}`);
    } else {
      await win.loadFile(this.rendererHtmlPath, { query: { view } });
    }
  }

  createOrShowMainWindow(): BrowserWindow {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      return this.mainWindow;
    }

    const win = new BrowserWindow({
      width: 1120,
      height: 750,
      minWidth: 920,
      minHeight: 620,
      backgroundColor: '#0B0D12',
      title: '早点睡觉',
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#0B0D12',
        symbolColor: '#94A3B8',
        height: 38,
      },
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    win.once('ready-to-show', () => {
      win.show();
      if (this.latestState) {
        win.webContents.send('app:state-updated', this.latestState);
      }
    });

    win.on('close', (e) => {
      if (!this.isQuitting) {
        e.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      this.mainWindow = null;
    });

    this.mainWindow = win;
    void this.loadView(win, 'main');
    return win;
  }

  syncOverlayForState(state: DesktopAppState): void {
    this.latestState = state;
    const phase = state.session.phase;

    const shouldLock =
      phase === 'COOLING' ||
      phase === 'LOCKED_READY' ||
      phase === 'INTERROGATING' ||
      phase === 'SNOOZE_CONFIG' ||
      phase === 'SNOOZE_LOCKED' ||
      phase === 'SLEEP_MONITORING';

    if (shouldLock) {
      this.closeWarningOverlay();
      this.closeWarmTint();
      this.closeDaytimePrompt();
      this.closeDaytimeRest();
      if (!this.lockActive || this.lastCoverAllDisplays !== state.settings.lockStrength.coverAllDisplays) {
        this.openLockscreens(state.settings.lockStrength.coverAllDisplays);
      }
    } else {
      if (this.lockActive) {
        this.closeLockscreens();
      }

      if (phase === 'WARN_30M') {
        this.closeDaytimePrompt();
        this.closeDaytimeRest();
        this.showWarningOverlay('warn-30m');
        if (state.settings.lockStrength.enableWarmTint) {
          this.openWarmTint();
        } else {
          this.closeWarmTint();
        }
      } else if (phase === 'WARN_10M') {
        this.closeDaytimePrompt();
        this.closeDaytimeRest();
        this.showWarningOverlay('warn-10m');
        if (state.settings.lockStrength.enableWarmTint) {
          this.openWarmTint();
        } else {
          this.closeWarmTint();
        }
      } else if (phase === 'WARN_5M' || phase === 'SNOOZE_WARN') {
        this.closeDaytimePrompt();
        this.closeDaytimeRest();
        this.showWarningOverlay('warn-5m');
        if (state.settings.lockStrength.enableWarmTint && phase === 'WARN_5M') {
          this.openWarmTint();
        } else {
          this.closeWarmTint();
        }
      } else {
        this.closeWarningOverlay();
        this.closeWarmTint();

        // Sync gentle daytime break windows only when night flow is not occupying the screen
        if (state.daytime.phase === 'DUE_PROMPT') {
          this.closeDaytimeRest();
          this.showDaytimePrompt(state.daytime.promptExpanded);
        } else if (state.daytime.phase === 'RESTING') {
          this.closeDaytimePrompt();
          this.showDaytimeRest(
            state.settings.daytime.displayMode,
            state.settings.lockStrength.coverAllDisplays,
          );
        } else {
          this.closeDaytimePrompt();
          this.closeDaytimeRest();
        }
      }
    }

    this.broadcastState(state);
  }

  broadcastState(state: DesktopAppState): void {
    this.latestState = state;
    const targets = [
      this.mainWindow,
      this.warningWindow,
      this.daytimePromptWindow,
      ...this.daytimeRestWindows,
      ...this.lockWindows,
    ];
    for (const win of targets) {
      if (win && !win.isDestroyed() && !win.webContents.isLoading()) {
        win.webContents.send('app:state-updated', state);
      }
    }
  }

  hideWarningOverlayTemporarily(): void {
    if (this.warningWindow && !this.warningWindow.isDestroyed()) {
      this.warningWindow.hide();
    }
  }

  private showWarningOverlay(view: 'warn-30m' | 'warn-10m' | 'warn-5m'): void {
    if (this.warningWindow && !this.warningWindow.isDestroyed() && this.currentWarningView === view) {
      return;
    }

    this.closeWarningOverlay();
    this.currentWarningView = view;

    const primary = screen.getPrimaryDisplay();
    const { x, y, width, height } = primary.workArea;

    let bounds: Electron.Rectangle;
    let focusable = false;
    let closable = true;

    if (view === 'warn-30m') {
      const w = 344;
      const h = 96;
      bounds = { x: x + width - w - 20, y: y + height - h - 20, width: w, height: h };
      focusable = false;
    } else if (view === 'warn-10m') {
      const w = 390;
      const h = 250;
      bounds = { x: x + width - w - 20, y: y + height - h - 20, width: w, height: h };
      focusable = true;
    } else {
      const w = 376;
      const h = 62;
      bounds = { x: Math.round(x + (width - w) / 2), y: y + 14, width: w, height: h };
      focusable = false;
      closable = false;
    }

    const win = new BrowserWindow({
      ...bounds,
      frame: false,
      transparent: true,
      resizable: false,
      movable: view === 'warn-10m',
      minimizable: false,
      maximizable: false,
      closable,
      skipTaskbar: true,
      focusable,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    win.setAlwaysOnTop(true, view === 'warn-5m' ? 'screen-saver' : 'floating');
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return;
      if (focusable) {
        win.show();
      } else {
        win.showInactive();
      }
      if (this.latestState) {
        win.webContents.send('app:state-updated', this.latestState);
      }
    });

    win.on('closed', () => {
      if (this.warningWindow === win) {
        this.warningWindow = null;
        this.currentWarningView = null;
      }
    });

    this.warningWindow = win;
    void this.loadView(win, view);
  }

  private closeWarningOverlay(): void {
    if (this.warningWindow && !this.warningWindow.isDestroyed()) {
      this.warningWindow.setClosable(true);
      this.warningWindow.destroy();
    }
    this.warningWindow = null;
    this.currentWarningView = null;
  }

  private openWarmTint(): void {
    if (this.warmTintWindows.length > 0) return;
    const displays = screen.getAllDisplays();
    for (const disp of displays) {
      const win = new BrowserWindow({
        x: disp.bounds.x,
        y: disp.bounds.y,
        width: disp.bounds.width,
        height: disp.bounds.height,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        focusable: false,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: true,
        show: false,
        webPreferences: {
          preload: this.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.setIgnoreMouseEvents(true, { forward: true });
      win.setAlwaysOnTop(true, 'screen-saver');
      win.once('ready-to-show', () => {
        if (!win.isDestroyed()) win.showInactive();
      });
      void this.loadView(win, 'warm-tint');
      this.warmTintWindows.push(win);
    }
  }

  private closeWarmTint(): void {
    for (const win of this.warmTintWindows) {
      if (!win.isDestroyed()) win.destroy();
    }
    this.warmTintWindows = [];
  }

  private openLockscreens(coverAllDisplays: boolean): void {
    this.closeLockscreens();
    this.lockActive = true;
    this.allowCloseLock = false;
    this.lastCoverAllDisplays = coverAllDisplays;

    const primary = screen.getPrimaryDisplay();
    const displays = coverAllDisplays ? screen.getAllDisplays() : [primary];

    for (const disp of displays) {
      const isPrimary = disp.id === primary.id;
      const win = new BrowserWindow({
        x: disp.bounds.x,
        y: disp.bounds.y,
        width: disp.bounds.width,
        height: disp.bounds.height,
        backgroundColor: '#07090E',
        frame: false,
        fullscreen: true,
        kiosk: true,
        // Keep resizable: true on Windows 11 so OS fullscreen/kiosk covers the full display bounds including taskbar area
        resizable: true,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
          preload: this.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      win.setMenuBarVisibility(false);
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

      // Block standard exit/reload shortcuts inside lock windows
      win.webContents.on('before-input-event', (event, input) => {
        const key = input.key.toLowerCase();
        const blocked =
          (input.alt && key === 'f4') ||
          (input.control && key === 'w') ||
          (input.control && key === 'r') ||
          key === 'f11' ||
          key === 'escape' ||
          (!process.env.VITE_DEV_SERVER_URL && key === 'f12');
        if (blocked) {
          event.preventDefault();
        }
      });

      win.on('close', (e) => {
        if (!this.allowCloseLock && !this.isQuitting) {
          e.preventDefault();
        }
      });

      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return;
        win.setBounds(disp.bounds);
        win.show();
        win.setFullScreen(true);
        win.setKiosk(true);
        win.setAlwaysOnTop(true, 'screen-saver', 1);
        if (isPrimary) {
          win.focus();
        }
        if (this.latestState) {
          win.webContents.send('app:state-updated', this.latestState);
        }
      });

      void this.loadView(win, isPrimary ? 'lock-primary' : 'lock-secondary');
      this.lockWindows.push(win);
    }

    // Periodically keep primary lock window on top & covering full display
    this.focusTimer = setInterval(() => {
      if (!this.lockActive) return;
      for (const win of this.lockWindows) {
        if (!win.isDestroyed()) {
          win.setAlwaysOnTop(true, 'screen-saver', 1);
        }
      }
      const primaryWin = this.lockWindows[0];
      if (primaryWin && !primaryWin.isDestroyed() && !primaryWin.isFocused()) {
        primaryWin.moveTop();
      }
    }, 1500);
  }

  private closeLockscreens(): void {
    this.lockActive = false;
    this.allowCloseLock = true;
    if (this.focusTimer) {
      clearInterval(this.focusTimer);
      this.focusTimer = null;
    }
    for (const win of this.lockWindows) {
      if (!win.isDestroyed()) {
        win.setKiosk(false);
        win.setClosable(true);
        win.destroy();
      }
    }
    this.lockWindows = [];
  }

  private getDaytimePromptBounds(expanded: boolean): Electron.Rectangle {
    const primary = screen.getPrimaryDisplay();
    const { x, y, width, height } = primary.workArea;
    if (!expanded) {
      const w = 286;
      const h = 58;
      return { x: x + width - w - 20, y: y + height - h - 20, width: w, height: h };
    }
    const w = 404;
    const h = 252;
    return { x: x + width - w - 20, y: y + height - h - 20, width: w, height: h };
  }

  private showDaytimePrompt(expanded: boolean): void {
    const bounds = this.getDaytimePromptBounds(expanded);
    if (this.daytimePromptWindow && !this.daytimePromptWindow.isDestroyed()) {
      if (this.daytimePromptExpanded !== expanded) {
        this.daytimePromptExpanded = expanded;
        // On Windows, BrowserWindow.setBounds ignores width/height changes while resizable is false
        this.daytimePromptWindow.setResizable(true);
        this.daytimePromptWindow.setBounds(bounds);
        this.daytimePromptWindow.setResizable(false);
        this.daytimePromptWindow.setAlwaysOnTop(true, 'screen-saver');
        this.daytimePromptWindow.moveTop();
        this.daytimePromptWindow.showInactive();
      }
      return;
    }

    this.daytimePromptExpanded = expanded;
    const win = new BrowserWindow({
      ...bounds,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      closable: true,
      skipTaskbar: true,
      focusable: false,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    win.setAlwaysOnTop(true, 'screen-saver');
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return;
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      win.moveTop();
      if (this.latestState) {
        win.webContents.send('app:state-updated', this.latestState);
      }
    });
    win.on('closed', () => {
      if (this.daytimePromptWindow === win) {
        this.daytimePromptWindow = null;
      }
    });

    this.daytimePromptWindow = win;
    void this.loadView(win, 'daytime-prompt');
  }

  private closeDaytimePrompt(): void {
    if (this.daytimePromptWindow && !this.daytimePromptWindow.isDestroyed()) {
      this.daytimePromptWindow.destroy();
    }
    this.daytimePromptWindow = null;
  }

  private showDaytimeRest(mode: 'overlay' | 'mini', coverAllDisplays: boolean): void {
    if (this.daytimeRestWindows.length > 0 && this.daytimeRestMode === mode) {
      return;
    }
    this.closeDaytimeRest();
    this.daytimeRestMode = mode;

    const primary = screen.getPrimaryDisplay();
    if (mode === 'mini') {
      const { x, y, width, height } = primary.workArea;
      const w = 368;
      const h = 188;
      const win = new BrowserWindow({
        x: x + width - w - 20,
        y: y + height - h - 20,
        width: w,
        height: h,
        frame: false,
        transparent: true,
        resizable: false,
        movable: true,
        minimizable: false,
        maximizable: false,
        closable: true,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: true,
        hasShadow: false,
        show: false,
        webPreferences: {
          preload: this.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.setAlwaysOnTop(true, 'floating');
      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return;
        win.showInactive();
        if (this.latestState) {
          win.webContents.send('app:state-updated', this.latestState);
        }
      });
      void this.loadView(win, 'daytime-rest');
      this.daytimeRestWindows.push(win);
      return;
    }

    // Gentle translucent full-screen rest overlay (NOT kiosk, NO keyboard hook, Esc exits instantly)
    const displays = coverAllDisplays ? screen.getAllDisplays() : [primary];
    for (const disp of displays) {
      const isPrimary = disp.id === primary.id;
      const win = new BrowserWindow({
        x: disp.bounds.x,
        y: disp.bounds.y,
        width: disp.bounds.width,
        height: disp.bounds.height,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: true,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        show: false,
        webPreferences: {
          preload: this.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return;
        win.setBounds(disp.bounds);
        if (isPrimary) {
          win.show();
          win.focus();
        } else {
          win.showInactive();
        }
        if (this.latestState) {
          win.webContents.send('app:state-updated', this.latestState);
        }
      });
      void this.loadView(win, isPrimary ? 'daytime-rest' : 'daytime-rest-secondary');
      this.daytimeRestWindows.push(win);
    }
  }

  private closeDaytimeRest(): void {
    for (const win of this.daytimeRestWindows) {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    }
    this.daytimeRestWindows = [];
    this.daytimeRestMode = null;
  }

  private handleDisplaysChanged(): void {
    if (this.lockActive) {
      this.openLockscreens(this.lastCoverAllDisplays);
    } else if (this.warmTintWindows.length > 0) {
      this.closeWarmTint();
      this.openWarmTint();
    } else if (this.daytimeRestWindows.length > 0 && this.daytimeRestMode === 'overlay') {
      this.showDaytimeRest('overlay', this.lastCoverAllDisplays);
    }
  }

  dispose(): void {
    this.isQuitting = true;
    this.closeLockscreens();
    this.closeWarningOverlay();
    this.closeWarmTint();
    this.closeDaytimePrompt();
    this.closeDaytimeRest();
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.destroy();
      this.mainWindow = null;
    }
  }
}
