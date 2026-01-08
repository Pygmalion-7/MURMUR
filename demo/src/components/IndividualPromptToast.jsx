import { useState, useEffect, useRef } from 'react';

/**
 * 个人提示浮层组件（私密提示，只对该成员可见）
 */
function IndividualPromptToast({ message, onClose }) {
  const [visible, setVisible] = useState(true);
  const onCloseRef = useRef(onClose);

  // 更新 onClose 引用
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    // 6秒后自动消失
    const timer = setTimeout(() => {
      setVisible(false);
      // 延迟调用 onClose，等待淡出动画完成
      setTimeout(() => {
        if (onCloseRef.current) {
          onCloseRef.current();
        }
      }, 300);
    }, 6000);

    return () => {
      clearTimeout(timer);
    };
  }, [message]); // 当 message 变化时重新计时

  const handleClose = () => {
    setVisible(false);
    // 延迟调用 onClose，等待淡出动画完成
    setTimeout(() => {
      if (onCloseRef.current) {
        onCloseRef.current();
      }
    }, 300);
  };

  if (!visible) return null;

  return (
    <div 
      className="individual-prompt-toast" 
      style={{ 
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(-10px)'
      }}
    >
      <div className="individual-prompt-toast-content">
        <div className="individual-prompt-toast-message">{message}</div>
        <button 
          className="individual-prompt-toast-close"
          onClick={handleClose}
          aria-label="关闭"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export default IndividualPromptToast;

