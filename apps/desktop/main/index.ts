import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, ipcMain, net, protocol } from 'electron';
import { DesktopJsonRepository } from './storage.js';
import { WindowsNativeBridge } from './nativeBridge.js';
import { WindowManager } from './windowManager.js';
import { AppTrayManager } from './tray.js';
import { DesktopAppController } from './controller.js';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'zaodian-audio',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

const isSmokeTest = process.argv.includes('--smoke-test');

const gotLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let controller: DesktopAppController | null = null;
let windows: WindowManager | null = null;

async function bootstrap(): Promise<void> {
  const repo = new DesktopJsonRepository();
  const nativeBridge = new WindowsNativeBridge();
  windows = new WindowManager();

  // Safely serve user-imported custom audio files from customAudioDir only
  protocol.handle('zaodian-audio', (request) => {
    const url = new URL(request.url);
    const fileName = path.basename(decodeURIComponent(url.pathname));
    const targetPath = path.join(repo.customAudioDir, fileName);
    return net.fetch(pathToFileURL(targetPath).toString());
  });

  const tray = new AppTrayManager({
    onShowMain: () => windows?.createOrShowMainWindow(),
    onSleepNow: () => void controller?.sleepNow(),
    onToggleMute: () => void controller?.toggleSystemMute(),
    onStartDaytimeRest: (kind) => void controller?.startDaytimeRestAction(kind),
    onAddWaterCup: () => void controller?.addWaterCupAction(1),
    onSetDaytimeDnd: (preset) => void controller?.setDaytimeDndAction(preset),
    onSetLanguage: (language) => void controller?.updateSettings({ language }),
    onQuit: () => {
      windows?.setQuitting(true);
      app.quit();
    },
  });

  controller = new DesktopAppController(repo, nativeBridge, windows, tray);
  registerIpcHandlers(controller);
  await controller.init();

  if (isSmokeTest) {
    const win = windows.createOrShowMainWindow();
    const errors: string[] = [];
    win.webContents.on('console-message', (event) => {
      if (event.level === 'error') errors.push(event.message);
    });
    win.webContents.once('did-finish-load', async () => {
      setTimeout(async () => {
        try {
          const title = await win.webContents.executeJavaScript('document.title');
          const textLen = await win.webContents.executeJavaScript(
            'document.body.innerText.trim().length',
          );
          const hasApi = await win.webContents.executeJavaScript(
            'typeof window.zaodianApi === "object" && typeof window.zaodianApi.setSystemVolume === "function"',
          );
          console.log(
            JSON.stringify({
              smoke: 'ok',
              title,
              textLen,
              hasApi,
              volume: nativeBridge.getCachedVolume(),
              errors,
            }),
          );
        } finally {
          windows?.setQuitting(true);
          app.quit();
        }
      }, 1500);
    });
  }
}

