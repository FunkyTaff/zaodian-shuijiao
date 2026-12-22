import React, { useEffect, useState } from 'react';
import type { DesktopAppState, WindowViewMode } from '../../shared/ipc.js';
import { MainPanelView } from './views/MainPanelView.js';
import {
  WarmTintView,
  Warn10mView,
  Warn30mView,
  Warn5mView,
} from './views/WarningOverlays.js';
import { PrimaryLockView, SecondaryLockView } from './views/LockscreenView.js';
import {
  DaytimePromptView,
  DaytimeRestSecondaryView,
  DaytimeRestView,
} from './views/DaytimeOverlays.js';
import { I18nProvider } from './i18n.js';

function getViewMode(): WindowViewMode {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('view') as WindowViewMode | null;
  return raw ?? 'main';
}

export const App: React.FC = () => {
  const viewMode = getViewMode();
  const [state, setState] = useState<DesktopAppState | null>(null);

  useEffect(() => {
    const isTransparent =
      viewMode === 'warn-30m' ||
      viewMode === 'warn-10m' ||
      viewMode === 'warn-5m' ||
      viewMode === 'warm-tint' ||
      viewMode === 'daytime-prompt' ||
      viewMode === 'daytime-rest' ||
      viewMode === 'daytime-rest-secondary';
    document.body.classList.toggle('mode-transparent', isTransparent);
    document.body.classList.toggle('mode-solid', !isTransparent);
  }, [viewMode]);

  useEffect(() => {
    if (viewMode === 'warm-tint') return;
    let active = true;
    void window.zaodianApi.getState().then((initial) => {
      if (active) setState(initial);
    });
    const unsubscribe = window.zaodianApi.onStateChange((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [viewMode]);

  const language = state?.settings.language ?? 'zh-CN';

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'en-US' ? 'Zaodian · Sleep Early' : '早点睡觉';
  }, [language]);

  if (viewMode === 'warm-tint') {
    return <WarmTintView />;
  }

  if (!state) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#0b0d12] text-xs text-slate-500">
        Loading…
      </div>
    );
  }

  const renderView = () => {
    switch (viewMode) {
      case 'warn-30m':
        return <Warn30mView state={state} />;
      case 'warn-10m':
        return <Warn10mView state={state} />;
      case 'warn-5m':
        return <Warn5mView state={state} />;
      case 'daytime-prompt':
        return <DaytimePromptView state={state} />;
      case 'daytime-rest':
        return <DaytimeRestView state={state} />;
      case 'daytime-rest-secondary':
        return <DaytimeRestSecondaryView state={state} />;
      case 'lock-secondary':
        return <SecondaryLockView state={state} />;
      case 'lock-primary':
        return <PrimaryLockView state={state} />;
      case 'main':
      default:
        return <MainPanelView state={state} startWithCover />;
    }
  };

  return <I18nProvider language={language}>{renderView()}</I18nProvider>;
};
