import { useState, forwardRef, useImperativeHandle } from 'react';
import PinIcon from '../../assets/Pin.svg';
import PinOffIcon from '../../assets/PinOff.svg';
import SendIcon from '../../assets/Send.svg';

const MessageInputBar = forwardRef(function MessageInputBar({ value, onChange, onSubmit, onPinNote, pinIconRef }, ref) {
  const [isPinChecked, setIsPinChecked] = useState(false);
  
  useImperativeHandle(ref, () => ({
    focus: () => {
      const input = document.querySelector('.message-input');
      if (input) {
        input.focus();
      }
    }
  }));

  const handleSubmit = () => {
    if (!value.trim()) return;
    
    if (isPinChecked) {
      // 如果勾选了 Pin，发送消息时自动 pin
      onPinNote(value.trim());
    } else {
      // 普通消息
      onSubmit();
    }
    onChange('');
    setIsPinChecked(false); // 发送后重置 Pin 状态
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  };

  const handlePinToggle = (e) => {
    e.stopPropagation();
    setIsPinChecked(!isPinChecked);
  };

  return (
    <div className="message-input-bar">
      <div className="message-input-container">
        <input
          type="text"
          className="message-input"
          placeholder="Type a message"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyPress={handleKeyPress}
        />
        <button ref={pinIconRef} className="pin-icon-btn" onClick={handlePinToggle} type="button">
          <img 
            src={isPinChecked ? PinIcon : PinOffIcon} 
            alt={isPinChecked ? "Pin" : "Pin Off"} 
            className="pin-icon"
          />
        </button>
        <button className="send-btn" onClick={handleSubmit}>
          <img 
            src={SendIcon} 
            alt="Send" 
            className="send-icon"
          />
        </button>
      </div>
    </div>
  );
});

export default MessageInputBar;

