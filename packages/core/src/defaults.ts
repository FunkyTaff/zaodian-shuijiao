import type {
  AppLanguage,
  AppSettings,
  BreathingPattern,
  BreathingPresetId,
  CoolingAudioTrackId,
  CoolingAudioTrackMeta,
  DaytimeBreakSettings,
  QuestionItem,
} from './types.js';

export const COOLING_AUDIO_TRACKS: Record<CoolingAudioTrackId, CoolingAudioTrackMeta> = {
  mandarin_breathing: {
    id: 'mandarin_breathing',
    label: '中文呼吸引导（UCLA 正念）',
    badge: '真人语音 5分33秒 + 钢琴铺底',
    description: 'UCLA 正念中心官方普通话呼吸引导（5 分 33 秒），轻柔钢琴全程铺底，冷静期会自动等整段完整放完再静音',
    fileName: 'mandarin-breathing.mp3',
    fileNameByLang: {
      'zh-CN': 'mandarin-breathing.mp3',
      'en-US': 'english-breathing.mp3',
    },
    loop: false,
    durationSec: 333,
    durationSecByLang: {
      'zh-CN': 333,
      'en-US': 331,
    },
  },
  mandarin_bodyscan: {
    id: 'mandarin_bodyscan',
    label: '中文身体扫描放松（UCLA 正念）',
    badge: '真人语音 4分09秒 + 钢琴铺底',
    description: '温和引导从头到脚依次放松眉心、肩颈与四肢（4 分 09 秒），轻柔钢琴铺底并完整放完再静音',
    fileName: 'mandarin-bodyscan.mp3',
    fileNameByLang: {
      'zh-CN': 'mandarin-bodyscan.mp3',
      'en-US': 'english-bodyscan.mp3',
    },
    loop: false,
    durationSec: 249,
    durationSecByLang: {
      'zh-CN': 249,
      'en-US': 164,
    },
  },
  piano_gymnopedie: {
    id: 'piano_gymnopedie',
    label: '萨蒂《吉诺佩蒂第一号》',
    badge: '钢琴轻音乐 · 循环',
    description: 'Erik Satie 经典深夜助眠钢琴独奏（3 分 03 秒循环），纯净克制不抢思绪',
    fileName: 'piano-gymnopedie.ogg',
    loop: true,
  },
  synth_chime: {
    id: 'synth_chime',
    label: '极简呼吸节拍提示音',
    badge: '合成轻音',
    description: '随呼吸环吸气、屏息、呼气节点响起柔和正弦提示音，适合闭眼跟拍',
    loop: false,
  },
  custom: {
    id: 'custom',
    label: '自定义本地音频',
    badge: '本地导入',
    description: '导入你电脑里收藏的任意轻音乐或睡前引导音频（MP3 / WAV / OGG / M4A / FLAC）',
    loop: true,
  },
};

export const BREATHING_PATTERNS: Record<BreathingPresetId, BreathingPattern> = {
  '4-4-6': {
    id: '4-4-6',
    label: '4-4-6 舒缓降频',
    inhaleSec: 4,
    holdSec: 4,
    exhaleSec: 6,
    description: '温和拉长呼气，激活副交感神经，适合高亢奋创作后降速',
  },
  '4-7-8': {
    id: '4-7-8',
    label: '4-7-8 深度助眠',
    inhaleSec: 4,
    holdSec: 7,
    exhaleSec: 8,
    description: '经典助眠节拍，强效压低心率与思绪活跃度',
  },
  '4-2-6': {
    id: '4-2-6',
    label: '4-2-6 轻盈放松',
    inhaleSec: 4,
    holdSec: 2,
    exhaleSec: 6,
    description: '屏息负担更轻，适合刚开始尝试呼吸放松时使用',
  },
};

