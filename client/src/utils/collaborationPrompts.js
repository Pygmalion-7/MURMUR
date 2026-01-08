/**
 * 协作提示系统核心逻辑
 * 管理团队提示和个人提示的触发条件
 */

import { 
  PROMPT_CONFIG,
  TEAM_PROMPT_LEVEL_1,
  TEAM_PROMPT_LEVEL_2,
  INDIVIDUAL_FUNCTIONAL_PROMPTS
} from '../config/collaborationPrompts.js';

/**
 * 提示状态管理器
 */
class CollaborationPromptManager {
  constructor() {
    // 会话级别状态
    this.meetingStartTime = null;
    this.lastTeamPromptTime = 0;
    this.highGiniStartTime = null; // 当前一轮 Gini 持续高于阈值的起点

    // 成员级别状态
    this.lowParticipationSince = {}; // memberId -> timestamp
    this.functionalPromptCount = {}; // memberId -> count
    this.lastFunctionalPromptTime = {}; // memberId -> timestamp
    this.usedFunctionalPrompts = {}; // memberId -> Set<index> 已使用的提示索引
  }

  /**
   * 初始化会议开始时间
   */
  initializeMeeting(meetingStartTime) {
    this.meetingStartTime = meetingStartTime || Date.now();
    this.lastTeamPromptTime = 0;
    this.highGiniStartTime = null;
    this.lowParticipationSince = {};
    this.functionalPromptCount = {};
    this.lastFunctionalPromptTime = {};
    this.usedFunctionalPrompts = {};
  }

  /**
   * 检查是否已过预热期
   */
  isWarmupComplete() {
    if (!this.meetingStartTime) return false;
    return Date.now() - this.meetingStartTime >= PROMPT_CONFIG.WARMUP_DURATION;
  }

  /**
   * 计算滚动窗口内的参与度占比
   * @param {Array} users - 用户列表
   * @param {number} windowSize - 窗口大小（毫秒）
   * @returns {Object} memberId -> participationRatio
   */
  calculateWindowParticipationRatios(users, windowSize = PROMPT_CONFIG.PARTICIPATION_WINDOW_SIZE) {
    if (!users || users.length === 0) return {};

    const totalScore = users.reduce((sum, u) => sum + (u.participationScore || 0), 0);
    if (totalScore === 0) {
      // 如果总分为0，返回均等占比
      const equalRatio = 1 / users.length;
      return users.reduce((acc, u) => {
        acc[u.userId] = equalRatio;
        return acc;
      }, {});
    }

    const n = users.length;
    const ratios = {};
    users.forEach(user => {
      ratios[user.userId] = (user.participationScore || 0) / totalScore;
    });

    return ratios;
  }

  /**
   * 检测低参与成员
   * @param {Array} users - 用户列表
   * @param {Object} ratios - 参与度占比对象
   * @returns {Array} 低参与成员ID列表
   */
  detectLowParticipationMembers(users, ratios) {
    if (!users || users.length === 0) return [];

    const n = users.length;
    const threshold = 1 / (2 * n); // T_low = 1 / (2 * n)

    const now = Date.now();
    const lowParticipationMembers = [];

    users.forEach(user => {
      const ratio = ratios[user.userId] || 0;
      const userId = user.userId;

      if (ratio < threshold) {
        // 低于阈值，开始计时或继续计时
        if (!this.lowParticipationSince[userId]) {
          this.lowParticipationSince[userId] = now;
        }

        // 检查是否持续低参与达到窗口时间
        const duration = now - this.lowParticipationSince[userId];
        if (duration >= PROMPT_CONFIG.LOW_PARTICIPATION_WINDOW) {
          lowParticipationMembers.push(userId);
        }
      } else {
        // 高于阈值，清空计时
        this.lowParticipationSince[userId] = null;
      }
    });

    return lowParticipationMembers;
  }

