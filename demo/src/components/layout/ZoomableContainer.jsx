import { useRef, useEffect, useState, useCallback } from 'react';

/**
 * 可缩放容器组件
 * 支持触摸手势缩放（pinch zoom）和平移（pan）
 */
function ZoomableContainer({ children, initialScale = null }) {
  const containerRef = useRef(null);
  const wrapperRef = useRef(null);
  const [scale, setScale] = useState(initialScale || 1);
  const [translateX, setTranslateX] = useState(0);
  const [translateY, setTranslateY] = useState(0);
  
  // 检测是否为移动设备（横屏或竖屏都支持缩放）
  const [isMobileDevice, setIsMobileDevice] = useState(() => {
    if (typeof window === 'undefined') return false;
    // 检测移动设备：宽度小于等于1024px，或者触摸设备
    return window.innerWidth <= 1024 || ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  });
  
  // 触摸状态
  const touchStateRef = useRef({
    isPinching: false,
    isPanning: false,
    lastDistance: 0,
    lastTouch1: null,
    lastTouch2: null,
    lastPanX: 0,
    lastPanY: 0,
    initialScale: 1,
    initialTranslateX: 0,
    initialTranslateY: 0
  });

  // 计算两点之间的距离
  const getDistance = (touch1, touch2) => {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // 计算两点之间的中心点
  const getCenter = (touch1, touch2) => {
    return {
      x: (touch1.clientX + touch2.clientX) / 2,
      y: (touch1.clientY + touch2.clientY) / 2
    };
  };

  // 计算初始缩放比例的函数 - 确保整个面板都在视野内
  const calculateInitialScale = useCallback(() => {
    if (containerRef.current) {
      const container = containerRef.current;
      const containerWidth = container.clientWidth || window.innerWidth;
      const containerHeight = container.clientHeight || window.innerHeight;
      const wrapperWidth = 1200; // 固定宽度
      const wrapperHeight = 800; // 固定高度
      
      // 计算缩放比例，确保整个面板都能看到
      const scaleX = containerWidth / wrapperWidth;
      const scaleY = containerHeight / wrapperHeight;
      // 使用较小的比例，并留出10px的边距，确保整个面板都在视野内
      const initialScaleValue = Math.min(scaleX, scaleY) * 0.98;
      
      // 确保最小缩放比例不会太小（至少能看到整个面板）
      const minScaleToFit = Math.min(scaleX, scaleY);
      const finalScale = Math.max(initialScaleValue, minScaleToFit * 0.95);
      
      setScale(finalScale);
      
      // 居中显示，确保面板完全在视野内
      const scaledWidth = wrapperWidth * finalScale;
      const scaledHeight = wrapperHeight * finalScale;
      const translateXValue = Math.max(0, (containerWidth - scaledWidth) / 2);
      const translateYValue = Math.max(0, (containerHeight - scaledHeight) / 2);
      
      setTranslateX(translateXValue);
      setTranslateY(translateYValue);
    }
  }, []);

  // 初始化缩放比例（根据屏幕尺寸）
  useEffect(() => {
    if (initialScale === null && isMobileDevice) {
      // 延迟执行，确保DOM已渲染
      const timer = setTimeout(() => {
        calculateInitialScale();
      }, 100);
      return () => clearTimeout(timer);
    } else if (initialScale !== null) {
      setScale(initialScale);
    }
  }, [initialScale, isMobileDevice, calculateInitialScale]);

  // 处理触摸开始
  const handleTouchStart = (e) => {
    // 检查是否点击在可交互元素上（按钮、输入框等）
    const target = e.target;
    const isInteractiveElement = target.closest('button') || 
                                 target.closest('input') || 
                                 target.closest('textarea') ||
                                 target.closest('select') ||
                                 target.closest('[role="button"]') ||
                                 target.closest('.transcription-cards-list') ||
                                 target.closest('.messages-list') ||
                                 target.closest('.notes-content');
    
    if (isInteractiveElement && e.touches.length === 1) {
      // 如果点击在可交互元素上，不处理缩放/平移
      return;
    }
    
    if (e.touches.length === 2) {
      // 双指缩放
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const distance = getDistance(touch1, touch2);
      
      touchStateRef.current = {
        ...touchStateRef.current,
        isPinching: true,
        lastDistance: distance,
        lastTouch1: touch1,
        lastTouch2: touch2,
        initialScale: scale,
        initialTranslateX: translateX,
        initialTranslateY: translateY
      };
    } else if (e.touches.length === 1) {
      // 单指平移
      const touch = e.touches[0];
      touchStateRef.current = {
        ...touchStateRef.current,
        isPanning: true,
        lastPanX: touch.clientX,
        lastPanY: touch.clientY,
        initialTranslateX: translateX,
        initialTranslateY: translateY
      };
    }
  };

  // 处理触摸移动
  const handleTouchMove = (e) => {
    const state = touchStateRef.current;
    
    // 检查是否在可交互元素上
    const target = e.target;
    const isInteractiveElement = target.closest('button') || 
                                 target.closest('input') || 
                                 target.closest('textarea') ||
                                 target.closest('select') ||
                                 target.closest('[role="button"]');
    
    if (isInteractiveElement && !state.isPinching) {
      // 如果是在可交互元素上且不是缩放操作，不阻止默认行为
      return;
    }
    
    if (e.touches.length === 2 && state.isPinching) {
      // 双指缩放 - 阻止默认行为
      e.preventDefault();
      e.stopPropagation();
      
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const distance = getDistance(touch1, touch2);
      const center = getCenter(touch1, touch2);
      
      if (state.lastDistance > 0) {
        const scaleChange = distance / state.lastDistance;
        let newScale = state.initialScale * scaleChange;
        
        // 计算最小缩放比例，确保整个面板都在视野内
        if (containerRef.current) {
          const container = containerRef.current;
          const containerWidth = container.clientWidth;
          const containerHeight = container.clientHeight;
          const wrapperWidth = 1200;
          const wrapperHeight = 800;
          
          const minScaleX = containerWidth / wrapperWidth;
          const minScaleY = containerHeight / wrapperHeight;
          const minScaleToFit = Math.min(minScaleX, minScaleY) * 0.95; // 留5%边距
          
          // 限制缩放范围：最小为适应窗口的比例，最大为5.0
          newScale = Math.max(minScaleToFit, Math.min(5.0, newScale));
        } else {
          // 如果容器未准备好，使用默认范围
          newScale = Math.max(0.2, Math.min(5.0, newScale));
        }
        
        // 计算缩放中心点相对于容器的位置
        const containerRect = containerRef.current.getBoundingClientRect();
        const centerX = center.x - containerRect.left;
        const centerY = center.y - containerRect.top;
        
        // 计算新的平移值，使缩放中心点保持不变
        const scaleRatio = newScale / state.initialScale;
        const newTranslateX = centerX - (centerX - state.initialTranslateX) * scaleRatio;
        const newTranslateY = centerY - (centerY - state.initialTranslateY) * scaleRatio;
        
        setScale(newScale);
        setTranslateX(newTranslateX);
        setTranslateY(newTranslateY);
      }
      
      touchStateRef.current.lastDistance = distance;
      touchStateRef.current.lastTouch1 = touch1;
      touchStateRef.current.lastTouch2 = touch2;
    } else if (e.touches.length === 1 && state.isPanning) {
      // 单指平移 - 阻止默认行为
      e.preventDefault();
      e.stopPropagation();
      
      const touch = e.touches[0];
      const deltaX = touch.clientX - state.lastPanX;
      const deltaY = touch.clientY - state.lastPanY;
      
      setTranslateX(state.initialTranslateX + deltaX);
      setTranslateY(state.initialTranslateY + deltaY);
      
      touchStateRef.current.lastPanX = touch.clientX;
      touchStateRef.current.lastPanY = touch.clientY;
    }
  };

  // 处理触摸结束
  const handleTouchEnd = (e) => {
    if (e.touches.length === 0) {
      const state = touchStateRef.current;
      
      // 如果刚刚完成缩放，检查是否需要调整以确保面板在视野内
      if (state.isPinching && containerRef.current) {
        const container = containerRef.current;
        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;
        const wrapperWidth = 1200;
        const wrapperHeight = 800;
        
        const scaledWidth = wrapperWidth * scale;
        const scaledHeight = wrapperHeight * scale;
        
        // 如果缩放后面板超出视野，调整到最小适应比例
        if (scaledWidth > containerWidth || scaledHeight > containerHeight) {
          const scaleX = containerWidth / wrapperWidth;
          const scaleY = containerHeight / wrapperHeight;
          const minScaleToFit = Math.min(scaleX, scaleY) * 0.98;
          
          if (scale < minScaleToFit) {
            setScale(minScaleToFit);
            // 重新居中
            const newScaledWidth = wrapperWidth * minScaleToFit;
            const newScaledHeight = wrapperHeight * minScaleToFit;
            setTranslateX((containerWidth - newScaledWidth) / 2);
            setTranslateY((containerHeight - newScaledHeight) / 2);
          }
        }
      }
      
      touchStateRef.current = {
        ...touchStateRef.current,
        isPinching: false,
        isPanning: false,
        lastDistance: 0,
        lastTouch1: null,
        lastTouch2: null
      };
    } else if (e.touches.length === 1) {
      // 从双指变为单指，切换到平移模式
      const touch = e.touches[0];
      touchStateRef.current = {
        ...touchStateRef.current,
        isPinching: false,
        isPanning: true,
        lastPanX: touch.clientX,
        lastPanY: touch.clientY,
        initialTranslateX: translateX,
        initialTranslateY: translateY
      };
    }
  };

  // 限制平移范围，确保整个面板始终在视野内
  useEffect(() => {
    if (containerRef.current && wrapperRef.current && isMobileDevice) {
      const container = containerRef.current;
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const wrapperWidth = 1200;
      const wrapperHeight = 800;
      
      const scaledWidth = wrapperWidth * scale;
      const scaledHeight = wrapperHeight * scale;
      
      // 计算边界：确保面板的每个部分都在视野内
      // 如果缩放后的尺寸小于容器，则居中显示（不允许平移）
      if (scaledWidth <= containerWidth && scaledHeight <= containerHeight) {
        // 面板完全在视野内，居中显示
        const centerX = (containerWidth - scaledWidth) / 2;
        const centerY = (containerHeight - scaledHeight) / 2;
        setTranslateX(centerX);
        setTranslateY(centerY);
      } else {
        // 面板大于容器，限制平移范围，确保面板始终在视野内
        const minX = containerWidth - scaledWidth;
        const maxX = 0;
        const minY = containerHeight - scaledHeight;
        const maxY = 0;
        
        // 限制平移值，不允许面板移出视野
        setTranslateX(prev => {
          const clamped = Math.max(minX, Math.min(maxX, prev));
          return clamped;
        });
        setTranslateY(prev => {
          const clamped = Math.max(minY, Math.min(maxY, prev));
          return clamped;
        });
      }
    }
  }, [scale, isMobileDevice]);

  // 监听窗口大小变化，自动调整以确保面板在视野内
  useEffect(() => {
    const handleResize = () => {
      const isMobile = window.innerWidth <= 1024 || ('ontouchstart' in window || navigator.maxTouchPoints > 0);
      setIsMobileDevice(isMobile);
      
      // 重新计算初始缩放（仅在移动设备时）
      if (isMobile && initialScale === null) {
        calculateInitialScale();
      } else if (isMobile) {
        // 如果已经有缩放值，检查是否需要调整以确保面板在视野内
        if (containerRef.current) {
          const container = containerRef.current;
          const containerWidth = container.clientWidth;
          const containerHeight = container.clientHeight;
          const wrapperWidth = 1200;
          const wrapperHeight = 800;
          
          const scaledWidth = wrapperWidth * scale;
          const scaledHeight = wrapperHeight * scale;
          
          // 如果缩放后的尺寸大于容器，调整缩放比例
          if (scaledWidth > containerWidth || scaledHeight > containerHeight) {
            const scaleX = containerWidth / wrapperWidth;
            const scaleY = containerHeight / wrapperHeight;
            const minScaleToFit = Math.min(scaleX, scaleY) * 0.98;
            
            if (scale < minScaleToFit) {
              setScale(minScaleToFit);
              // 重新居中
              const newScaledWidth = wrapperWidth * minScaleToFit;
              const newScaledHeight = wrapperHeight * minScaleToFit;
              setTranslateX((containerWidth - newScaledWidth) / 2);
              setTranslateY((containerHeight - newScaledHeight) / 2);
            }
          }
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [initialScale, calculateInitialScale, scale]);

  if (!isMobileDevice) {
    // 非移动设备，直接返回子元素
    return <>{children}</>;
  }

  return (
    <div
      ref={containerRef}
      className="room-zoom-container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        touchAction: 'none',
        WebkitOverflowScrolling: 'touch',
        background: '#8D69E1'
      }}
    >
      <div
        ref={wrapperRef}
        className="room-zoom-wrapper"
        style={{
          width: '1200px',
          height: '800px',
          transform: `translate(${translateX}px, ${translateY}px) scale(${scale})`,
          transformOrigin: '0 0',
          transition: touchStateRef.current.isPinching || touchStateRef.current.isPanning ? 'none' : 'transform 0.1s ease-out',
          willChange: 'transform',
          // 优化视频渲染
          WebkitTransform: `translate(${translateX}px, ${translateY}px) scale(${scale}) translateZ(0)`,
          WebkitBackfaceVisibility: 'hidden',
          backfaceVisibility: 'hidden'
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default ZoomableContainer;

