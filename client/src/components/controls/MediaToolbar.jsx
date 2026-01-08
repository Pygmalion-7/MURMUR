import { useState, useRef } from 'react';
import EmojiPicker from './EmojiPicker';
import HighlightBorder from '../HighlightBorder';
import '../../styles/emoji-picker.css';

// 导入本地SVG图标文件
import CameraIcon from '../../assets/Camera.svg';
import MicIcon from '../../assets/Mic.svg';
import ChatIcon from '../../assets/Chat.svg';
import RaiseIcon from '../../assets/Raise.svg';
import ReactIcon from '../../assets/React.svg';
import NotesIcon from '../../assets/Notes.svg';
import RecordIcon from '../../assets/Record.svg';
import ShareIcon from '../../assets/Share.svg';

function MediaToolbar({ 
  isCameraOn, 
  onToggleCamera,
  isMicOn = false,
  onToggleMic,
  isSharingScreen = false,
  onToggleScreenShare,
  onSpeak, 
  onRaiseHand, 
  onReaction,
  onChat,
  onNotes,
  activeButton = 'chat',
  isRaiseActive = false,
  isTranscribing = false,
  showTranscriptionPanel = false,
  onToggleTranscription,
  onTranscriptionPanel,
  highlightPromptIndex
}) {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const raiseHandButtonRef = useRef(null);
  const micButtonRef = useRef(null);

  // 统一处理“转写/Record”按钮的点击逻辑，供鼠标点击和触摸点击复用
  const handleTranscriptionButtonClick = () => {
    if (!isTranscribing && onToggleTranscription) {
      // 如果未开始转录，先启动转录
      onToggleTranscription();
      // 然后显示面板
      if (onTranscriptionPanel) {
        setTimeout(() => onTranscriptionPanel(), 100);
      }
    } else if (onTranscriptionPanel) {
      // 如果已开始转录，切换面板显示
      onTranscriptionPanel();
    } else if (onToggleTranscription) {
      // 如果没有面板切换功能，只切换转录状态
      onToggleTranscription();
    }
  };

  // 统一处理 Notes 按钮点击逻辑（切换 notes 面板显示），供鼠标和触摸复用
  const handleNotesButtonClick = () => {
    if (onNotes) {
      onNotes();
    }
  };

  const handleReactClick = () => {
    setShowEmojiPicker(!showEmojiPicker);
  };

  const handleEmojiSelect = (emoji) => {
    if (onReaction) {
      onReaction(emoji);
    }
    setShowEmojiPicker(false);
  };

  const handleCloseEmojiPicker = () => {
    setShowEmojiPicker(false);
  };

  // 统一处理 Chat 按钮点击逻辑（关闭 notes/transcription 面板），供鼠标和触摸复用
  const handleChatButtonClick = () => {
    if (onChat) {
      onChat();
    }
  };

  // 统一处理举手按钮点击逻辑，供鼠标和触摸复用
  const handleRaiseHandButtonClick = () => {
    if (onRaiseHand) {
      onRaiseHand();
    }
  };

  // SVG图标已经是48x48，不需要额外的尺寸处理

  return (
    <div className="media-toolbar">
      {/* 内部容器 - 匹配Figma的"2 section" */}
      <div className="toolbar-content-wrapper">
        {/* 左侧按钮组 */}
        <div className="toolbar-left-group">
          <button 
            className={`toolbar-item-btn ${isCameraOn ? 'toolbar-item-active' : ''}`} 
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleCamera();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            title={isCameraOn ? '关闭摄像头' : '打开摄像头'}
          >
            <div className="toolbar-item-icon">
              <img 
                src={CameraIcon} 
                alt="摄像头"
              />
            </div>
            <div className="toolbar-item-label">Camera</div>
          </button>
          <button 
            ref={micButtonRef}
            className={`toolbar-item-btn ${isMicOn ? 'toolbar-item-active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleMic();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            title={isMicOn ? '关闭麦克风' : '打开麦克风'}
          >
            <div className="toolbar-item-icon">
              <img 
                src={MicIcon} 
                alt="麦克风"
              />
            </div>
            <div className="toolbar-item-label">Mic</div>
          </button>
          <button 
            className={`toolbar-item-btn ${isSharingScreen ? 'toolbar-item-active' : ''}`} 
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleScreenShare();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            title={isSharingScreen ? '停止屏幕分享' : '开始屏幕分享'}
          >
            <div className="toolbar-item-icon">
              <img 
                src={ShareIcon} 
                alt="屏幕分享"
              />
            </div>
            <div className="toolbar-item-label">Share</div>
          </button>
        </div>

        {/* 分隔线 */}
        <div className="toolbar-divider-wrapper">
          <div className="toolbar-divider"></div>
        </div>

        {/* 右侧按钮组 */}
        <div className="toolbar-right-group">
          <button 
            className={`toolbar-item-btn toolbar-item-chat ${activeButton === 'chat' ? 'toolbar-item-active-line' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleChatButtonClick();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 触摸设备上直接在 touchend 中触发切换，避免某些浏览器不再派发 click
              handleChatButtonClick();
            }}
            title="聊天"
          >
            <div className="toolbar-item-icon">
              <img 
                src={ChatIcon} 
                alt="聊天"
              />
            </div>
            <div className="toolbar-item-label">Chat</div>
            {activeButton === 'chat' && <div className="toolbar-active-indicator"></div>}
          </button>
          <button 
            ref={raiseHandButtonRef}
            className={`toolbar-item-btn ${isRaiseActive ? 'toolbar-item-active-line' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleRaiseHandButtonClick();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 触摸设备上直接在 touchend 中触发，避免某些浏览器不再派发 click
              handleRaiseHandButtonClick();
            }}
            title="举手"
          >
            <div className="toolbar-item-icon">
              <img 
                src={RaiseIcon} 
                alt="举手"
              />
            </div>
            <div className="toolbar-item-label">Raise</div>
            {isRaiseActive && <div className="toolbar-active-indicator"></div>}
          </button>
          <button 
            className="toolbar-item-btn toolbar-item-react" 
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleReactClick();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 触摸设备上直接在 touchend 中触发，避免某些浏览器不再派发 click
              handleReactClick();
            }}
            title="反应"
          >
            <div className="toolbar-item-icon">
              <img 
                src={ReactIcon} 
                alt="反应"
              />
            </div>
            <div className="toolbar-item-label">React</div>
            {showEmojiPicker && (
              <EmojiPicker
                onSelect={handleEmojiSelect}
                onClose={handleCloseEmojiPicker}
              />
            )}
          </button>
          <button 
            className={`toolbar-item-btn ${showTranscriptionPanel ? 'toolbar-item-active-line' : ''} ${isTranscribing ? 'toolbar-item-active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleTranscriptionButtonClick();
            }}
            onTouchStart={(e) => {
              // 阻止移动端默认的触摸行为
              e.stopPropagation();
            }}
            onTouchEnd={(e) => {
              // 阻止移动端默认的触摸行为
              e.preventDefault();
              e.stopPropagation();
              // 在触摸设备上，直接在 touchend 中调用统一处理逻辑，
              // 避免因为 preventDefault 导致 click 事件不触发
              handleTranscriptionButtonClick();
            }}
            title={isTranscribing ? '查看/停止转录' : '开始转录'}
          >
            <div className="toolbar-item-icon">
              <img 
                src={RecordIcon} 
                alt="Record"
              />
            </div>
            <div className="toolbar-item-label">Record</div>
            {showTranscriptionPanel && <div className="toolbar-active-indicator"></div>}
          </button>
          <button 
            className={`toolbar-item-btn ${activeButton === 'notes' ? 'toolbar-item-active-line' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleNotesButtonClick();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // 触摸设备上直接在 touchend 中触发切换，避免某些浏览器不再派发 click
              handleNotesButtonClick();
            }}
            title="笔记"
          >
            <div className="toolbar-item-icon">
              <img 
                src={NotesIcon} 
                alt="笔记"
              />
            </div>
            <div className="toolbar-item-label">Notes</div>
            {activeButton === 'notes' && <div className="toolbar-active-indicator"></div>}
          </button>
        </div>
      </div>
      
      {/* 高亮边框：提示2 - 举手按钮 */}
      <HighlightBorder 
        targetRef={raiseHandButtonRef} 
        visible={highlightPromptIndex === 0} 
        mode="fixed"
        fixedSize={100}
      />
    </div>
  );
}

export default MediaToolbar;

