import { useState, useEffect, useRef } from 'react';
import socket from './socket';
import Bubble from './components/Bubble';
import PinNote from './components/PinNote';
import Reaction from './components/Reaction';
import GroupPrompt from './components/GroupPrompt';
import VideoBox from './components/VideoBox';
import ChatBubblesQuestionIcon from './assets/ChatBubblesQuestion.svg';

function Room({ roomId, userInfo, onLeave }) {
  const [roomState, setRoomState] = useState(null);
  const [giniCoefficient, setGiniCoefficient] = useState(0);
  const [groupPrompt, setGroupPrompt] = useState(null);
  const [message, setMessage] = useState('');
  const [showStarter, setShowStarter] = useState(false);
  const messageInputRef = useRef(null);

  useEffect(() => {
    // 监听房间状态更新
    socket.on('roomStateUpdate', (state) => {
      setRoomState(state);
    });

    // 监听 Gini 系数更新
    socket.on('giniCoefficientUpdate', ({ giniCoefficient }) => {
      setGiniCoefficient(giniCoefficient);
    });

    // 监听群组提示
    socket.on('groupPrompt', (prompt) => {
      setGroupPrompt(prompt);
      setTimeout(() => {
        setGroupPrompt(null);
      }, 5000);
    });

    return () => {
      socket.off('roomStateUpdate');
      socket.off('giniCoefficientUpdate');
      socket.off('groupPrompt');
    };
  }, []);

  // 发送消息
  const handleSendMessage = () => {
    if (!message.trim()) return;

    socket.emit('userAction', {
      roomId,
      type: 'SEND_MESSAGE',
      payload: { message: message.trim() }
    });

    setMessage('');
  };

  // 发言
  const handleSpeak = () => {
    socket.emit('userAction', {
      roomId,
      type: 'SPEAK',
      payload: {}
    });
  };

  // 发送Pin Note
  const handlePinNote = (note) => {
    if (note.length < 10 || note.length > 20) {
      alert('Pin Note length must be between 10-20 characters');
      return;
    }

    socket.emit('userAction', {
      roomId,
      type: 'PIN_NOTE',
      payload: { note }
    });
  };

  // 发送反应
  const handleReaction = (reaction) => {
    socket.emit('userAction', {
      roomId,
      type: 'REACTION',
      payload: { reaction }
    });
  };

  // 举手
  const handleRaiseHand = () => {
    socket.emit('userAction', {
      roomId,
      type: 'RAISE_HAND',
      payload: {}
    });
  };

  // 计算用户参与比例
  const getUserRatio = (userScore) => {
    if (!roomState || roomState.users.length === 0) return 0;
    const totalScore = roomState.users.reduce((sum, u) => sum + u.participationScore, 0);
    if (totalScore === 0) return 0;
    return (userScore / totalScore) * 100;
  };

  // 检查是否需要显示starter
  const currentUser = roomState?.users.find(u => u.userId === userInfo.userId);
  const userRatio = currentUser ? getUserRatio(currentUser.participationScore) : 0;
  const shouldShowStarter = userRatio < 15 && currentUser?.participationScore === 0;

  // Starter 句子
  const starterSentences = [
    'I agree... because...',
    'I have a different idea...',
    "I'm not sure, but I'm thinking..."
  ];

  const handleStarterClick = (starter) => {
    setMessage(starter);
    messageInputRef.current?.focus();
    setShowStarter(false);
  };

  if (!roomState) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="room-container">
      <div className="room-header">
        <h2>房间: {roomId}</h2>
        <div className="user-label">您的标签: {userInfo.label}</div>
        <button onClick={onLeave} className="leave-btn">离开房间</button>
      </div>

      {groupPrompt && <GroupPrompt message={groupPrompt.message} />}

      <div className="room-main-content">
        {/* 左侧：视频区域（带气泡叠加） */}
        <div className="videos-sidebar">
          <h3 className="sidebar-title">视频会议</h3>
          <div className="videos-list">
            {roomState.users.map((user) => (
              <div key={user.userId} className="video-item-wrapper">
                <VideoBox
                  user={user}
                  isCurrentUser={user.userId === userInfo.userId}
                >
                  {/* 气泡叠加在视频框右下角 */}
                  <div className="bubble-overlay">
                    <Bubble
                      user={user}
                      giniCoefficient={giniCoefficient}
                      totalScore={roomState.users.reduce((sum, u) => sum + u.participationScore, 0)}
                      isCurrentUser={user.userId === userInfo.userId}
                      userCount={roomState.users.length}
                    />
                  </div>
                  {/* Pin Notes */}
                  {user.pinNotes.length > 0 && (
                    <div className="pin-notes-overlay">
                      {user.pinNotes.map((pin, idx) => (
                        <PinNote key={idx} note={pin.note} />
                      ))}
                    </div>
                  )}
                  {/* Reaction */}
                  {user.lastReaction && (
                    <Reaction
                      reaction={user.lastReaction.reaction}
                      timestamp={user.lastReaction.timestamp}
                      onExpire={() => {}}
                    />
                  )}
                </VideoBox>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="controls-panel">
        <div className="input-section">
          <input
            ref={messageInputRef}
            type="text"
            placeholder="输入消息..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
          />
          <button onClick={handleSendMessage}>发送消息</button>
        </div>

        <div className="action-buttons">
          <button onClick={handleSpeak}>发言 (+5)</button>
          <button onClick={handleRaiseHand}>举手 (+1)</button>
          <button onClick={() => handleReaction('👍')}>👍 (+1)</button>
          <button onClick={() => handleReaction('👀')}>👀 (+1)</button>
          <button onClick={() => handleReaction('❓')}>❓ (+1)</button>
        </div>

        <div className="pin-note-section">
          <input
            type="text"
            placeholder="Pin Note (10-20字)"
            maxLength={20}
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                handlePinNote(e.target.value);
                e.target.value = '';
              }
            }}
          />
        </div>

        {shouldShowStarter && !showStarter && (
          <div className="starter-prompt">
            <button onClick={() => setShowStarter(true)}>
              <img src={ChatBubblesQuestionIcon} alt="" className="starter-prompt-icon" />
              <span>Need a Starter?</span>
            </button>
          </div>
        )}

        {showStarter && (
          <div className="starter-options">
            {starterSentences.map((starter, idx) => (
              <button
                key={idx}
                onClick={() => handleStarterClick(starter)}
                className="starter-btn"
              >
                {starter}
              </button>
            ))}
            <button onClick={() => setShowStarter(false)}>Close</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Room;

