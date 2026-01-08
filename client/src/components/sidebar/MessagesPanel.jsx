import { useEffect, useRef, useState } from 'react';
import MessageInputBar from '../controls/MessageInputBar';
import HighlightBorder from '../HighlightBorder';

function MessagesPanel({ messages, messageInput, onMessageInputChange, onSendMessage, onPinNote, currentUser, highlightPromptIndex, isAdminMode }) {
  const prevMessagesRef = useRef([]);
  const messagesListRef = useRef(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const messageInputContainerRef = useRef(null);
  const pinIconRef = useRef(null);
  
  // Only output log when messages actually change
  useEffect(() => {
    const prevIds = prevMessagesRef.current.map(m => m.id).join(',');
    const currentIds = messages.map(m => m.id).join(',');
    
    if (prevIds !== currentIds || messages.length !== prevMessagesRef.current.length) {
      if (messages.length > 0) {
        console.log('MessagesPanel: Message list updated:', messages.length, 'messages');
      }
      prevMessagesRef.current = messages;
    }
  }, [messages]);
  
  // Auto scroll to bottom (when there are new messages)
  useEffect(() => {
    if (messagesListRef.current) {
      messagesListRef.current.scrollTop = messagesListRef.current.scrollHeight;
    }
  }, [messages]);

  // Handle right-click menu
  const handleContextMenu = (e, message) => {
    e.preventDefault();
    // Check if message is sent by self
    // 使用 senderId 或 senderName 来判断是否是自己的消息
    const isOwnMessage = currentUser && (
      (message.senderId && message.senderId === currentUser.userId) ||
      (message.senderName && message.senderName === currentUser.label)
    );
    if (isOwnMessage) {
      setSelectedMessage(message);
      setContextMenu({
        x: e.clientX,
        y: e.clientY
      });
    }
  };

  // Close right-click menu
  const closeContextMenu = () => {
    setContextMenu(null);
    setSelectedMessage(null);
  };

  // Handle Pin operation (right-click pinnote, 1 point)
  const handlePinMessage = () => {
    if (selectedMessage && onPinNote) {
      onPinNote(selectedMessage.text, 'message');
      closeContextMenu();
    }
  };

  // Click elsewhere to close right-click menu
  useEffect(() => {
    const handleClick = () => {
      closeContextMenu();
    };
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => {
        document.removeEventListener('click', handleClick);
      };
    }
  }, [contextMenu]);
  
  return (
    <div className="messages-panel">
      <h3 className="panel-title chat-title">Chat</h3>
      <div className="chat-divider"></div>
      <div className="messages-list" ref={messagesListRef}>
        {messages.length === 0 ? (
          <div className="messages-empty">No messages</div>
        ) : (
          messages.map((message) => {
            // 使用 senderId 或 senderName 来判断是否是自己的消息
            // 优先使用 senderId（更可靠），如果没有则回退到 senderName 比较
            const isOwnMessage = currentUser && (
              (message.senderId && message.senderId === currentUser.userId) ||
              (message.senderName && message.senderName === currentUser.label)
            );
            const isPinNote = message.type === 'PIN_NOTE';
            return (
              <div 
                key={message.id} 
                className={`message-bubble-wrapper ${isOwnMessage ? 'message-own' : 'message-received'} ${isPinNote ? 'pin-note-message' : ''}`}
                onContextMenu={(e) => handleContextMenu(e, message)}
              >
                {!isOwnMessage && (
                  <div className="message-sender-label message-sender-received">
                    {message.senderName}
                    {isPinNote && <span className="pin-note-badge">📌 Pin</span>}
                  </div>
                )}
                <div className={`message-bubble ${isOwnMessage ? 'message-bubble-own' : 'message-bubble-received'} ${isPinNote ? 'message-bubble-pin' : ''}`}>
                  <div className="message-text">{message.text}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {!isAdminMode && (
        <div ref={messageInputContainerRef}>
          <MessageInputBar
            value={messageInput}
            onChange={onMessageInputChange}
            onSubmit={onSendMessage}
            onPinNote={onPinNote}
            pinIconRef={pinIconRef}
          />
        </div>
      )}
      {isAdminMode && (
        <div className="admin-mode-message-hint">
          <p className="admin-hint-text">Cannot send messages in admin mode</p>
        </div>
      )}
      
      {/* 高亮边框：提示1 - Pin图标 */}
      <HighlightBorder 
        targetRef={pinIconRef} 
        visible={highlightPromptIndex === 1} 
        mode="fixed"
        fixedSize={50}
      />
      
      {/* Right-click menu */}
      {contextMenu && (
        <div 
          className="message-context-menu"
          style={{
            position: 'fixed',
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            zIndex: 1000
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button className="context-menu-item" onClick={handlePinMessage}>
            📌 Pin Note
          </button>
        </div>
      )}
    </div>
  );
}

export default MessagesPanel;