function registerIpcHandlers(ctrl: DesktopAppController): void {
  ipcMain.handle('app:get-state', () => ctrl.buildState());
  ipcMain.handle('app:update-settings', (_e, patch) => ctrl.updateSettings(patch));
  ipcMain.handle('app:set-tonight-override', (_e, { hour, minute }) =>
    ctrl.setTonightOverride(hour, minute),
  );
  ipcMain.handle('app:clear-tonight-override', () => ctrl.clearTonightOverride());

  ipcMain.handle('audio:set-volume', (_e, pct) => ctrl.setSystemVolume(pct));
  ipcMain.handle('audio:set-muted', (_e, muted) => ctrl.setSystemMuted(muted));
  ipcMain.handle('audio:pick-custom-file', () => ctrl.pickCustomAudioFile());

  ipcMain.handle('night:sleep-now', () => ctrl.sleepNow());
  ipcMain.handle('night:skip-unload', () => ctrl.skipUnload());
  ipcMain.handle('night:skip-cooling-to-ready', () => ctrl.skipCoolingToReadyAction());
  ipcMain.handle('night:start-interrogation', () => ctrl.startInterrogationAction());
  ipcMain.handle('night:cancel-interrogation', () => ctrl.cancelInterrogationAction());
  ipcMain.handle('night:submit-interrogation', (_e, answers) =>
    ctrl.submitInterrogation(answers),
  );
  ipcMain.handle('night:confirm-snooze', (_e, { durationMinutes, commitment }) =>
    ctrl.confirmSnoozeAction(durationMinutes, commitment),
  );
  ipcMain.handle('night:enter-sleep-monitoring', (_e, markDone) =>
    ctrl.enterSleepMonitoringAction(markDone),
  );
  ipcMain.handle('night:sleep-system-now', (_e, markDone) =>
    ctrl.sleepSystemNow(markDone),
  );
  ipcMain.handle('night:hibernate-system-now', (_e, markDone) =>
    ctrl.hibernateSystemNow(markDone),
  );
  ipcMain.handle('night:shutdown-system-now', (_e, markDone) =>
    ctrl.shutdownSystemNow(markDone),
  );
  ipcMain.handle(
    'night:schedule-sleep-after',
    (_e, { delayMinutes, markLastCommitmentDone, powerAction }) =>
      ctrl.scheduleSleepAfter(delayMinutes, markLastCommitmentDone, powerAction),
  );
  ipcMain.handle('night:cancel-scheduled-sleep', () =>
    ctrl.cancelScheduledSleepAction(),
  );
  ipcMain.handle('night:lock-workstation-now', (_e, markDone) =>
    ctrl.lockWorkstationNow(markDone),
  );
  ipcMain.handle('night:wake-and-settle', () => ctrl.wakeAndSettle());
  ipcMain.handle('night:dismiss-settlement', () => ctrl.dismissMorningSettlement());
  ipcMain.handle('night:emergency-escape', (_e, code) =>
    ctrl.triggerEmergencyEscapeAction(code),
  );

  ipcMain.handle('inspiration:add', (_e, { content, source }) =>
    ctrl.addInspiration(content, source),
  );
  ipcMain.handle('inspiration:delete', (_e, id) => ctrl.deleteInspiration(id));
  ipcMain.handle('inspiration:export-md', () => ctrl.exportInspirationsMarkdown());
  ipcMain.handle('inspiration:open-folder', () => ctrl.openInspirationsFolder());

  ipcMain.handle('journal:save', (_e, { dayKey, content, mood }) =>
    ctrl.saveJournalAction(dayKey, content, mood),
  );
  ipcMain.handle('journal:delete', (_e, dayKey) => ctrl.deleteJournalAction(dayKey));
  ipcMain.handle('journal:open-folder', () => ctrl.openJournalsFolder());

  ipcMain.handle('question:add', (_e, { text, category, highImpact, source }) =>
    ctrl.addQuestion(text, category, highImpact, source),
  );
  ipcMain.handle('question:update', (_e, { id, patch }) =>
    ctrl.updateQuestion(id, patch),
  );
  ipcMain.handle('question:delete', (_e, id) => ctrl.deleteQuestion(id));
  ipcMain.handle('ledger:backfill-night', (_e, { nightKey, tier }) =>
    ctrl.backfillNightRecordAction(nightKey, tier),
  );
  ipcMain.handle('ledger:adjust-night', (_e, { nightKey, payload }) =>
    ctrl.adjustNightRecordAction(nightKey, payload),
  );

  ipcMain.handle('daytime:start-rest', (_e, kind) =>
    ctrl.startDaytimeRestAction(kind),
  );
  ipcMain.handle('daytime:snooze', () => ctrl.snoozeDaytimePromptAction());
  ipcMain.handle('daytime:skip', () => ctrl.skipDaytimePromptAction());
  ipcMain.handle('daytime:expand-prompt', () => ctrl.expandDaytimePromptAction());
  ipcMain.handle('daytime:end-rest', (_e, markCompleted) =>
    ctrl.endDaytimeRestAction(markCompleted),
  );
  ipcMain.handle('daytime:add-water', (_e, delta) => ctrl.addWaterCupAction(delta));
  ipcMain.handle('daytime:set-dnd', (_e, preset) => ctrl.setDaytimeDndAction(preset));
  ipcMain.handle('daytime:lock-workstation', () =>
    ctrl.lockWorkstationForDaytimeAction(),
  );
  ipcMain.handle('daytime:preview-prompt', (_e, kind) =>
    ctrl.previewDaytimePromptAction(kind),
  );
  ipcMain.handle('daytime:preview-rest', (_e, kind) =>
    ctrl.previewDaytimeRestAction(kind),
  );

  ipcMain.handle('sim:start', (_e, target) => ctrl.startSimulation(target));
  ipcMain.handle('sim:stop', () => ctrl.stopSimulation());
  ipcMain.handle('ui:hide-warning', () => ctrl.hideWarningWindow());
}

app.on('second-instance', () => {
  windows?.createOrShowMainWindow();
});

app.whenReady().then(() => {
  void bootstrap();
});

app.on('before-quit', () => {
  windows?.setQuitting(true);
  controller?.dispose();
});

app.on('window-all-closed', () => {
  // Keep running in system tray
});
