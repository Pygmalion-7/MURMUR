import { useMemo, useRef } from 'react';

function ParticipationBubble({ score, ratio, giniCoefficient, label, position = 'bottom-right', userCount }) {
  const bubbleRef = useRef(null);

  const { size, color } = useMemo(() => {
    // 计算大小：基于参与百分比（ratio），范围 0-100%
    // 最小大小 70px，最大大小 600px
    const minSize = 70;
    const maxSize = 300;
    // ratio 是 0-100 的百分比，将其映射到 minSize 到 maxSize
    const size = minSize + (ratio / 100) * (maxSize - minSize);

    // 计算颜色
    let color = '#DADDE5'; // 默认中性灰

    if (giniCoefficient > 0.3 && userCount > 0) {
      const n = userCount;
      const highThreshold = (2 / n) * 100; // 2/n 转换为百分比
      const lowThreshold = (1 / (2 * n)) * 100; // 1/(2n) 转换为百分比

      if (ratio > highThreshold) {
        color = '#FFB36A'; // 暖橙
      } else if (ratio < lowThreshold) {
        color = '#AFCBFF'; // 冷蓝
      } else {
        color = '#DADDE5'; // 中性灰
      }
    }

    return { size, color };
  }, [score, ratio, giniCoefficient, userCount]);

  // 气泡应该在wrapper内居中，wrapper的中心在网格中心
  // 这样所有blob的中心都在网格中心，每个tile只显示切片
  
  // 创建云朵形状：6-8个重叠的软圆，形成更不规则的边缘
  // 根据 ratio 生成不同的圆配置，创建自然的云朵形状
  const getCloudCircles = () => {
    // 使用 ratio 的整数部分作为种子，创建不同的云朵形态
    const seed = Math.floor(ratio) % 4;
    const baseRadius = size * 0.35; // 基础半径
    
    // 定义8个圆的位置和大小，形成更不规则的云朵形状
    const circles = [
      // 主圆（中心，最大的圆）
      {
        radius: baseRadius * (1.0 + seed * 0.02),
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)'
      },
      // 右上圆
      {
        radius: baseRadius * (0.75 + (seed + 1) % 4 * 0.02),
        left: '75%',
        top: '30%',
        transform: 'translate(-50%, -50%)'
      },
      // 右下圆
      {
        radius: baseRadius * (0.7 + (seed + 2) % 4 * 0.02),
        left: '78%',
        top: '70%',
        transform: 'translate(-50%, -50%)'
      },
      // 左上圆
      {
        radius: baseRadius * (0.65 + (seed + 3) % 4 * 0.02),
        left: '25%',
        top: '28%',
        transform: 'translate(-50%, -50%)'
      },
      // 左下圆
      {
        radius: baseRadius * (0.6 + seed * 0.02),
        left: '22%',
        top: '72%',
        transform: 'translate(-50%, -50%)'
      },
      // 右侧中间圆
      {
        radius: baseRadius * (0.55 + (seed + 1) % 4 * 0.02),
        left: '80%',
        top: '50%',
        transform: 'translate(-50%, -50%)'
      },
      // 左侧中间圆
      {
        radius: baseRadius * (0.5 + (seed + 2) % 4 * 0.02),
        left: '20%',
        top: '50%',
        transform: 'translate(-50%, -50%)'
      },
      // 顶部中间圆
      {
        radius: baseRadius * (0.45 + (seed + 3) % 4 * 0.02),
        left: '50%',
        top: '20%',
        transform: 'translate(-50%, -50%)'
      },
      // 底部中间圆
      {
        radius: baseRadius * (0.4 + seed * 0.02),
        left: '50%',
        top: '80%',
        transform: 'translate(-50%, -50%)'
      }
    ];
    
    return circles;
  };

  const cloudCircles = getCloudCircles();

  return (
    <div
      ref={bubbleRef}
      className="participation-bubble"
      data-position={position}
      style={{
        position: 'absolute',
        width: `${size}px`,
        height: `${size}px`,
        // 气泡居中在wrapper内，wrapper的中心在网格中心
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 20,
        overflow: 'visible', // 允许圆超出容器边界，但会被父容器裁剪
        // 将阴影应用到整个blob上，而不是单个圆
        // 阴影颜色：D5D5ED，透明度 50%
        filter: 'drop-shadow(0 4px 12px rgba(213, 213, 237, 0.5)) drop-shadow(0 2px 6px rgba(213, 213, 237, 0.5))'
      }}
    >
      {/* 云朵形状：多个重叠的软圆，形成统一的实心blob */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'visible'
        }}
      >
        {cloudCircles.map((circle, index) => (
          <div
            key={index}
            className="cloud-circle"
            style={{
              position: 'absolute',
              width: `${circle.radius * 2}px`,
              height: `${circle.radius * 2}px`,
              borderRadius: '50%',
              backgroundColor: color, // 所有圆使用相同的实色
              left: circle.left,
              top: circle.top,
              transform: circle.transform,
              // 移除单个圆的阴影，避免重叠区域的暗色效果
              boxShadow: 'none',
              // 无边框
              border: 'none',
              // 完全不透明，确保视觉上融合成单一blob
              opacity: 1
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default ParticipationBubble;