export const DEFAULT_DAYTIME_SETTINGS: DaytimeBreakSettings = {
  enabled: true,
  intervalMinutes: 30,
  breakDurationSec: 30,
  enableLongBreak: true,
  longBreakEveryRounds: 3,
  longBreakDurationSec: 300,
  idleResetMinutes: 5,
  flowDelaySec: 5,
  snoozeMinutes: 5,
  displayMode: 'overlay',
  enableEndChime: true,
  enableHydration: true,
  dailyWaterTargetCups: 8,
  hydrationCutoffBeforeBedMinutes: 90,
};

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh-CN',
  weekdayBedtime: { hour: 23, minute: 30 },
  weekendBedtime: { hour: 0, minute: 0 },
  bufferMinutes: 60,
  coolingTotalSec: 300,
  coolingUnloadSec: 60,
  breathingPreset: '4-4-6',
  minSleepHours: 4,
  audio: {
    autoSetCoolingVolume: true,
    coolingVolumePercent: 35,
    autoMuteOnSleep: true,
    autoRestoreVolumeOnWake: true,
    enableBreathingAudio: true,
    coolingAudioTrack: 'mandarin_breathing',
    customAudioFileName: null,
    customAudioLabel: null,
    enableAmbientNoise: false,
  },
  lockStrength: {
    enableKeyboardHook: true,
    coverAllDisplays: true,
    enableWarmTint: true,
    launchAtLogin: false,
  },
  daytime: { ...DEFAULT_DAYTIME_SETTINGS },
  enableWarnings: {
    warn30m: true,
    warn10m: true,
    warn5m: true,
  },
  gatekeeperMode: 'local',
  tonightOverride: null,
};

export function createDefaultQuestions(now = Date.now()): QuestionItem[] {
  const seeds: Array<Omit<QuestionItem, 'id' | 'createdAt' | 'source'>> = [
    {
      text: '你现在非做不可的这件事，真的差这一晚吗？如果留到明天清醒时做，会有什么实际损失？',
      category: 'impulse',
      highImpact: true,
    },
    {
      text: '回想一下上次连续熬夜直接病倒难受时的感觉：你现在透支精力换来的这十几分钟，值得拿下一周的健康和状态来还吗？',
      category: 'health',
      highImpact: true,
    },
    {
      text: '你是真的需要完成一个明确收尾，还是只是被 AI 的即时反馈勾着想“再跑一轮看看效果”？请诚实区分。',
      category: 'impulse',
      highImpact: true,
    },
    {
      text: '明天醒来时精力满格的你，面对今晚半夜上头堆出来的改动，有多大概率又要推倒重写？',
      category: 'tomorrow',
      highImpact: false,
    },
    {
      text: '你刚才脑子里的灵感，为什么不能直接写进「灵感投递箱」里封存，明天一打开接着开盲盒？',
      category: 'impulse',
      highImpact: false,
    },
    {
      text: '如果今晚破例延迟，明天晚上你大概率会用同样的理由再次破例。你打算怎么阻止自己进入“连续熬夜”？',
      category: 'health',
      highImpact: true,
    },
    {
      text: 'AI 的算力永远不会累，但决定作品上限的是你的审美和直觉。你现在的状态，判断力还剩几成？',
      category: 'tomorrow',
      highImpact: false,
    },
    {
      text: '写下如果此刻立刻解锁，你只允许自己做的唯一收尾动作是什么；除此之外还有没有隐藏的新坑？',
      category: 'impulse',
      highImpact: false,
    },
    {
      text: '今天白天清醒时的自己，为什么特意把这道锁装在电脑上？你现在正在替谁辩护？',
      category: 'self_quote',
      highImpact: true,
    },
    {
      text: '如果明早 9 点需要头脑清醒地推进最重要的事情，你现在继续熬下去会对明天造成什么具体影响？',
      category: 'tomorrow',
      highImpact: false,
    },
    {
      text: '此刻你的眼睛干涩吗、肩颈紧绷吗、心跳偏快吗？如实描述一下你身体正在发出的信号。',
      category: 'health',
      highImpact: false,
    },
    {
      text: '把最好玩的那个点子留给明天开场，把睡觉变成“快进到明天”的按钮，为什么现在做不到？',
      category: 'impulse',
      highImpact: false,
    },
    {
      text: '大睡理论提醒你：AI 负责卷，人负责睡。你今晚熬夜死磕的这几行代码或工作流，过两个月更强的模型可能三秒就写完了——真值得拿健康抢跑吗？',
      category: 'impulse',
      highImpact: true,
    },
    {
      text: '你现在是在做真正不可替代的创造，还是在替 AI 焦虑买单？把更好的身体留给更强的模型，今晚先收手行不行？',
      category: 'health',
      highImpact: true,
    },
    {
      text: '手头这件事能不能先攒成一笔「技术顺差」，留给明天清醒的自己和未来的 AI？如果不能，写清楚它到底哪里非今晚不可。',
      category: 'tomorrow',
      highImpact: false,
    },
  ];

  return seeds.map((item, idx) => ({
    ...item,
    id: `q-default-${idx + 1}`,
    createdAt: now - (seeds.length - idx) * 1000,
    source: 'default',
  }));
}

