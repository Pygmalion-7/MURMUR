import { useEffect, useRef } from 'react';

/**
 * 高亮边框组件 - 紫色虚线框
 * @param {Object} targetRef - 目标元素的ref
 * @param {boolean} visible - 是否可见
 * @param {number} offset - 偏移量（仅用于panel模式）
 * @param {string} mode - 模式：'panel'（面板模式，自适应大小，50%透明度，不旋转）或 'fixed'（固定大小50x50px，无填充，不旋转）
 * @param {number} fixedSize - 固定大小模式的尺寸（默认50）
 */
function HighlightBorder({ targetRef, visible, offset = 8, mode = 'panel', fixedSize = 50 }) {
  const borderRef = useRef(null);

  useEffect(() => {
    if (!visible || !targetRef?.current || !borderRef.current) {
      return;
    }

    const updatePosition = () => {
      const target = targetRef.current;
      const border = borderRef.current;
      
      if (!target || !border) return;

      const rect = target.getBoundingClientRect();
      
      if (mode === 'fixed') {
        // 固定大小模式：50x50px，居中在目标元素上
        border.style.width = `${fixedSize}px`;
        border.style.height = `${fixedSize}px`;
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        border.style.left = `${centerX - fixedSize / 2}px`;
        border.style.top = `${centerY - fixedSize / 2}px`;
      } else {
        // 面板模式：自适应大小，包裹整个目标元素
        const width = rect.width + offset * 2;
        const height = rect.height + offset * 2;
        border.style.width = `${width}px`;
        border.style.height = `${height}px`;
        border.style.left = `${rect.left - offset}px`;
        border.style.top = `${rect.top - offset}px`;
      }
    };

    // 初始定位
    updatePosition();

    // 监听窗口大小变化和滚动
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    // 使用 ResizeObserver 监听目标元素大小变化
    const resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(targetRef.current);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      resizeObserver.disconnect();
    };
  }, [visible, targetRef, offset, mode, fixedSize]);

  if (!visible) return null;

  return (
    <div
      ref={borderRef}
      className={`highlight-border highlight-border-${mode}`}
      style={{
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: 10000,
      }}
    />
  );
}

export default HighlightBorder;

