/**
 * 协作提示系统配置
 * 集中管理所有阈值和时间常量，方便后期调整
 */

export const PROMPT_CONFIG = {
  // 预热时间：会议开始后等待3分钟才开始提示
  WARMUP_DURATION: 180_000, // 3分钟 = 180秒 = 180000毫秒

  // Gini 系数阈值：超过此值视为不平衡
  GINI_THRESHOLD: 0.3,

  // 团队提示相关
  PERSISTENT_IMBALANCE_DURATION: 60_000, // 持续不平衡时间：60秒
  TEAM_PROMPT_MIN_INTERVAL: 180_000, // 团队提示最小间隔：3分钟

  // 个人提示相关
  LOW_PARTICIPATION_WINDOW: 180_000, // 低参与度检测窗口：3分钟
  INDIVIDUAL_FUNCTIONAL_PROMPT_INTERVAL: 60_000, // 个人功能性提示间隔：60秒
  MAX_FUNCTIONAL_PROMPTS_PER_MEMBER: 3, // 每个成员每会最多3次功能性提示

  // 滚动窗口大小（用于计算最近N分钟的参与度）
  PARTICIPATION_WINDOW_SIZE: 180_000, // 3分钟
};

// 团队提示文案（第一层：温和觉察）
export const TEAM_PROMPT_LEVEL_1 = [
  "It seems that not everyone’s voice has been heard yet.",
];

// 团队提示文案（第二层：结构性建议）
export const TEAM_PROMPT_LEVEL_2 = [
  "You can record new discussion progress in the shared notes.",
  "Any new ideas can be posted in the chat.",
  "You could slow the pace slightly to invite more perspectives.",
];

// 个人功能性提示文案（按顺序使用，每种只出现一次）
export const INDIVIDUAL_FUNCTIONAL_PROMPTS = [
  "Check the live topics to see if there's something you'd like to add.",
  "Try pinning a message to the video window when you send it.",
  "If it's hard to jump in, try using the raise hand feature.",
];

// 句式起始语模板（需要替换话题关键词）
export const SENTENCE_STARTER_TEMPLATES = [
  "I agree, because {keyword}...",
  "I have a question, because {keyword}...",
  "I'd like to add something about {keyword}...",
];

// 通用句式起始语（当无法获取话题关键词时使用）
export const GENERIC_SENTENCE_STARTERS = [
  "I agree, because...",
  "I have a question, because...",
  "I'd like to add something...",
];