export const DEFAULT_QUESTIONS_EN: Record<string, string> = {
  'q-default-1':
    'Does what you feel compelled to do right now truly depend on tonight? What real loss happens if you do it tomorrow with a clear mind?',
  'q-default-2':
    'Think back to the last time consecutive late nights made you sick and exhausted. Are these extra 15 minutes worth paying for with next week’s health?',
  'q-default-3':
    'Are you genuinely finishing a clear wrap-up task, or just hooked by instant AI feedback wanting "one more run"? Be honest with yourself.',
  'q-default-4':
    'When you wake up well-rested tomorrow, how likely is it that you will end up rewriting tonight’s tired late-night changes anyway?',
  'q-default-5':
    'Why can’t the idea in your head go straight into the Inspiration Box so you can unpack it fresh tomorrow morning?',
  'q-default-6':
    'If you make an exception tonight, you will likely use the same excuse tomorrow. How will you stop this from becoming a late-night streak?',
  'q-default-7':
    'AI compute never gets tired, but your taste and judgment define the ceiling of your work. What percentage of your real judgment is left right now?',
  'q-default-8':
    'Write down the ONE wrap-up action you allow yourself if you unlock now—are there any hidden rabbit holes attached to it?',
  'q-default-9':
    'Why did your clear-headed daytime self install this lock in the first place? Whose side are you arguing for right now?',
  'q-default-10':
    'If you need a sharp mind at 9 AM tomorrow for what matters most, what concrete damage will staying up right now cause?',
  'q-default-11':
    'Are your eyes dry, shoulders tense, or heart rate elevated right now? Describe the physical signals your body is sending.',
  'q-default-12':
    'Save the most exciting idea as tomorrow’s opener and treat sleep as the fast-forward button to tomorrow—what is stopping you right now?',
  'q-default-13':
    'Great Sleep Theory reminder: AI grinds, humans sleep. The few lines of code or workflow you stay up fighting tonight might take a stronger model 3 seconds in two months—worth trading your health for?',
  'q-default-14':
    'Are you creating something truly irreplaceable right now, or paying for AI anxiety with your body? Save a healthier you for stronger models—can you call it a night?',
  'q-default-15':
    'Can this task wait as "Tech Credit" for a well-rested you and tomorrow’s AI? If not, write down exactly why it must happen tonight.',
};

export function resolveCoolingTrackFileName(
  trackId: CoolingAudioTrackId,
  language: AppLanguage = 'zh-CN',
): string | undefined {
  const meta = COOLING_AUDIO_TRACKS[trackId];
  if (!meta) return undefined;
  return meta.fileNameByLang?.[language] ?? meta.fileName;
}

export function resolveCoolingTrackDurationSec(
  trackId: CoolingAudioTrackId,
  language: AppLanguage = 'zh-CN',
): number | undefined {
  const meta = COOLING_AUDIO_TRACKS[trackId];
  if (!meta) return undefined;
  return meta.durationSecByLang?.[language] ?? meta.durationSec;
}

export function resolveQuestionText(
  question: Pick<QuestionItem, 'id' | 'text'>,
  lang: AppLanguage = 'zh-CN',
): string {
  if (lang === 'en-US' && DEFAULT_QUESTIONS_EN[question.id]) {
    return DEFAULT_QUESTIONS_EN[question.id];
  }
  return question.text;
}
