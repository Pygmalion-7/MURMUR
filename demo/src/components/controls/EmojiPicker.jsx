import { useState, useRef, useEffect } from 'react';
import '../../styles/emoji-picker.css';

const EMOJIS = ['👍', '👎', '👏', '🤔'];

function EmojiPicker({ onSelect, onClose }) {
  const pickerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        onClose();
      }
    };

    // 同时监听鼠标和触摸事件，确保在桌面和移动设备上都能正常工作
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [onClose]);

  const handleEmojiClick = (emoji) => {
    onSelect(emoji);
    onClose();
  };

  return (
    <div ref={pickerRef} className="emoji-picker">
      <div className="emoji-picker-grid">
        {EMOJIS.map((emoji, index) => (
          <button
            key={index}
            className="emoji-picker-item"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleEmojiClick(emoji);
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 触摸设备上直接在 touchend 中触发，避免某些浏览器不再派发 click
              handleEmojiClick(emoji);
            }}
            title={emoji}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

export default EmojiPicker;

