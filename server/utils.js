// 生成房间ID：一个大写字母+一个数字（例如：A1, B2, C3）
export function generateRoomId() {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const numbers = '0123456789';
  const letter = letters.charAt(Math.floor(Math.random() * letters.length));
  const number = numbers.charAt(Math.floor(Math.random() * numbers.length));
  return letter + number;
}

// 获取标签（A/B/C/D）
export function getLabelForUser(room) {
  const labels = ['A', 'B', 'C', 'D'];
  const usedLabels = Object.values(room.users).map(u => u.label);
  for (const label of labels) {
    if (!usedLabels.includes(label)) {
      return label;
    }
  }
  return null;
}

