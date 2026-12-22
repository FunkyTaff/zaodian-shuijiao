import React, { useState } from 'react';
import { Clock, Feather, Moon, Send, X } from 'lucide-react';
import type { DesktopAppState } from '../../../shared/ipc.js';
import { useI18n } from '../i18n.js';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const WarmTintView: React.FC = () => {
  return (
    <div
      className="pointer-events-none h-screen w-screen"
      style={{
        boxShadow: 'inset 0 0 110px 18px rgba(224, 155, 70, 0.16)',
        background: 'rgba(255, 168, 76, 0.03)',
      }}
    />
  );
};

export const Warn30mView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  const remainMs = state.session.plannedShutdownAt - state.now;
  const remainMin = Math.max(1, Math.ceil(remainMs / 60_000));

  return (
    <div className="flex h-screen w-screen items-center justify-center p-2">
      <div className="flex w-full items-center gap-3 rounded-2xl border border-amber-400/20 bg-[#121620]/95 px-4 py-3 shadow-2xl backdrop-blur-xl">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
          <Moon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-300">
              {pick(`距离关电脑还有 ${remainMin} 分钟`, `${remainMin}m until PC shutdown`)}
            </span>
            <button
              type="button"
              onClick={() => void window.zaodianApi.hideWarningWindow()}
              className="text-slate-500 transition hover:text-slate-300"
              title={pick('暂时收起', 'Dismiss')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-slate-300">
            {pick(
              '停止开新坑——AI 负责卷，人负责睡，开始规划这一轮的收尾节奏。',
              'Stop starting new tasks—let AI grind while you sleep; begin wrapping up.',
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

export const Warn10mView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  const [text, setText] = useState('');
  const [savedTip, setSavedTip] = useState(false);
  const remainMs = state.session.plannedShutdownAt - state.now;

  const handleSave = async () => {
    if (!text.trim()) return;
    const res = await window.zaodianApi.addInspiration(text, 'warn_10m');
    if (res.ok) {
      setText('');
      setSavedTip(true);
      setTimeout(() => setSavedTip(false), 2200);
    }
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center p-2">
      <div className="flex h-full w-full flex-col rounded-2xl border border-amber-400/30 bg-[#121620]/96 p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Feather className="h-4 w-4 text-amber-300" />
            <span className="text-xs font-semibold text-amber-300">
              {pick(
                `收尾提醒 · 剩余 ${formatCountdown(remainMs)}`,
                `Wrap-up · ${formatCountdown(remainMs)} left`,
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void window.zaodianApi.hideWarningWindow()}
            className="text-slate-500 transition hover:text-slate-300"
            title={pick('收起', 'Dismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-slate-300">
          {pick(
            '保存当前进度，把脑子里没跑完的灵感先封存给明天的自己：',
            'Save your work and park any unfinished ideas for tomorrow morning:',
          )}
        </p>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder={pick(
            '写下明早第一条 Prompt 或攒给明天 AI 的任务…（Ctrl+Enter 存入灵感箱）',
            'Drop tomorrow’s first prompt or task for AI… (Ctrl+Enter to save)',
          )}
          className="mt-2.5 flex-1 resize-none rounded-xl border border-white/10 bg-[#0b0d12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400/50"
        />

        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-[11px] text-emerald-300">
            {savedTip
              ? pick('已安全写入本地 Markdown 灵感箱', 'Saved to local Markdown inbox')
              : pick('同步写入 inspirations/', 'Synced to inspirations/')}
          </span>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!text.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/90 px-3 py-1.5 text-xs font-medium text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
            {pick('封存灵感', 'Save Idea')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const Warn5mView: React.FC<{ state: DesktopAppState }> = ({ state }) => {
  const { pick } = useI18n();
  const isSnoozeWarn = state.session.phase === 'SNOOZE_WARN';
  const lastSnooze = state.session.snoozes[state.session.snoozes.length - 1];
  const remainMs = isSnoozeWarn
    ? (lastSnooze?.endsAt ?? state.now) - state.now
    : state.session.plannedShutdownAt - state.now;

  return (
    <div className="flex h-screen w-screen items-center justify-center p-1">
      <div
        className={`flex w-full items-center justify-between gap-3 rounded-full border px-4 py-2.5 shadow-2xl backdrop-blur-xl ${
          isSnoozeWarn
            ? 'border-rose-400/40 bg-[#1a1117]/95'
            : 'border-amber-400/35 bg-[#141722]/95'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Clock
            className={`h-4 w-4 shrink-0 ${
              isSnoozeWarn ? 'text-rose-400' : 'text-amber-300'
            }`}
          />
          <span className="truncate text-xs text-slate-200">
            {isSnoozeWarn
              ? pick(
                  `贪睡即将结束 · 承诺：${lastSnooze?.commitment ?? '完成收尾'}`,
                  `Snooze ending · Promise: ${lastSnooze?.commitment ?? 'Wrap up'}`,
                )
              : pick(
                  '最后收尾保存 · 即将进入 5 分钟冷静期',
                  'Final save · 5-min cooling lock starting soon',
                )}
          </span>
        </div>
        <span
          className={`tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
            isSnoozeWarn
              ? 'bg-rose-500/15 text-rose-300'
              : 'bg-amber-400/15 text-amber-200'
          }`}
        >
          {formatCountdown(remainMs)}
        </span>
      </div>
    </div>
  );
};
