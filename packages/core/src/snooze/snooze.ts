export interface SnoozeTierPolicy {
  tierIndex: number; // 1, 2, 3
  allowedMinutes: number[];
  questionCount: number;
  minCharsPerAnswer: number;
  forcedWaitSec: number;
  warningLabel: string;
}

/**
 * 根据当晚已发生的贪睡次数，计算下一次续命的阶梯代价
 * @param completedSnoozesTonight 当晚已经用过的贪睡次数（0 表示即将进行第 1 次贪睡）
 */
export function getSnoozeTierPolicy(completedSnoozesTonight: number): SnoozeTierPolicy {
  if (completedSnoozesTonight <= 0) {
    return {
      tierIndex: 1,
      allowedMinutes: [10, 15, 20],
      questionCount: 2,
      minCharsPerAnswer: 20,
      forcedWaitSec: 0,
      warningLabel: '第 1 次收尾续命：仅限完成单一收尾任务，切勿开新坑。',
    };
  }

  if (completedSnoozesTonight === 1) {
    return {
      tierIndex: 2,
      allowedMinutes: [10, 15],
      questionCount: 3,
      minCharsPerAnswer: 30,
      forcedWaitSec: 30,
      warningLabel: '第 2 次续命预警：大脑已进入疲劳透支，答题后需静默冷却 30 秒。',
    };
  }

  return {
    tierIndex: 3,
    allowedMinutes: [5, 10],
    questionCount: 4,
    minCharsPerAnswer: 40,
    forcedWaitSec: 60,
    warningLabel: '高危连环续命：已严重透支明天的精力与免疫力，答题后需强制冷却 60 秒！',
  };
}

export interface CommitmentValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateSnoozeCommitment(raw: string): CommitmentValidationResult {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  const effectiveLen = [...cleaned.replace(/\s+/g, '')].length;
  if (effectiveLen < 6) {
    return {
      valid: false,
      reason: '请写清本次唯一收尾动作（至少 6 个字），例如“跑完当前测试并提交代码”',
    };
  }
  if (/(.)\1{4,}/u.test(cleaned)) {
    return {
      valid: false,
      reason: '承诺内容存在重复灌水，请写下真实的具体收尾目标',
    };
  }
  return { valid: true };
}
