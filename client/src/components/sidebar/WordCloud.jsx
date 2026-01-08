import { useEffect, useRef, useState, useMemo } from 'react';
import { generateWordCloud } from '../../utils/wordCloudGenerator';

/**
 * 确定性词云组件
 * 使用确定性布局算法，无需手动调整
 */
function WordCloud({ words, width = 325, height = 170 }) {
  const containerRef = useRef(null);
  const [isReady, setIsReady] = useState(false);
  const [layoutWords, setLayoutWords] = useState([]);
  const prevLayoutWordsRef = useRef([]);
  const animationFrameRef = useRef(null);
  const animationStartTimeRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width, height });

  // Calculate weight range for normalization
  const { maxWeight, minWeight } = useMemo(() => {
    if (!words || words.length === 0) {
      return { maxWeight: 1, minWeight: 1 };
    }
    const weights = words.map(w => w.weight);
    return {
      maxWeight: Math.max(...weights),
      minWeight: Math.min(...weights)
    };
  }, [words]);

  // 获取容器的实际尺寸
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({
          width: rect.width || width,
          height: rect.height || height
        });
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [width, height]);

  // 生成词云布局
  useEffect(() => {
    if (!words || words.length === 0) {
      setLayoutWords([]);
      setIsReady(false);
      return;
    }

    // 使用容器的实际尺寸
    const actualWidth = containerSize.width || width;
    const actualHeight = containerSize.height || height;

    if (actualWidth <= 0 || actualHeight <= 0) {
      return;
    }

    // 直接使用words数组（已包含text和weight）
    try {
      const generatedWords = generateWordCloud(words, actualWidth, actualHeight, {
        maxWords: 30,
        minWeight: 1
      });

      // 保存上一次的布局用于动画过渡
      setLayoutWords(prev => {
        if (prev.length > 0) {
          prevLayoutWordsRef.current = prev.map(w => ({ ...w }));
        }
        return generatedWords;
      });
      setIsReady(true);
      animationStartTimeRef.current = Date.now();
    } catch (error) {
      console.error('生成词云时出错:', error);
      setLayoutWords([]);
      setIsReady(false);
    }
  }, [words, containerSize.width, containerSize.height, width, height]);

  // 计算动画过渡值
  const animatedWords = useMemo(() => {
    if (!isReady || layoutWords.length === 0) {
      return layoutWords;
    }

    // 如果没有动画开始时间，直接返回当前布局
    if (!animationStartTimeRef.current) {
      return layoutWords;
    }

    // 这里我们返回布局，动画通过CSS transition处理
    return layoutWords;
  }, [layoutWords, isReady]);

  return (
    <div 
      ref={containerRef}
      style={{ 
        position: 'relative', 
        width: '100%', 
        height: '100%',
        overflow: 'hidden',
        opacity: isReady ? 1 : 0,
        transition: 'opacity 0.4s ease-in-out'
      }}
    >
      {animatedWords.map((word, index) => {
        const normalizedWeight = (word.weight - minWeight) / (maxWeight - minWeight || 1);
        const opacity = 0.7 + normalizedWeight * 0.3;
        
        return (
          <div
            key={`${word.text}-${word.weight}-${index}`}
            data-word-index={index}
            style={{
              position: 'absolute',
              left: `${word.x}px`,
              top: `${word.y}px`,
              fontSize: `${word.fontSize}px`,
              color: word.color,
              opacity: opacity,
              transform: `translate(-50%, -50%) rotate(${word.angle}deg)`,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro", sans-serif',
              fontWeight: 'normal',
              fontStyle: 'normal',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              userSelect: 'none',
              transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
              willChange: 'transform, opacity, left, top, fontSize'
            }}
          >
            {word.text}
          </div>
        );
      })}
    </div>
  );
}

export default WordCloud;
