import { useState, useEffect, useRef } from 'react';

/**
 * 团队提示浮层组件（轻量、自动消失）
 */
function TeamPromptToast({ message, onClose }) {
  const [visible, setVisible] = useState(true);
  const onCloseRef = useRef(onClose);

  // 更新 onClose 引用
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    // 5秒后自动消失
    const timer = setTimeout(() => {
      setVisible(false);
      // 延迟调用 onClose，等待淡出动画完成
      setTimeout(() => {
        if (onCloseRef.current) {
          onCloseRef.current();
        }
      }, 300);
    }, 5000);

    return () => {
      clearTimeout(timer);
    };
  }, [message]); // 当 message 变化时重新计时

  // 如果不可见，不渲染
  if (!visible) return null;

  return (
    <div 
      className="team-prompt-toast" 
      style={{ 
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(-10px)'
      }}
    >
      <div className="team-prompt-toast-content">
        {message}
      </div>
    </div>
  );
}

export default TeamPromptToast;

