// 行为类型到分数的映射
const ACTION_SCORES = {
  'SPEAK': 0,                    // 打开并关闭麦克风：不再影响分数
  'SEND_MESSAGE': 1,              // 发普通消息：每条 = 1 分
  'PIN_NOTE_FROM_MESSAGE': 1,     // 将消息右键pinnote = 1分
  'PIN_NOTE': 2,                  // 直接发送pinnote消息 = 2分
  'REACTION': 0,                  // 表情reaction：不再影响分数
  'RAISE_HAND': 0,                // 举手：不再影响分数
  'UPDATE_NOTE': 0.5              // note编辑并保存：每次 = 0.5 分
};

export function getScoreForAction(type) {
  return ACTION_SCORES[type] || 0;
}

