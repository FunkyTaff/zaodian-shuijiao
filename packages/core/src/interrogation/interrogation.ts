import type { InterrogationAnswer, LedgerStats, QuestionItem } from '../types.js';

export interface AnswerValidationResult {
  valid: boolean;
  effectiveLength: number;
  reason?: string;
}

/**
 * 校验单条拷问回答是否敷衍/灌水
 */
export function validateInterrogationAnswer(
  rawText: string,
  minChars: number,
): AnswerValidationResult {
  const normalized = rawText.replace(/\s+/g, '');
  const effectiveLength = [...normalized].length;

  if (effectiveLength < minChars) {
    return {
      valid: false,
      effectiveLength,
      reason: `还差 ${minChars - effectiveLength} 个有效字，请认真面对自己的回答`,
    };
  }

  // 检测连续重复同一字符（如 aaaaaa / 111111 / 哈哈哈哈哈哈）
  if (/(.)\1{4,}/u.test(normalized)) {
    return {
      valid: false,
      effectiveLength,
      reason: '检测到大量连续重复字符，请认真写下真实理由',
    };
  }

  // 检测唯一字符占比过低（例如不断重复“我想继续写我想继续写”）
  const uniqueChars = new Set([...normalized.toLowerCase()]);
  const minUnique = Math.max(4, Math.floor(Math.min(effectiveLength, 30) * 0.25));
  if (uniqueChars.size < minUnique) {
    return {
      valid: false,
      effectiveLength,
      reason: '重复内容过多，请换一种具体的表达写清楚原因',
    };
  }

  // 检测短循环串灌水（例如 "123123123123"）
  const chunkMatch = normalized.match(/^(.{2,6})\1{2,}/u);
  if (chunkMatch) {
    return {
      valid: false,
      effectiveLength,
      reason: '检测到机械重复灌水，请认真回答问题',
    };
  }

  return { valid: true, effectiveLength };
}

/**
 * 从题库中随机抽取 N 道题，优先避开最近刚答过的题，并尽量包含至少一道高冲击题目
 */
export function pickInterrogationQuestions(
  bank: QuestionItem[],
  count: number,
  recentlyUsedIds: string[] = [],
  rng: () => number = Math.random,
): QuestionItem[] {
  if (bank.length === 0 || count <= 0) return [];

  const recentSet = new Set(recentlyUsedIds);
  const fresh = bank.filter((q) => !recentSet.has(q.id));
  const pool = fresh.length >= count ? [...fresh] : [...bank];

  const shuffle = <T>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const highImpact = shuffle(pool.filter((q) => q.highImpact));
  const normal = shuffle(pool.filter((q) => !q.highImpact));

  const picked: QuestionItem[] = [];
  if (highImpact.length > 0) {
    picked.push(highImpact.shift()!);
  }

  const remaining = shuffle([...highImpact, ...normal]);
  for (const q of remaining) {
    if (picked.length >= count) break;
    picked.push(q);
  }

  // 若池子不够，从原题库补齐不重复项
  if (picked.length < count) {
    const pickedIds = new Set(picked.map((q) => q.id));
    for (const q of shuffle(bank)) {
      if (picked.length >= count) break;
      if (!pickedIds.has(q.id)) {
        picked.push(q);
        pickedIds.add(q.id);
      }
    }
  }

  return picked;
}

export interface GatekeeperContext {
  snoozeCountTonight: number;
  overdraftMinutesTonight: number;
  stats: LedgerStats;
  minCharsPerAnswer: number;
}

export interface GatekeeperEvaluation {
  approved: boolean;
  feedback?: string;
  followUpQuestion?: string;
}

/**
 * 预留 V1.5 AI 门卫扩展点：本地题库与 AI 辩论审核共享同一契约
 */
export interface IGatekeeperProvider {
  readonly id: 'local' | 'ai';
  evaluate(
    answers: InterrogationAnswer[],
    context: GatekeeperContext,
  ): Promise<GatekeeperEvaluation>;
}

export class LocalQuestionBankProvider implements IGatekeeperProvider {
  readonly id = 'local' as const;

  async evaluate(
    answers: InterrogationAnswer[],
    context: GatekeeperContext,
  ): Promise<GatekeeperEvaluation> {
    if (answers.length === 0) {
      return { approved: false, feedback: '请先回答所有拷问问题' };
    }
    for (let i = 0; i < answers.length; i++) {
      const res = validateInterrogationAnswer(
        answers[i].answer,
        context.minCharsPerAnswer,
      );
      if (!res.valid) {
        return {
          approved: false,
          feedback: `第 ${i + 1} 题未通过：${res.reason}`,
        };
      }
    }
    return { approved: true };
  }
}