  /**
   * 更新 Gini 状态并检查团队提示
   * @param {number} giniCoefficient - 当前 Gini 系数
   * @returns {Object|null} 团队提示信息 { level: 1|2, message: string } 或 null
   */
  checkTeamPrompt(giniCoefficient) {
    const now = Date.now();

    // 检查预热期
    if (!this.isWarmupComplete()) {
      return null;
    }

    // 检查冷却时间
    if (now - this.lastTeamPromptTime < PROMPT_CONFIG.TEAM_PROMPT_MIN_INTERVAL) {
      return null;
    }

    // 检查 Gini 阈值
    if (giniCoefficient <= PROMPT_CONFIG.GINI_THRESHOLD) {
      // Gini 低于阈值，清空高 Gini 计时
      this.highGiniStartTime = null;
      return null;
    }

    // Gini 高于阈值
    if (!this.highGiniStartTime) {
      // 首次高于阈值，开始计时
      this.highGiniStartTime = now;
      // 返回第一层提示
      return {
        level: 1,
        message: this.getRandomTeamPrompt(1),
      };
    }

    // 检查是否持续高 Gini
    const duration = now - this.highGiniStartTime;
    if (duration >= PROMPT_CONFIG.PERSISTENT_IMBALANCE_DURATION) {
      // 持续不平衡，返回第二层提示
      this.highGiniStartTime = null; // 重置计时，避免重复提示
      this.lastTeamPromptTime = now;
      return {
        level: 2,
        message: this.getRandomTeamPrompt(2),
      };
    }

    // 首次检测到高 Gini，返回第一层提示
    if (duration < 1000) { // 刚检测到，1秒内
      this.lastTeamPromptTime = now;
      return {
        level: 1,
        message: this.getRandomTeamPrompt(1),
      };
    }

    return null;
  }

  /**
   * 检查个人提示
   * @param {string} memberId - 成员ID
   * @param {Array} users - 用户列表
   * @param {number} giniCoefficient - 当前 Gini 系数
   * @returns {Object|null} 个人提示信息 { type: 'functional', message: string, index: number } 或 null
   */
  checkIndividualPrompt(memberId, users, giniCoefficient) {
    // 检查预热期
    if (!this.isWarmupComplete()) {
      return null;
    }

    // 检查团队是否不平衡
    if (giniCoefficient <= PROMPT_CONFIG.GINI_THRESHOLD) {
      return null;
    }

    // 计算参与度占比
    const ratios = this.calculateWindowParticipationRatios(users);
    const lowParticipationMembers = this.detectLowParticipationMembers(users, ratios);

    // 检查是否为低参与成员
    if (!lowParticipationMembers.includes(memberId)) {
      return null;
    }

    // 检查功能性提示条件
    const now = Date.now();
    const lastPromptTime = this.lastFunctionalPromptTime[memberId] || 0;
    const promptCount = this.functionalPromptCount[memberId] || 0;

    // 检查间隔和次数限制
    if (now - lastPromptTime < PROMPT_CONFIG.INDIVIDUAL_FUNCTIONAL_PROMPT_INTERVAL) {
      return null;
    }

    if (promptCount >= PROMPT_CONFIG.MAX_FUNCTIONAL_PROMPTS_PER_MEMBER) {
      return null;
    }

    // 获取下一个未使用的提示
    const usedIndices = this.usedFunctionalPrompts[memberId] || new Set();
    const availableIndices = [0, 1, 2].filter(idx => !usedIndices.has(idx));

    if (availableIndices.length === 0) {
      return null; // 所有提示都已使用
    }

    const promptIndex = availableIndices[0]; // 按顺序使用
    usedIndices.add(promptIndex);
    this.usedFunctionalPrompts[memberId] = usedIndices;

    // 更新状态
    this.functionalPromptCount[memberId] = promptCount + 1;
    this.lastFunctionalPromptTime[memberId] = now;

    return {
      type: 'functional',
      message: this.getFunctionalPrompt(promptIndex),
      index: promptIndex,
    };
  }

  /**
   * 检查是否应该显示句式起始提示条
   * @param {string} memberId - 成员ID
   * @param {Array} users - 用户列表
   * @param {number} giniCoefficient - 当前 Gini 系数
   * @returns {boolean}
   */
  shouldShowSentenceStarterBar(memberId, users, giniCoefficient) {
    // 检查预热期
    if (!this.isWarmupComplete()) {
      return false;
    }

    // 检查团队是否不平衡
    if (giniCoefficient <= PROMPT_CONFIG.GINI_THRESHOLD) {
      return false;
    }

    // 计算参与度占比
    const ratios = this.calculateWindowParticipationRatios(users);
    const lowParticipationMembers = this.detectLowParticipationMembers(users, ratios);

    // 检查是否为低参与成员
    return lowParticipationMembers.includes(memberId);
  }

  /**
   * 获取随机团队提示
   */
  getRandomTeamPrompt(level) {
    const prompts = level === 1 ? TEAM_PROMPT_LEVEL_1 : TEAM_PROMPT_LEVEL_2;
    return prompts[Math.floor(Math.random() * prompts.length)];
  }

  /**
   * 获取功能性提示
   */
  getFunctionalPrompt(index) {
    return INDIVIDUAL_FUNCTIONAL_PROMPTS[index] || INDIVIDUAL_FUNCTIONAL_PROMPTS[0];
  }
}

export { CollaborationPromptManager };

