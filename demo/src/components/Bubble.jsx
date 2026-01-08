import { useMemo } from 'react';

function Bubble({ user, giniCoefficient, totalScore, isCurrentUser, userCount }) {
  const { size, color } = useMemo(() => {
    // 计算大小
    const baseSize = 60;
    const k = 2;
    const size = Math.min(baseSize + user.participationScore * k, 140);

    // 计算颜色
    let color = '#888888'; // 默认中性灰

    if (giniCoefficient > 0.3 && userCount > 0) {
      const ratio = totalScore > 0 ? (user.participationScore / totalScore) * 100 : 0;
      const n = userCount;
      const highThreshold = (2 / n) * 100; // 2/n 转换为百分比
      const lowThreshold = (1 / (2 * n)) * 100; // 1/(2n) 转换为百分比

      if (ratio > highThreshold) {
        color = '#FF8C42'; // 暖橙
      } else if (ratio < lowThreshold) {
        color = '#4A90E2'; // 冷蓝
      } else {
        color = '#888888'; // 中性灰
      }
    }

    return { size, color };
  }, [user.participationScore, giniCoefficient, totalScore, userCount]);

  // 半圆形：只显示下半部分
  const halfSize = size / 2;
  
  return (
    <div
      className={`bubble bubble-semicircle ${isCurrentUser ? 'current-user' : ''}`}
      style={{
        width: `${size}px`,
        height: `${halfSize}px`,
        backgroundColor: color,
        borderRadius: `0 0 ${size}px ${size}px`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: '8px',
        color: 'white',
        fontWeight: 'bold',
        fontSize: `${size * 0.25}px`,
        position: 'relative',
        transition: 'all 0.3s ease',
        boxShadow: isCurrentUser ? '0 0 10px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.2)',
        overflow: 'hidden'
      }}
    >
      <div className="bubble-label" style={{ fontSize: `${size * 0.2}px` }}>{user.label}</div>
      <div className="bubble-score" style={{ fontSize: `${size * 0.18}px` }}>{user.participationScore}</div>
    </div>
  );
}

export default Bubble;

