import React, { createContext, useContext } from 'react';
import type {
  AppLanguage,
  BreathingPresetId,
  CoolingAudioTrackId,
  JournalMood,
  PowerActionType,
  SettlementTier,
} from '@zaodian/core';

export interface I18nContextValue {
  lang: AppLanguage;
  isEn: boolean;
  pick: (zh: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'zh-CN',
  isEn: false,
  pick: (zh) => zh,
});

export const I18nProvider: React.FC<{
  language?: AppLanguage;
  children: React.ReactNode;
}> = ({ language = 'zh-CN', children }) => {
  const lang: AppLanguage = language === 'en-US' ? 'en-US' : 'zh-CN';
  const isEn = lang === 'en-US';
  const pick = (zh: string, en: string) => (isEn ? en : zh);
  return React.createElement(
    I18nContext.Provider,
    { value: { lang, isEn, pick } },
    children,
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function getTierLabel(tier: SettlementTier, lang: AppLanguage): string {
  if (lang === 'en-US') {
    switch (tier) {
      case 'perfect':
        return 'Perfect Sleep';
      case 'recovered':
        return 'Stopped in Time';
      case 'overdraft':
        return 'Late Night';
      case 'interrupted':
        return 'Interrupted / Escaped';
      case 'missed':
        return 'Missed';
    }
  }
  switch (tier) {
    case 'perfect':
      return '完美早睡';
    case 'recovered':
      return '及时收手';
    case 'overdraft':
      return '熬夜透支';
    case 'interrupted':
      return '中断/逃生';
    case 'missed':
      return '未打卡';
  }
}

export function getJournalMoodLabel(mood: JournalMood, lang: AppLanguage): string {
  if (lang === 'en-US') {
    switch (mood) {
      case 'energized':
        return 'Energized';
      case 'steady':
        return 'Steady';
      case 'tired':
        return 'Tired';
      case 'anxious':
        return 'Restless';
    }
  }
  switch (mood) {
    case 'energized':
      return '精力充沛';
    case 'steady':
      return '平稳专注';
    case 'tired':
      return '有些疲惫';
    case 'anxious':
      return '思绪繁杂';
  }
}

export function getPowerActionLabel(action: PowerActionType, lang: AppLanguage): string {
  if (lang === 'en-US') {
    if (action === 'hibernate') return 'Hibernate';
    if (action === 'shutdown') return 'Shut Down';
    return 'Sleep';
  }
  if (action === 'hibernate') return '休眠';
  if (action === 'shutdown') return '关机';
  return '睡眠';
}

export function getCoolingTrackMetaLocalized(
  id: CoolingAudioTrackId,
  lang: AppLanguage,
): { label: string; shortLabel: string; badge: string; description: string } {
  if (lang === 'en-US') {
    switch (id) {
      case 'mandarin_breathing':
        return {
          label: 'Breathing Meditation (UCLA Mindful · English)',
          shortLabel: 'Guided Breathing',
          badge: 'Voice 5m31s + Piano Bed',
          description:
            'Official UCLA Mindful English breathing meditation by Diana Winston (5m 31s) layered over soft piano. Cooling extends automatically so the track completes before muting.',
        };
      case 'mandarin_bodyscan':
        return {
          label: 'Short Body Scan (UCLA Mindful · English)',
          shortLabel: 'Body Scan',
          badge: 'Voice 2m44s + Piano Bed',
          description:
            'Gentle head-to-toe relaxation guide by Diana Winston (2m 44s) layered over soft piano, blending smoothly into calm piano before sleep mute.',
        };
      case 'piano_gymnopedie':
        return {
          label: 'Erik Satie – Gymnopédie No. 1',
          shortLabel: 'Soft Piano',
          badge: 'Solo Piano · Loop',
          description:
            'Classic late-night solo piano (3m 03s loop). Calm, minimal, and non-distracting.',
        };
      case 'synth_chime':
        return {
          label: 'Minimal Breathing Chime',
          shortLabel: 'Breath Chime',
          badge: 'Soft Synth',
          description:
            'Soft sine cues aligned with inhale, hold, and exhale phases—ideal for eyes-closed breathing.',
        };
      case 'custom':
        return {
          label: 'Custom Local Audio',
          shortLabel: 'Custom Audio',
          badge: 'Local Import',
          description:
            'Import any local calm music or sleep track (MP3 / WAV / OGG / M4A / FLAC).',
        };
    }
  }
  switch (id) {
    case 'mandarin_breathing':
      return {
        label: '中文呼吸引导（UCLA 正念）',
        shortLabel: '中文呼吸引导',
        badge: '真人语音 5分33秒 + 钢琴铺底',
        description:
          'UCLA 正念中心官方普通话呼吸引导（5 分 33 秒），轻柔钢琴全程铺底，冷静期会自动等整段完整放完再静音',
      };
    case 'mandarin_bodyscan':
      return {
        label: '中文身体扫描放松（UCLA 正念）',
        shortLabel: '中文身体扫描',
        badge: '真人语音 4分09秒 + 钢琴铺底',
        description:
          '温和引导从头到脚依次放松眉心、肩颈与四肢（4 分 09 秒），轻柔钢琴铺底并完整放完再静音',
      };
    case 'piano_gymnopedie':
      return {
        label: '萨蒂《吉诺佩蒂第一号》',
        shortLabel: '钢琴轻音乐',
        badge: '钢琴轻音乐 · 循环',
        description:
          'Erik Satie 经典深夜助眠钢琴独奏（3 分 03 秒循环），纯净克制不抢思绪',
      };
    case 'synth_chime':
      return {
        label: '极简呼吸节拍提示音',
        shortLabel: '节拍提示音',
        badge: '合成轻音',
        description:
          '随呼吸环吸气、屏息、呼气节点响起柔和正弦提示音，适合闭眼跟拍',
      };
    case 'custom':
      return {
        label: '自定义本地音频',
        shortLabel: '自定义音频',
        badge: '本地导入',
        description:
          '导入你电脑里收藏的任意轻音乐或睡前引导音频（MP3 / WAV / OGG / M4A / FLAC）',
      };
  }
}

export function getBreathingPatternLocalized(
  id: BreathingPresetId,
  lang: AppLanguage,
): { label: string; description: string } {
  if (lang === 'en-US') {
    if (id === '4-7-8') {
      return {
        label: '4-7-8 Deep Sleep',
        description: 'Classic sleep cadence that lowers heart rate and quiets mental chatter.',
      };
    }
    if (id === '4-2-6') {
      return {
        label: '4-2-6 Light Relax',
        description: 'Gentle shorter hold, easy for beginners winding down.',
      };
    }
    return {
      label: '4-4-6 Calm Downshift',
      description: 'Extended exhale activates parasympathetic calm after intense creative focus.',
    };
  }
  if (id === '4-7-8') {
    return {
      label: '4-7-8 深度助眠',
      description: '经典助眠节拍，强效压低心率与思绪活跃度',
    };
  }
  if (id === '4-2-6') {
    return {
      label: '4-2-6 轻盈放松',
      description: '屏息负担更轻，适合刚开始尝试呼吸放松时使用',
    };
  }
  return {
    label: '4-4-6 舒缓降频',
    description: '温和拉长呼气，激活副交感神经，适合高亢奋创作后降速',
  };
}

export function getSnoozeWarningLocalized(tierIndex: number, lang: AppLanguage): string {
  if (lang === 'en-US') {
    if (tierIndex <= 1) {
      return 'First extension tonight: wrap up quickly and protect tomorrow’s energy.';
    }
    if (tierIndex === 2) {
      return 'Second extension: your judgment is already dropping—stop opening new tasks.';
    }
    return 'High-risk consecutive overtime: each extra minute steals directly from tomorrow’s health.';
  }
  if (tierIndex <= 1) {
    return '首次贪睡：请只收尾当前任务，尽快上床休息';
  }
  if (tierIndex === 2) {
    return '二次贪睡：你的疲劳度已明显上升，请立刻收尾';
  }
  return '高危连续透支：每一分钟都在透支明天的精力与免疫力';
}

export function getHonestDowngradeReasons(lang: AppLanguage): string[] {
  return lang === 'en-US'
    ? ['Scrolled phone in bed', 'Unexpected task came up', 'Insomnia / hard to fall asleep']
    : ['睡前刷手机', '临时有事忙晚了', '失眠难入睡'];
}
