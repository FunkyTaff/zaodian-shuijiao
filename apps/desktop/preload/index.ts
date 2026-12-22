import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopAppState, ZaodianDesktopApi } from '../shared/ipc.js';

const api: ZaodianDesktopApi = {
  getState: () => ipcRenderer.invoke('app:get-state'),
  onStateChange: (listener: (state: DesktopAppState) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, state: DesktopAppState) => {
      listener(state);
    };
    ipcRenderer.on('app:state-updated', wrapped);
    return () => {
      ipcRenderer.removeListener('app:state-updated', wrapped);
    };
  },

  updateSettings: (patch) => ipcRenderer.invoke('app:update-settings', patch),
  setTonightOverride: (hour, minute) =>
    ipcRenderer.invoke('app:set-tonight-override', { hour, minute }),
  clearTonightOverride: () => ipcRenderer.invoke('app:clear-tonight-override'),

  setSystemVolume: (volumePercent) =>
    ipcRenderer.invoke('audio:set-volume', volumePercent),
  setSystemMuted: (muted) => ipcRenderer.invoke('audio:set-muted', muted),
  pickCustomAudioFile: () => ipcRenderer.invoke('audio:pick-custom-file'),

  sleepNow: () => ipcRenderer.invoke('night:sleep-now'),
  skipUnload: () => ipcRenderer.invoke('night:skip-unload'),
  skipCoolingToReady: () => ipcRenderer.invoke('night:skip-cooling-to-ready'),
  startInterrogation: () => ipcRenderer.invoke('night:start-interrogation'),
  cancelInterrogation: () => ipcRenderer.invoke('night:cancel-interrogation'),
  submitInterrogation: (answers) =>
    ipcRenderer.invoke('night:submit-interrogation', answers),
  confirmSnooze: (durationMinutes, commitment) =>
    ipcRenderer.invoke('night:confirm-snooze', { durationMinutes, commitment }),
  enterSleepMonitoring: (markLastCommitmentDone) =>
    ipcRenderer.invoke('night:enter-sleep-monitoring', markLastCommitmentDone),
  sleepSystemNow: (markLastCommitmentDone) =>
    ipcRenderer.invoke('night:sleep-system-now', markLastCommitmentDone),
  hibernateSystemNow: (markLastCommitmentDone) =>
    ipcRenderer.invoke('night:hibernate-system-now', markLastCommitmentDone),
  shutdownSystemNow: (markLastCommitmentDone) =>
    ipcRenderer.invoke('night:shutdown-system-now', markLastCommitmentDone),
  scheduleSleepAfter: (delayMinutes, markLastCommitmentDone, powerAction) =>
    ipcRenderer.invoke('night:schedule-sleep-after', {
      delayMinutes,
      markLastCommitmentDone,
      powerAction,
    }),
  cancelScheduledSleep: () => ipcRenderer.invoke('night:cancel-scheduled-sleep'),
  lockWorkstationNow: (markLastCommitmentDone) =>
    ipcRenderer.invoke('night:lock-workstation-now', markLastCommitmentDone),
  wakeAndSettle: () => ipcRenderer.invoke('night:wake-and-settle'),
  dismissMorningSettlement: () => ipcRenderer.invoke('night:dismiss-settlement'),
  triggerEmergencyEscape: (inputCode) =>
    ipcRenderer.invoke('night:emergency-escape', inputCode),

  addInspiration: (content, source) =>
    ipcRenderer.invoke('inspiration:add', { content, source }),
  deleteInspiration: (id) => ipcRenderer.invoke('inspiration:delete', id),
  exportInspirationsMarkdown: () => ipcRenderer.invoke('inspiration:export-md'),
  openInspirationsFolder: () => ipcRenderer.invoke('inspiration:open-folder'),
  saveJournal: (dayKey, content, mood) =>
    ipcRenderer.invoke('journal:save', { dayKey, content, mood }),
  deleteJournal: (dayKey) => ipcRenderer.invoke('journal:delete', dayKey),
  openJournalsFolder: () => ipcRenderer.invoke('journal:open-folder'),
  addQuestion: (text, category, highImpact, source) =>
    ipcRenderer.invoke('question:add', { text, category, highImpact, source }),
  updateQuestion: (id, patch) =>
    ipcRenderer.invoke('question:update', { id, patch }),
  deleteQuestion: (id) => ipcRenderer.invoke('question:delete', id),
  backfillNightRecord: (nightKey, tier) =>
    ipcRenderer.invoke('ledger:backfill-night', { nightKey, tier }),
  adjustNightRecord: (nightKey, payload) =>
    ipcRenderer.invoke('ledger:adjust-night', { nightKey, payload }),

  startDaytimeRest: (kind) => ipcRenderer.invoke('daytime:start-rest', kind),
  snoozeDaytimePrompt: () => ipcRenderer.invoke('daytime:snooze'),
  skipDaytimePrompt: () => ipcRenderer.invoke('daytime:skip'),
  expandDaytimePrompt: () => ipcRenderer.invoke('daytime:expand-prompt'),
  endDaytimeRest: (markCompleted) =>
    ipcRenderer.invoke('daytime:end-rest', markCompleted),
  addWaterCup: (delta) => ipcRenderer.invoke('daytime:add-water', delta),
  setDaytimeDnd: (preset) => ipcRenderer.invoke('daytime:set-dnd', preset),
  lockWorkstationForDaytime: () => ipcRenderer.invoke('daytime:lock-workstation'),
  previewDaytimePrompt: (kind) => ipcRenderer.invoke('daytime:preview-prompt', kind),
  previewDaytimeRest: (kind) => ipcRenderer.invoke('daytime:preview-rest', kind),

  startSimulation: (target) => ipcRenderer.invoke('sim:start', target),
  stopSimulation: () => ipcRenderer.invoke('sim:stop'),
  hideWarningWindow: () => ipcRenderer.invoke('ui:hide-warning'),
};

contextBridge.exposeInMainWorld('zaodianApi', api);
