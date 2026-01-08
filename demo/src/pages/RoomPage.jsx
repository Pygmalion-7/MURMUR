import { useState, useEffect, useRef } from 'react';

/**
 * 去除文本中的词语重复
 * 例如："你好你好" -> "你好"，"今天今天天气很好" -> "今天天气很好"
 */
function removeWordRepetition(text) {
  if (!text || text.length < 2) return text;
  
  // 按空格和标点符号分割文本
  const words = text.split(/(\s+|[，。！？、；：])/);
  const result = [];
  let lastWord = '';
  
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    // 跳过空白字符和标点符号的重复检查
    if (/^\s+$/.test(word) || /[，。！？、；：]/.test(word)) {
      result.push(word);
      continue;
    }
    
    // 如果当前词与上一个词相同，跳过（去重）
    if (word && word === lastWord) {
      continue;
    }
    
    // 检查是否是连续重复的词语（如"你好你好"）
    if (word && word.length > 1) {
      const halfLen = Math.floor(word.length / 2);
      const firstHalf = word.substring(0, halfLen);
      const secondHalf = word.substring(halfLen);
      if (firstHalf === secondHalf && firstHalf.length > 0) {
        // 是重复的词语，只保留一半
        result.push(firstHalf);
        lastWord = firstHalf;
        continue;
      }
    }
    
    result.push(word);
    lastWord = word;
  }
  
  return result.join('');
}
import socket from '../socket';
import RoomLayout from '../components/layout/RoomLayout';
import ZoomableContainer from '../components/layout/ZoomableContainer';
import TeamPromptToast from '../components/TeamPromptToast';
import IndividualPromptToast from '../components/IndividualPromptToast';
import CameraAccessWarning from '../components/CameraAccessWarning';
import AdminControlPanel from '../components/AdminControlPanel';
import { CollaborationPromptManager } from '../utils/collaborationPrompts';
import { TEAM_PROMPT_LEVEL_1, TEAM_PROMPT_LEVEL_2, INDIVIDUAL_FUNCTIONAL_PROMPTS } from '../config/collaborationPrompts';
import WebRTCManager from '../utils/webrtcManager';
import TranscriptionPanel from '../components/sidebar/TranscriptionPanel';
import { initAutoTranscription, stopTranscription, startTranscription, stopRecognitionOnly } from '../utils/transcription';

// 转录模块导入日志已禁用
import '../styles/room-layout.css';

/**
 * 将个人功能提示索引映射到虚线框高亮索引
 * 提示 0: "Check the live topics..." → 高亮 TopicsPanel (index 2)
 * 提示 1: "Try pinning a message..." → 高亮 MessagesPanel (index 1)
 * 提示 2: "If it's hard to jump in..." → 高亮 MediaToolbar raise hand (index 0)
 */
function mapPromptIndexToHighlightIndex(promptIndex) {
  const mapping = {
    0: 2, // 话题面板
    1: 1, // 消息面板
    2: 0, // 举手按钮
  };
  return mapping[promptIndex] ?? null;
}

function RoomPage({ roomId, userInfo, onLeave, initialRoomState, isAdminMode: initialAdminMode = false, initialAdminUserCount = 4 }) {
  // 组件渲染日志已禁用
  
  // 确保初始房间状态包含 users 字段
  const normalizedInitialState = initialRoomState ? {
    ...initialRoomState,
    users: Array.isArray(initialRoomState.users) ? initialRoomState.users : [],
    messages: Array.isArray(initialRoomState.messages) ? initialRoomState.messages : []
  } : null;
  
  const [roomState, setRoomState] = useState(normalizedInitialState);
  
  // 调试日志：检查初始状态（已禁用详细日志）
  // useEffect(() => {
  //   if (normalizedInitialState) {
  //     console.log('RoomPage 初始化，房间状态:', {
  //       roomId: normalizedInitialState.roomId,
  //       usersLength: normalizedInitialState.users.length,
  //       users: normalizedInitialState.users.map(u => ({ userId: u?.userId, label: u?.label }))
  //     });
  //   } else {
  //     console.log('RoomPage 初始化，没有初始房间状态');
  //   }
  // }, [normalizedInitialState]);
  const [giniCoefficient, setGiniCoefficient] = useState(0);
  const [messages, setMessages] = useState(() => {
    // 从初始房间状态中初始化消息
    if (initialRoomState?.messages && Array.isArray(initialRoomState.messages)) {
      return initialRoomState.messages.map(msg => ({
        id: msg.id || `msg_${Date.now()}_${Math.random()}`,
        senderId: msg.senderId || msg.senderId, // 保留 senderId
        senderName: msg.senderName || 'Unknown',
        text: msg.text || '',
        type: msg.type || undefined // 保留消息类型（如 PIN_NOTE）
      }));
    }
    return [];
  });
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [meetingStartTime, setMeetingStartTime] = useState(null); // 会议开始时间（毫秒时间戳）
  const [messageInput, setMessageInput] = useState('');
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState(new Map()); // userId -> stream
  const [notes, setNotes] = useState('');
  const [showNotesPanel, setShowNotesPanel] = useState(false);
  const [isRaiseActive, setIsRaiseActive] = useState(false);
  const [teamPrompt, setTeamPrompt] = useState(null);
  const [individualPrompt, setIndividualPrompt] = useState(null);
  const [showSentenceStarterBar, setShowSentenceStarterBar] = useState(false);
  const [highlightPromptIndex, setHighlightPromptIndex] = useState(null); // 当前需要高亮的提示索引
  const [isTranscribing, setIsTranscribing] = useState(false);
  const promptManagerRef = useRef(null);
  const [currentIndividualPromptIndex, setCurrentIndividualPromptIndex] = useState(0); // 当前individual functional prompt的索引，用于轮流显示
  const [showTranscriptionPanel, setShowTranscriptionPanel] = useState(false);
  const [isAdminMode, setIsAdminMode] = useState(initialAdminMode);
  const adminGiniRef = useRef(null); // 管理员模式下手动设置的 Gini 系数
  const isAdminModeRef = useRef(isAdminMode); // 用于在事件监听器中访问最新的 isAdminMode 值
  const transcriptionInitializedRef = useRef(false); // 跟踪转录功能是否已初始化
  // 两段式状态：已确认的 final 永久累积 + 当前一句的 partial
  const [committedFinalText, setCommittedFinalText] = useState([]); // 已确认的 final 数组，按时间戳排序
  const [livePartialText, setLivePartialText] = useState(''); // 当前用户的实时文本（用于向后兼容）
  const [livePartialTexts, setLivePartialTexts] = useState(new Map()); // 所有用户的实时文本 Map<userId, text>
  const [partialSegments, setPartialSegments] = useState(new Map()); // 部分片段 Map<segmentId, segmentData>
  const [serverTimeOffset, setServerTimeOffset] = useState(0); // 服务器时间偏移量（毫秒）
  const [transcriptionSummary, setTranscriptionSummary] = useState('');
  
  // 调试：监听转录状态变化（已禁用详细日志）
  // useEffect(() => {
  //   console.log('========== 转录状态变化 ==========');
  //   console.log('committedFinalText 长度:', committedFinalText.length);
  //   console.log('committedFinalText 内容:', committedFinalText);
  //   console.log('livePartialText:', livePartialText);
  //   console.log('showTranscriptionPanel:', showTranscriptionPanel);
  //   console.log('isTranscribing:', isTranscribing);
  // }, [committedFinalText, livePartialText, showTranscriptionPanel, isTranscribing]);
  
  const cameraStreamRef = useRef(null); // 包含视频和音频的混合流
  const audioStreamRef = useRef(null); // 独立的音频流引用
  const screenStreamRef = useRef(null); // 屏幕分享流
  const webrtcManagerRef = useRef(null);
  const startTimeRef = useRef(null); // 使用服务器返回的房间创建时间，而不是本地时间

  useEffect(() => {
    // 如果 socket 未连接，等待连接
    if (!socket.connected) {
      const handleConnect = () => {
        // Socket 已连接
      };
      socket.once('connect', handleConnect);
      
      return () => {
        socket.off('connect', handleConnect);
      };
    }

    // 监听 joinedRoom 事件（在 Home.jsx 中已经处理，但这里也监听以防万一）
    const handleJoinedRoom = (data) => {
      if (data.roomState) {
        
        // 确保 users 和 messages 字段都是数组
        const initialRoomState = {
          ...data.roomState,
          users: Array.isArray(data.roomState.users) ? data.roomState.users : [],
          messages: Array.isArray(data.roomState.messages) ? data.roomState.messages : [],
          maxUsers: data.roomState.maxUsers || 4 // 确保有 maxUsers 字段
        };
        
        setRoomState(initialRoomState);
        
        // 同步初始消息列表
        if (initialRoomState.messages && initialRoomState.messages.length > 0) {
          const initialMessages = initialRoomState.messages.map(msg => ({
            id: msg.id || `msg_${Date.now()}_${Math.random()}`,
            senderId: msg.senderId || msg.senderId, // 保留 senderId
            senderName: msg.senderName || 'Unknown',
            text: msg.text || '',
            type: msg.type || undefined // 保留消息类型（如 PIN_NOTE）
          }));
          setMessages(initialMessages);
        } else {
          setMessages([]);
        }

        // 同步初始笔记
        if (initialRoomState.notes !== undefined) {
          setNotes(initialRoomState.notes);
        }

        // 使用服务器返回的房间创建时间作为计时起点（实现时间同步）
        if (initialRoomState.createdAt) {
          const serverCreatedAt = new Date(initialRoomState.createdAt).getTime();
          startTimeRef.current = serverCreatedAt;
          setMeetingStartTime(serverCreatedAt); // 更新 state，触发重新渲染
          // 立即更新一次已用时间
          const elapsed = Math.floor((Date.now() - serverCreatedAt) / 1000);
          setElapsedSeconds(Math.max(0, elapsed));
        }
      }
    };
    socket.once('joinedRoom', handleJoinedRoom);

    // 监听房间状态更新
    const handleRoomStateUpdate = (state) => {
      // 处理消息同步
      if (!state) {
        console.warn('收到空的房间状态');
        return;
      }
      
      // 确保 users 字段存在（即使是空数组）
      const users = Array.isArray(state.users) ? state.users : [];
      
      // 确保 messages 字段存在（即使是空数组），但不修改原始 state 对象
      const messages = state.messages !== undefined ? state.messages : [];
      
      // 更新房间状态（使用新对象，确保包含 users 和 messages 字段）
      const newRoomState = {
        ...state,
        users: users,
        messages: messages
      };
      
      setRoomState(newRoomState);
      
      if (Array.isArray(messages)) {
        const syncedMessages = messages
          .filter(msg => msg && msg.text && msg.text.trim()) // 过滤掉无效消息
          .map(msg => ({
            id: msg.id || `msg_${Date.now()}_${Math.random()}`,
            senderId: msg.senderId || msg.senderId, // 保留 senderId
            senderName: msg.senderName || 'Unknown',
            text: msg.text || '',
            type: msg.type || undefined // 保留消息类型（如 PIN_NOTE）
          }));
        
        // 合并服务器消息和本地临时消息
        setMessages(prevMessages => {
          // 分离真实消息和临时消息
          const prevRealMessages = prevMessages.filter(m => !m.id.startsWith('temp_'));
          const tempMessages = prevMessages.filter(m => m.id.startsWith('temp_'));
          
          const prevRealMsgIds = prevRealMessages.map(m => m.id).sort().join(',');
          const newMsgIds = syncedMessages.map(m => m.id).sort().join(',');
          
          // 如果服务器消息数量 >= 本地真实消息数量，说明有新消息被同步
          // 此时应该使用服务器消息，并尝试匹配临时消息
          if (syncedMessages.length >= prevRealMessages.length && syncedMessages.length > 0) {
            // 如果服务器消息比本地真实消息多，说明新消息已同步
            if (syncedMessages.length > prevRealMessages.length) {
              return syncedMessages;
            }
            
            // 如果服务器消息和本地真实消息数量相同，检查是否有新的服务器消息
            // 通过比较最后一条消息的ID来判断
            const lastPrevId = prevRealMessages.length > 0 ? prevRealMessages[prevRealMessages.length - 1].id : '';
            const lastNewId = syncedMessages.length > 0 ? syncedMessages[syncedMessages.length - 1].id : '';
            
            if (lastNewId && lastNewId !== lastPrevId) {
              return syncedMessages;
            }
            
            // 服务器消息和本地真实消息相同，保留临时消息
            return [...syncedMessages, ...tempMessages];
          }
          
          // 服务器消息为空或少于本地真实消息，保留所有消息（包括临时消息）
          if (syncedMessages.length === 0) {
            return prevMessages;
          }
          
          // 服务器消息少于本地真实消息，可能有问题，保留所有消息
          return prevMessages;
        });
      } else {
        console.warn('服务器状态中的 messages 不是数组:', typeof state.messages, state.messages);
        // 如果 messages 不是数组，初始化为空数组
        setMessages([]);
      }

      // 同步笔记（如果房间状态中有笔记）
      if (state.notes !== undefined) {
        setNotes(state.notes);
      }

      // 如果房间状态中包含 createdAt，更新计时起点（实现时间同步）
      if (state.createdAt && (!startTimeRef.current || startTimeRef.current !== new Date(state.createdAt).getTime())) {
        const serverCreatedAt = new Date(state.createdAt).getTime();
        startTimeRef.current = serverCreatedAt;
        setMeetingStartTime(serverCreatedAt); // 更新 state，触发重新渲染
        // 立即更新一次已用时间
        const elapsed = Math.floor((Date.now() - serverCreatedAt) / 1000);
        setElapsedSeconds(Math.max(0, elapsed));
      }
    };
    
    socket.on('roomStateUpdate', handleRoomStateUpdate);

    // 监听用户行为错误
    socket.on('userActionError', (error) => {
      console.error('客户端: 服务器返回错误:', error);
      // 管理员模式下不显示错误提示（因为管理员模式是本地模拟，不需要真实房间）
      if (!isAdminModeRef.current) {
        alert('Operation failed: ' + (error.message || 'Unknown error'));
      }
    });
    
    // 监听 Gini 系数更新
    const handleGiniCoefficientUpdate = ({ giniCoefficient }) => {
      setGiniCoefficient(giniCoefficient);
    };
    
    socket.on('giniCoefficientUpdate', handleGiniCoefficientUpdate);
    
    // 监听管理员设置最大用户数成功（使用函数式更新确保使用最新的 roomState）
    const handleAdminSetMaxUsersSuccess = ({ maxUsers }) => {
      console.log('设置最大用户数成功:', maxUsers);
      setRoomState(prevState => {
        if (prevState) {
          return { ...prevState, maxUsers };
        }
        return prevState;
      });
    };
    socket.on('adminSetMaxUsersSuccess', handleAdminSetMaxUsersSuccess);

    // 监听管理员设置最大用户数错误
    const handleAdminSetMaxUsersError = ({ message }) => {
      console.error('设置最大用户数失败:', message);
      alert('设置失败: ' + message);
    };
    socket.on('adminSetMaxUsersError', handleAdminSetMaxUsersError);
    
    // 监听转录更新事件（接收房间内所有用户的转录）
    const handleTranscriptionUpdate = (transcriptionData) => {
      console.log('[转录广播] 收到转录更新:', {
        type: transcriptionData.type,
        isFinal: transcriptionData.isFinal,
        participantId: transcriptionData.participantId,
        userId: transcriptionData.userId,
        speaker: transcriptionData.speaker,
        text: transcriptionData.text?.substring(0, 50),
        isCurrentUser: transcriptionData.participantId === userInfo?.userId || transcriptionData.userId === userInfo?.userId
      });
      
      // 计算服务器时间偏移量（如果提供 serverTime）
      let currentOffset = serverTimeOffset;
      if (transcriptionData.serverTime !== undefined) {
        const clientTime = Date.now();
        currentOffset = transcriptionData.serverTime - clientTime;
        setServerTimeOffset(currentOffset);
      }
      
      // 计算标准化时间戳
      // 优先使用 timestamp（绝对时间戳，毫秒），如果没有则使用当前时间
      // 注意：timestamp 应该是毫秒时间戳，直接使用即可
      let normalizedTimestamp = transcriptionData.timestamp || Date.now();
      
      // 验证时间戳是否合理（应该在合理范围内）
      const now = Date.now();
      if (normalizedTimestamp > now + 86400000 || normalizedTimestamp < now - 86400000) {
        // 如果时间戳比当前时间大超过1天或小超过1天，使用当前时间
        console.warn('[转录广播] 时间戳异常，使用当前时间:', {
          timestamp: normalizedTimestamp,
          now: now,
          diff: normalizedTimestamp - now
        });
        normalizedTimestamp = Date.now();
      }
      
      // 检查是否为最终结果：type === 'completed' 或 isFinal === true
      const isFinal = transcriptionData.type === 'completed' || transcriptionData.isFinal === true;
      
      if (!isFinal) {
        // 部分片段（delta）：使用 segmentId 更新
        const segmentId = transcriptionData.segmentId;
        const participantId = transcriptionData.participantId || transcriptionData.userId;
        
        if (segmentId && participantId) {
          setPartialSegments(prev => {
            const newMap = new Map(prev);
            const existingSegment = newMap.get(segmentId);
            
            // 如果片段已存在且序列号更大，更新它；否则追加文本
            if (existingSegment && transcriptionData.seq !== undefined && existingSegment.seq >= transcriptionData.seq) {
              // 序列号没有更新，可能是重复消息，跳过
              return prev;
            }
            
            const updatedText = existingSegment 
              ? existingSegment.text + (transcriptionData.text || '')
              : (transcriptionData.text || '');
            
            const updatedSegment = {
              segmentId,
              participantId,
              text: updatedText,
              seq: transcriptionData.seq || 0,
              tStartMs: transcriptionData.tStartMs || 0,
              tEndMs: transcriptionData.tEndMs || normalizedTimestamp,
              timestamp: normalizedTimestamp,
              speaker: transcriptionData.speaker || '?',
              userId: participantId
            };
            
            newMap.set(segmentId, updatedSegment);
            
            // 同时更新实时文本显示（向后兼容）
            setLivePartialTexts(prevLive => {
              const newLiveMap = new Map(prevLive);
              newLiveMap.set(participantId, updatedText);
              return newLiveMap;
            });
            
            // 如果是当前用户，同时更新向后兼容的livePartialText
            if (participantId === userInfo?.userId) {
              setLivePartialText(updatedText);
            }
            
            return newMap;
          });
        }
      } else {
        // 最终片段（completed）：添加到已确认列表，并从部分片段中移除
        if (transcriptionData.text && transcriptionData.text.trim()) {
          const segmentId = transcriptionData.segmentId;
          const participantId = transcriptionData.participantId || transcriptionData.userId;
          
          // 从部分片段中获取文本（如果有），否则使用最终文本
          setPartialSegments(prev => {
            const segment = prev.get(segmentId);
            const finalText = segment ? segment.text : transcriptionData.text.trim();
            
            const transcriptItem = {
              speaker: transcriptionData.speaker || '?',
              text: finalText,
              userId: participantId || null,
              timestamp: normalizedTimestamp,
              segmentId: segmentId || null,
              tStartMs: transcriptionData.tStartMs || 0,
              tEndMs: transcriptionData.tEndMs || normalizedTimestamp
            };
            
            // 添加到转录列表（按时间戳排序，避免重复）
            setCommittedFinalText(prevFinal => {
              // 检查是否已存在（使用 segmentId 或 userId + text + timestamp 作为唯一标识）
              const existingIds = new Set(prevFinal.map(item => {
                if (typeof item === 'object' && item.segmentId) {
                  return item.segmentId;
                }
                const text = typeof item === 'string' ? item : (item.text || '');
                const userId = typeof item === 'string' ? null : (item.userId || null);
                const timestamp = typeof item === 'string' ? 0 : (item.timestamp || 0);
                const timestampSec = Math.floor(timestamp / 1000);
                return `${userId || 'unknown'}:${text}:${timestampSec}`;
              }));
              
              // 检查是否已存在
              const key = transcriptItem.segmentId || 
                `${transcriptItem.userId || 'unknown'}:${transcriptItem.text}:${Math.floor(transcriptItem.timestamp / 1000)}`;
              
              if (existingIds.has(key)) {
                return prevFinal;
              }
              
              // 按时间戳排序插入
              const newList = [...prevFinal, transcriptItem].sort((a, b) => {
                const timeA = typeof a === 'string' ? 0 : (a.timestamp || 0);
                const timeB = typeof b === 'string' ? 0 : (b.timestamp || 0);
                return timeA - timeB;
              });
              
              return newList;
            });
            
            // 从部分片段中移除（如果存在 segmentId）
            const newMap = new Map(prev);
            if (segmentId) {
              newMap.delete(segmentId);
            }
            
            // 清空该用户的实时文本
            if (participantId) {
              setLivePartialTexts(prevLive => {
                const newLiveMap = new Map(prevLive);
                newLiveMap.delete(participantId);
                return newLiveMap;
              });
              
              // 如果是当前用户，同时清空向后兼容的livePartialText
              if (participantId === userInfo?.userId) {
                setLivePartialText('');
              }
            }
            
            return newMap;
          });
        }
      }
    };
    
    socket.on('transcription-update', handleTranscriptionUpdate);
    
    // 监听 socket 连接错误
    socket.on('connect_error', (error) => {
      console.error('Socket 连接错误:', error);
    });
    
    socket.on('error', (error) => {
      console.error('Socket 错误:', error);
    });

    // 旧的群组提示已移除，现在使用新的团队提示系统

    // 启动计时器（基于服务器时间）
    const timerInterval = setInterval(() => {
      if (startTimeRef.current) {
        // 使用服务器返回的房间创建时间计算已用时间
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSeconds(Math.max(0, elapsed));
      } else {
        // 如果还没有收到服务器时间，使用本地时间作为后备（但这种情况应该很少）
        if (!startTimeRef.current) {
          startTimeRef.current = Date.now();
        }
        setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 1000);

    // 如果还没有房间状态，请求一次
    if (!roomState) {
      // 触发一次 roomStateUpdate（服务器会在用户加入时自动发送）
      // 如果还是没有，等待一下再请求
      setTimeout(() => {
        if (!roomState) {
          console.warn('房间状态仍未收到，可能需要重新加入房间');
        }
      }, 2000);
    }

    return () => {
      socket.off('joinedRoom', handleJoinedRoom);
      socket.off('roomStateUpdate', handleRoomStateUpdate);
      socket.off('giniCoefficientUpdate', handleGiniCoefficientUpdate);
      socket.off('transcription-update', handleTranscriptionUpdate);
      socket.off('adminSetMaxUsersSuccess', handleAdminSetMaxUsersSuccess);
      socket.off('adminSetMaxUsersError', handleAdminSetMaxUsersError);
      clearInterval(timerInterval);
    };
  }, [roomId]);

  // 初始化提示管理器
  useEffect(() => {
    if (!promptManagerRef.current) {
      promptManagerRef.current = new CollaborationPromptManager();
      // 初始化会议开始时间
      promptManagerRef.current.initializeMeeting(startTimeRef.current);
    }
  }, []);

  // 进入房间时自动初始化转录（使用浏览器原生 Web Speech API，不需要 WebSocket）
  // 只在首次初始化时运行，避免新用户加入时重新初始化导致转录列表被清空
  useEffect(() => {
    // 转录初始化逻辑
    
    // 如果已经初始化过，不再重新初始化
    if (transcriptionInitializedRef.current) {
      return;
    }

    // 等待socket连接和房间状态
    if (!socket?.connected || !roomId || !roomState) {
      return;
    }

    // 初始化转录
    // 获取当前用户信息
    const currentUser = roomState?.users?.find(u => u.userId === userInfo?.userId);
    const userLabel = currentUser?.label || userInfo?.label || '?';
    
    // 初始化转录（不传入音频流，这样不会请求麦克风权限）
    // 只有当用户打开麦克风后，才会开始发送音频数据
    const initResult = initAutoTranscription(({ liveText, finalLines }) => {
      // 更新转录文本状态（更新当前用户的实时文本）
      setLivePartialText(liveText);
      // 同时更新到livePartialTexts Map中
      if (userInfo?.userId) {
        setLivePartialTexts(prev => {
          const newMap = new Map(prev);
          newMap.set(userInfo.userId, liveText);
          return newMap;
        });
      }
      // 合并新的 finalLines 到现有列表中，避免重复
      // 注意：这里的 finalLines 只包含当前用户通过本地 Web Speech API 收到的转录
      // 其他用户的转录会通过 socket 的 transcription-update 事件接收
      setCommittedFinalText(prev => {
        // 使用与 handleTranscriptionUpdate 相同的去重逻辑
        const existingIds = new Set(prev.map(item => {
          const text = typeof item === 'string' ? item : (item.text || '');
          const userId = typeof item === 'string' ? null : (item.userId || null);
          const timestamp = typeof item === 'string' ? 0 : (item.timestamp || 0);
          const timestampSec = Math.floor(timestamp / 1000);
          return `${userId || 'unknown'}:${text}:${timestampSec}`;
        }));
        
        // 处理 finalLines，添加时间戳并过滤重复项
        const newItems = finalLines.map(item => {
          // 标准化格式
          if (typeof item === 'string') {
            return {
              speaker: '?',
              text: item,
              userId: userInfo?.userId || null,
              timestamp: Date.now()
            };
          }
          // 确保有 timestamp
          return {
            speaker: item.speaker || '?',
            text: item.text || '',
            userId: item.userId || userInfo?.userId || null,
            timestamp: item.timestamp || Date.now()
          };
        }).filter(item => {
          const timestampSec = Math.floor(item.timestamp / 1000);
          const key = `${item.userId || 'unknown'}:${item.text}:${timestampSec}`;
          return !existingIds.has(key);
        });
        
        // 添加本地转录项
        
        return [...prev, ...newItems];
      });
      setIsTranscribing(true);
    }, {
      userId: userInfo?.userId,
      label: userLabel,
      roomId: roomId // 添加房间ID
    }, null, socket); // 传入 socket 实例用于广播转录结果
    
    if (initResult) {
      // 标记为已初始化
      transcriptionInitializedRef.current = true;
    } else {
      console.error('[转录] 转录功能初始化失败');
    }
    
      // 清理函数：只在组件卸载时清理
      // 注意：不应该依赖 roomState，因为每次房间状态更新都会触发清理，导致转录停止
      return () => {
        stopTranscription();
        setIsTranscribing(false);
        transcriptionInitializedRef.current = false;
        // 注意：不清空转录列表，因为可能用户只是切换页面
        // setLivePartialText('');
        // setCommittedFinalText([]);
      };
  }, [socket.connected, roomId]); // 移除 roomState 依赖，避免每次状态更新都停止转录

  // 当麦克风状态改变时，更新转录的音频流
  useEffect(() => {
    if (!isTranscribing) return; // 转录功能未初始化，跳过
    
    // 如果麦克风已打开且有音频流，开始发送音频数据
    if (isMicOn && audioStreamRef.current) {
      const currentUser = roomState?.users?.find(u => u.userId === userInfo?.userId);
      const userLabel = currentUser?.label || userInfo?.label || '?';
      
          // 更新转录功能，传入音频流（使用浏览器原生 Web Speech API）
          // 更新转录音频流
          const updateResult = initAutoTranscription(({ liveText, finalLines }) => {
            setLivePartialText(liveText);
            // 同时更新到livePartialTexts Map中
            if (userInfo?.userId) {
              setLivePartialTexts(prev => {
                const newMap = new Map(prev);
                newMap.set(userInfo.userId, liveText);
                return newMap;
              });
            }
            // 合并新的 finalLines 到现有列表中，避免重复
            setCommittedFinalText(prev => {
          const existingIds = new Set(prev.map(item => {
            const text = typeof item === 'string' ? item : (item.text || '');
            const userId = typeof item === 'string' ? null : (item.userId || null);
            const timestamp = typeof item === 'string' ? 0 : (item.timestamp || 0);
            const timestampSec = Math.floor(timestamp / 1000);
            return `${userId || 'unknown'}:${text}:${timestampSec}`;
          }));
          
          const newItems = finalLines.map(item => {
            if (typeof item === 'string') {
              return {
                speaker: '?',
                text: item,
                userId: userInfo?.userId || null,
                timestamp: Date.now()
              };
            }
            return {
              speaker: item.speaker || '?',
              text: item.text || '',
              userId: item.userId || userInfo?.userId || null,
              timestamp: item.timestamp || Date.now()
            };
          }).filter(item => {
            const timestampSec = Math.floor(item.timestamp / 1000);
            const key = `${item.userId || 'unknown'}:${item.text}:${timestampSec}`;
            return !existingIds.has(key);
          });
          
          return [...prev, ...newItems];
        });
        setIsTranscribing(true);
      }, {
        userId: userInfo?.userId,
        label: userLabel,
        roomId: roomId // 传递房间ID，用于服务器广播
      }, audioStreamRef.current, socket); // 传递 socket 实例
      
      if (updateResult) {
        // 转录音频流更新成功
      } else {
        console.error('[转录] ❌ 转录音频流更新失败');
      }
    } else if (!isMicOn) {
      // 麦克风关闭时，停止发送音频数据，但保持WebSocket连接
      // 转录功能会继续运行，但不会发送音频数据
      // WebSocket保持连接，等待用户再次打开麦克风
    }
  }, [isMicOn, isTranscribing]);

  // 监听 giniCoefficient 和 roomState 的变化，检查团队提示
  useEffect(() => {
    if (!promptManagerRef.current || !roomState) return;

    const users = Array.isArray(roomState.users) ? roomState.users : [];
    if (users.length === 0) return;

    // 检查团队提示
    const teamPromptResult = promptManagerRef.current.checkTeamPrompt(giniCoefficient);
    if (teamPromptResult) {
      setTeamPrompt(teamPromptResult);
    }
  }, [giniCoefficient, roomState]);

  // 监听 giniCoefficient 和 roomState 的变化，检查个人提示
  useEffect(() => {
    if (!promptManagerRef.current || !roomState || !userInfo?.userId) return;

    const users = Array.isArray(roomState.users) ? roomState.users : [];
    if (users.length === 0) return;

    // 检查个人功能性提示
    const individualPromptResult = promptManagerRef.current.checkIndividualPrompt(
      userInfo.userId,
      users,
      giniCoefficient
    );
    if (individualPromptResult) {
      setIndividualPrompt(individualPromptResult);
      // 设置高亮提示索引（使用映射函数）
      const highlightIndex = mapPromptIndexToHighlightIndex(individualPromptResult.index);
      setHighlightPromptIndex(highlightIndex);
      // 6秒后清除高亮（与提示显示时间一致）
      setTimeout(() => {
        setHighlightPromptIndex(null);
      }, 6000);
    } else {
      setHighlightPromptIndex(null);
    }

    // 检查是否显示句式起始提示条
    const shouldShow = promptManagerRef.current.shouldShowSentenceStarterBar(
      userInfo.userId,
      users,
      giniCoefficient
    );
    setShowSentenceStarterBar(shouldShow);
  }, [giniCoefficient, roomState, userInfo?.userId]);

  // 初始化 WebRTC Manager
  useEffect(() => {
    if (roomId && userInfo?.userId) {
      webrtcManagerRef.current = new WebRTCManager(socket, roomId, userInfo.userId);
      console.log('WebRTC Manager 初始化:', { roomId, userId: userInfo.userId });
      
      // 测试 TURN 服务器连接（仅在开发环境）
      if (import.meta.env.DEV) {
        setTimeout(() => {
          webrtcManagerRef.current?.testTURNServer();
        }, 2000);
      }
      
      // 暴露测试函数到全局，方便在控制台调用
      window.testTURNServer = async () => {
        if (webrtcManagerRef.current) {
          try {
            const results = await webrtcManagerRef.current.testTURNServer();
            // 在控制台以表格形式显示结果
            console.table(results.map(r => ({
              '服务器': r.server,
              '状态': r.hasRelay ? '✅ 可用' : (r.success ? '⚠️ 无 relay' : '❌ 失败'),
              '耗时': r.duration,
              '候选数': r.candidatesCount,
              '错误': r.error || '-'
            })));
            return results;
          } catch (error) {
            console.error('测试过程中出错:', error);
            return null;
          }
        } else {
          console.error('❌ WebRTC Manager 未初始化，请先进入房间');
          return null;
        }
      };
      
      console.log('💡 提示: 在控制台输入 testTURNServer() 可以手动测试 TURN 服务器');

      // 监听远程视频流
      const handleStream = (event) => {
        const { userId, socketId, stream } = event.detail;
        console.log('========== 收到远程视频流事件 ==========');
        console.log('收到远程视频流事件:', { userId, socketId, stream, hasStream: !!stream });
        
        if (userId && stream) {
          // 检查流的轨道
          const videoTracks = stream.getVideoTracks();
          const audioTracks = stream.getAudioTracks();
          console.log('流事件中的轨道信息:', {
            videoTracks: videoTracks.length,
            audioTracks: audioTracks.length,
            totalTracks: stream.getTracks().length
          });
          
          videoTracks.forEach((track, index) => {
            console.log(`流事件 - 视频轨道 ${index}:`, {
              enabled: track.enabled,
              readyState: track.readyState,
              muted: track.muted,
              id: track.id
            });
          });
          
          setRemoteStreams(prev => {
            const newMap = new Map(prev);
            newMap.set(userId, stream);
            console.log('更新 remoteStreams:', Array.from(newMap.keys()));
            return newMap;
          });
        } else {
          console.warn('收到无效的流事件:', { userId, socketId, stream });
        }
      };

      window.addEventListener('webrtc-stream', handleStream);

      // WebRTC 信令处理
      const handleUserJoined = ({ userId, socketId }) => {
        // 在当前的实现中，userId 就是 socketId
        const targetSocketId = socketId || userId;
        console.log('用户加入房间:', { userId, socketId, targetSocketId, isCameraOn });
        // 新用户加入，如果已开启摄像头则建立连接
        if (webrtcManagerRef.current && isCameraOn) {
          console.log('连接到新加入的用户:', targetSocketId);
          webrtcManagerRef.current.connectToUser(targetSocketId, userId);
        } else {
          console.log('不连接新用户，原因:', { 
            hasManager: !!webrtcManagerRef.current, 
            isCameraOn 
          });
        }
      };

      socket.on('userJoined', handleUserJoined);

      // 处理已存在的用户（当新用户加入时，服务器会发送已存在的用户列表）
      const handleExistingUser = ({ userId, socketId }) => {
        // 在当前的实现中，userId 就是 socketId
        const targetSocketId = socketId || userId;
        console.log('收到已存在用户:', { userId, socketId, targetSocketId, isCameraOn });
        if (webrtcManagerRef.current && isCameraOn && targetSocketId) {
          console.log('连接到已存在用户:', targetSocketId);
          webrtcManagerRef.current.connectToUser(targetSocketId, userId);
        } else {
          console.log('不连接已存在用户，原因:', { 
            hasManager: !!webrtcManagerRef.current, 
            isCameraOn, 
            hasSocketId: !!targetSocketId 
          });
        }
      };
      socket.on('existingUser', handleExistingUser);

      // 当收到 offer 时
      // 统一处理所有 WebRTC 信令
      socket.on('webrtc-signal', ({ signal, fromSocketId }) => {
        // 在当前的实现中，userId 就是 socketId（见 roomManager.js）
        // 所以 fromSocketId 就是 userId
        console.log('收到 webrtc-signal:', { fromSocketId, signalType: signal.type || (signal.candidate ? 'candidate' : 'unknown') });
        webrtcManagerRef.current?.handleSignal(fromSocketId, fromSocketId, signal);
      });
      
      // 保留旧的事件监听器以向后兼容（如果服务器还在发送旧事件）
      socket.on('webrtc-offer', ({ offer, fromSocketId }) => {
        console.log('收到 webrtc-offer (旧格式):', { fromSocketId });
        webrtcManagerRef.current?.handleSignal(fromSocketId, fromSocketId, offer);
      });

      socket.on('webrtc-answer', ({ answer, fromSocketId }) => {
        console.log('收到 webrtc-answer (旧格式):', { fromSocketId });
        webrtcManagerRef.current?.handleSignal(fromSocketId, fromSocketId, answer);
      });

      socket.on('webrtc-ice-candidate', ({ candidate, fromSocketId }) => {
        webrtcManagerRef.current?.handleSignal(fromSocketId, fromSocketId, candidate);
      });

      socket.on('userLeft', ({ userId, socketId }) => {
        console.log('用户离开房间:', { userId, socketId });
        const targetSocketId = socketId || userId; // 兼容处理
        webrtcManagerRef.current?.disconnectFromUser(targetSocketId, userId);
        setRemoteStreams(prev => {
          const newMap = new Map(prev);
          newMap.delete(userId);
          return newMap;
        });
      });

      // 当房间状态更新时，连接到所有已存在的用户（如果他们开启了摄像头）
      const handleRoomStateUpdate = (state) => {
        if (webrtcManagerRef.current && isCameraOn && state?.users) {
          state.users.forEach(user => {
            if (user.userId !== userInfo.userId) {
              // 需要找到用户的 socketId，但当前 roomState 中没有 socketId
              // 这里我们需要一个机制来获取 socketId
              // 暂时跳过，等待 userJoined 事件
            }
          });
        }
      };

      return () => {
        window.removeEventListener('webrtc-stream', handleStream);
        webrtcManagerRef.current?.cleanup();
        socket.off('userJoined', handleUserJoined);
        socket.off('existingUser', handleExistingUser);
        socket.off('webrtc-signal');
        socket.off('webrtc-offer');
        socket.off('webrtc-answer');
        socket.off('webrtc-ice-candidate');
        socket.off('userLeft');
      };
    }
  }, [roomId, userInfo?.userId, isCameraOn]);

  // 处理用户行为
  const handleAction = (type, payload = {}) => {
    // 管理员模式：直接更新本地状态，不发送到服务器
    if (isAdminMode) {
      if (!roomState || !userInfo) {
        console.error('无法执行操作: 缺少必要信息');
        return;
      }

      const updatedUsers = [...roomState.users];
      const currentUserIndex = updatedUsers.findIndex(u => u.userId === userInfo.userId);
      let scoreChange = 0;

      // 根据不同的行为类型更新本地状态
      switch (type) {
        case 'SPEAK':
          scoreChange = 5;
          break;
        case 'RAISE_HAND':
          scoreChange = 1;
          if (currentUserIndex >= 0) {
            updatedUsers[currentUserIndex] = {
              ...updatedUsers[currentUserIndex],
              isRaisingHand: true
            };
          }
          break;
        case 'REACTION':
          scoreChange = 1;
          if (currentUserIndex >= 0 && payload.reaction) {
            updatedUsers[currentUserIndex] = {
              ...updatedUsers[currentUserIndex],
              lastReaction: {
                reaction: payload.reaction,
                timestamp: Date.now()
              }
            };
          }
          break;
        case 'PIN_NOTE':
          scoreChange = 2;
          if (currentUserIndex >= 0 && payload.note) {
            const pinNotes = updatedUsers[currentUserIndex].pinNotes || [];
            updatedUsers[currentUserIndex] = {
              ...updatedUsers[currentUserIndex],
              pinNotes: [...pinNotes, { note: payload.note, timestamp: Date.now() }]
            };
          }
          break;
        case 'PIN_NOTE_FROM_MESSAGE':
          scoreChange = 1;
          if (currentUserIndex >= 0 && payload.note) {
            const pinNotes = updatedUsers[currentUserIndex].pinNotes || [];
            updatedUsers[currentUserIndex] = {
              ...updatedUsers[currentUserIndex],
              pinNotes: [...pinNotes, { note: payload.note, timestamp: Date.now() }]
            };
          }
          break;
        case 'UNPIN_NOTE':
          if (currentUserIndex >= 0 && payload.pinIndex !== undefined) {
            const pinNotes = [...(updatedUsers[currentUserIndex].pinNotes || [])];
            pinNotes.splice(payload.pinIndex, 1);
            updatedUsers[currentUserIndex] = {
              ...updatedUsers[currentUserIndex],
              pinNotes: pinNotes
            };
          }
          break;
        // SEND_MESSAGE 在 handleSendMessage 中单独处理
        default:
          console.log('管理员模式：未处理的行为类型:', type);
          return;
      }

      // 更新参与度分数
      if (scoreChange > 0 && currentUserIndex >= 0) {
        updatedUsers[currentUserIndex] = {
          ...updatedUsers[currentUserIndex],
          participationScore: (updatedUsers[currentUserIndex].participationScore || 0) + scoreChange
        };
      }

      // 更新房间状态
      setRoomState(prev => ({ ...prev, users: updatedUsers }));

      // 重新计算 Gini 系数
      const totalScore = updatedUsers.reduce((sum, u) => sum + (u.participationScore || 0), 0);
      const gini = calculateGini(updatedUsers);
      setGiniCoefficient(gini);

      return;
    }
    
    // 非管理员模式：发送到服务器
    // 检查 socket 连接状态
    if (!socket.connected) {
      console.error('客户端错误: Socket 未连接，无法发送 userAction');
      alert('Connection lost, please refresh the page and try again');
      return;
    }
    
    const actionData = {
      roomId,
      type,
      payload
    };
    
    // 添加回调确认
    socket.emit('userAction', actionData, (response) => {
      // 服务器响应处理
    });
  };

  // 发送消息
  const handleSendMessage = () => {
    if (!messageInput || !messageInput.trim()) {
      return;
    }
    
    const messageText = messageInput.trim();
    
    // 检查 roomState 和 userInfo
    if (!roomState || !userInfo || !userInfo.userId) {
      console.error('无法发送消息: 缺少必要信息');
      return;
    }
    
    // 获取当前用户信息
    const currentUser = roomState?.users?.find(u => u.userId === userInfo.userId);
    const senderName = currentUser?.label || userInfo?.label || 'You';
    
    // 创建消息对象
    const newMessage = {
      id: 'msg_' + Date.now() + '_' + userInfo.userId,
      senderId: userInfo.userId,
      senderName: senderName,
      text: messageText,
      timestamp: new Date().toISOString()
    };
    
    // 管理员模式：直接更新本地状态，不发送到服务器
    if (isAdminMode) {
      setMessages(prev => [...prev, newMessage]);
      // 更新房间状态中的消息
      setRoomState(prev => ({
        ...prev,
        messages: [...(prev?.messages || []), newMessage]
      }));
      setMessageInput('');
      return;
    }
    
    // 非管理员模式：使用原来的逻辑
    // 乐观更新：立即在本地添加消息
    const optimisticMessage = {
      id: 'temp_' + Date.now() + '_' + userInfo.userId,
      senderId: userInfo.userId,
      senderName: senderName,
      text: messageText
    };
    setMessages(prev => [...prev, optimisticMessage]);
    
    // 发送到服务器
    try {
      handleAction('SEND_MESSAGE', { message: messageText });
      setMessageInput('');
    } catch (error) {
      console.error('发送消息失败:', error);
    }
  };

  // 发送Pin Note
  // source: 'direct' 表示直接发送pinnote消息（2分），'message' 表示右键pinnote（1分）
  const handlePinNote = (note, source = 'direct') => {
    if (!note || !note.trim()) {
      return;
    }
    // 管理员模式下，pin note 映射到用户A
    if (isAdminMode) {
      if (!roomState) {
        console.error('无法执行操作: 缺少房间状态');
        return;
      }
      // 找到用户A
      const userA = roomState.users.find(u => u.label === 'A' || u.userId === 'A');
      if (userA) {
        const targetId = userA.userId || userA.label || 'A';
        handleAdminActionForUser(targetId, 'PIN_NOTE', { note: note.trim() });
      } else {
        console.warn('管理员模式：未找到用户A，无法发送 pin note');
      }
    } else {
      // 非管理员模式：正常处理
      const actionType = source === 'message' ? 'PIN_NOTE_FROM_MESSAGE' : 'PIN_NOTE';
      handleAction(actionType, { note: note.trim() });
    }
  };

  // 取消Pin Note
  const handleUnpinNote = (userId, pinIndex) => {
    // 只有当前用户才能取消自己的 pin note
    if (userId === userInfo?.userId) {
      handleAction('UNPIN_NOTE', { pinIndex });
    }
  };

  // 处理麦克风开关（独立于摄像头）
  const handleToggleMic = async () => {
    // 如果麦克风已开启，则关闭它
    if (isMicOn) {
      // 关闭麦克风：禁用所有音频轨道
      console.log('关闭麦克风...');
      
      // 禁用独立音频流中的音频轨道
      if (audioStreamRef.current) {
        audioStreamRef.current.getAudioTracks().forEach(track => {
          track.enabled = false; // 禁用轨道而不是停止，这样可以在需要时重新启用
          console.log('已禁用独立音频流中的音频轨道:', track.id);
        });
      }
      
      // 禁用摄像头流中的音频轨道
      if (cameraStreamRef.current) {
        const audioTracks = cameraStreamRef.current.getAudioTracks();
        audioTracks.forEach(track => {
          track.enabled = false; // 禁用轨道
          console.log('已禁用摄像头流中的音频轨道:', track.id);
        });
      }
      
      // 先更新状态，确保UI立即响应
      setIsMicOn(false);
      console.log('麦克风已关闭（轨道已禁用）');
      
      // 关闭麦克风时触发SPEAK行为（2分）
      handleAction('SPEAK');
      
      // 更新 WebRTC 流（移除音频轨道）
      if (webrtcManagerRef.current && cameraStreamRef.current) {
        const videoOnlyStream = new MediaStream(cameraStreamRef.current.getVideoTracks());
        webrtcManagerRef.current.setLocalStream(videoOnlyStream);
        console.log('已更新 WebRTC 流（仅视频）');
      }
      
      // 停止语音识别（但保持转录功能初始化状态）
      // 注意：这里不调用 stopTranscription()，因为要保持转录功能初始化
      // 只是停止识别，等待用户再次打开麦克风
      // 麦克风关闭，停止识别
      stopRecognitionOnly();
      return; // 直接返回，不继续执行打开麦克风的逻辑
    } else {
      // 打开麦克风
      console.log('打开麦克风...');
      try {
        // 检查是否已有音频流但被禁用了
        let audioStream = audioStreamRef.current;
        let needsNewStream = false;
        
        if (audioStream) {
          const tracks = audioStream.getAudioTracks();
          if (tracks.length > 0 && tracks[0].readyState === 'live') {
            // 如果流存在且轨道是活跃的，只需启用它
            tracks.forEach(track => {
              track.enabled = true;
              console.log('已重新启用现有音频轨道');
            });
          } else {
            // 轨道已结束，需要获取新流
            needsNewStream = true;
          }
        } else {
          // 没有音频流，需要获取新流
          needsNewStream = true;
        }
        
        if (needsNewStream) {
          // 获取新的音频流（这里会请求麦克风权限）
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioStreamRef.current = audioStream;
          console.log('已获取新的音频流');
          
          // 确保新获取的音频轨道已启用
          const newTracks = audioStream.getAudioTracks();
          newTracks.forEach(track => {
            if (track.readyState === 'live') {
              track.enabled = true;
              console.log('已启用新音频轨道:', track.id);
            }
          });
        }
        
        // 确保所有音频轨道都已启用（无论是新流还是旧流）
        if (audioStream) {
          const allTracks = audioStream.getAudioTracks();
          allTracks.forEach(track => {
            if (track.readyState === 'live' && !track.enabled) {
              track.enabled = true;
              console.log('已启用音频轨道:', track.id);
            }
          });
        }
        
        // 不要立即设置 isMicOn = true，等待语音识别成功启动后再设置
        console.log('准备启动语音识别...');
        
        // 获取当前用户信息
        const currentUser = roomState?.users?.find(u => u.userId === userInfo?.userId);
        const userLabel = currentUser?.label || userInfo?.label || '?';
        
        // 无论转录功能是否已初始化，都尝试更新音频流
        // 使用浏览器原生 Web Speech API，直接开始识别
        // 每次打开麦克风时都重新创建 SpeechRecognition 实例，确保状态一致
        if (audioStream) {
          // 准备重新创建识别器实例
          // 更新转录功能，传入音频流（会强制重新创建实例）
          const initSuccess = initAutoTranscription(({ liveText, finalLines, error, status }) => {
            if (error) {
              console.error('[转录] ❌ 转录错误:', error);
              // 转录失败，不设置 isMicOn
              return;
            }
            
            if (status === 'started') {
              // 转录已开始
              setIsTranscribing(true);
              // 只有在转录成功启动时才设置 isMicOn = true
              setIsMicOn(true);
              console.log('✅ 麦克风已开启（语音识别成功启动）');
              return;
            }
            setLivePartialText(liveText);
            // 同时更新到livePartialTexts Map中
            if (userInfo?.userId) {
              setLivePartialTexts(prev => {
                const newMap = new Map(prev);
                newMap.set(userInfo.userId, liveText);
                return newMap;
              });
            }
            // 合并新的 finalLines 到现有列表中，避免重复
            setCommittedFinalText(prev => {
              const existingIds = new Set(prev.map(item => {
                const text = typeof item === 'string' ? item : (item.text || '');
                const userId = typeof item === 'string' ? null : (item.userId || null);
                const timestamp = typeof item === 'string' ? 0 : (item.timestamp || 0);
                const timestampSec = Math.floor(timestamp / 1000);
                return `${userId || 'unknown'}:${text}:${timestampSec}`;
              }));
              
              const newItems = finalLines.map(item => {
                if (typeof item === 'string') {
                  return {
                    speaker: '?',
                    text: item,
                    userId: userInfo?.userId || null,
                    timestamp: Date.now()
                  };
                }
                return {
                  speaker: item.speaker || '?',
                  text: item.text || '',
                  userId: item.userId || userInfo?.userId || null,
                  timestamp: item.timestamp || Date.now()
                };
              }).filter(item => {
                const timestampSec = Math.floor(item.timestamp / 1000);
                const key = `${item.userId || 'unknown'}:${item.text}:${timestampSec}`;
                return !existingIds.has(key);
              });
              
              return [...prev, ...newItems];
            });
            setIsTranscribing(true);
          }, {
            userId: userInfo?.userId,
            label: userLabel,
            roomId: roomId // 传递房间ID，用于服务器广播
          }, audioStream, socket); // 传入音频流和 socket 实例
          
          // 如果初始化成功，显式启动识别（确保识别器正确启动）
          if (initSuccess) {
            // 初始化成功，显式启动识别
            // 延迟一点启动，确保识别器已完全初始化
            // 保存当前的 isMicOn 状态，用于检查用户是否在延迟期间关闭了麦克风
            const micStateBeforeDelay = isMicOn;
            setTimeout(() => {
              // 检查用户是否在延迟期间关闭了麦克风
              if (micStateBeforeDelay !== isMicOn && !isMicOn) {
                // 延迟期间用户关闭了麦克风，取消启动
                return;
              }
              
              // 再次检查音频流是否仍然有效
              if (!audioStream || !audioStreamRef.current) {
                console.warn('[转录] ⚠️ 音频流已失效，取消启动');
                return;
              }
              
              // 检查音频轨道是否仍然启用
              const audioTracks = audioStream.getAudioTracks();
              const hasEnabledTrack = audioTracks.some(track => track.enabled && track.readyState === 'live');
              if (!hasEnabledTrack) {
                console.warn('[转录] ⚠️ 音频轨道已禁用或结束，取消启动');
                return;
              }
              
              const startResult = startTranscription(audioStream);
              if (startResult) {
                // 识别已显式启动
                // 只有在识别成功启动时才设置 isMicOn = true
                // 再次检查状态，确保用户没有在启动过程中关闭麦克风
                if (micStateBeforeDelay === isMicOn) {
                  setIsMicOn(true);
                  console.log('✅ 麦克风已开启（识别启动成功）');
                } else {
                  // 启动成功但用户已关闭麦克风，不设置 isMicOn
                }
              } else {
                console.warn('[转录] ⚠️ 识别启动失败，麦克风按钮颜色不变');
                // 启动失败，不设置 isMicOn，保持按钮颜色不变
              }
            }, 100);
          } else {
            console.warn('[转录] ⚠️ 初始化失败，麦克风按钮颜色不变');
            // 初始化失败，不设置 isMicOn
          }
          
          // 确保音频轨道已启用，并添加结束事件监听
          const audioTracks = audioStream.getAudioTracks();
          audioTracks.forEach(track => {
            track.enabled = true;
            console.log('音频轨道状态:', {
              enabled: track.enabled,
              readyState: track.readyState,
              muted: track.muted
            });
            
            // 监听音频轨道结束事件（当轨道意外结束时，自动关闭麦克风）
            const handleAudioTrackEnded = () => {
              console.warn('========== 音频轨道意外结束 ==========');
              console.warn('轨道ID:', track.id);
              console.warn('轨道状态:', track.readyState);
              console.warn('轨道标签:', track.label);
              console.warn('自动关闭麦克风状态');
              console.warn('====================================');
              // 更新麦克风状态
              setIsMicOn(false);
              // 移除事件监听器
              track.removeEventListener('ended', handleAudioTrackEnded);
            };
            
            // 如果轨道已经结束，立即关闭麦克风
            if (track.readyState === 'ended') {
              console.warn('========== 音频轨道已结束 ==========');
              console.warn('轨道ID:', track.id);
              console.warn('立即关闭麦克风');
              console.warn('==================================');
              setIsMicOn(false);
            } else {
              // 添加结束事件监听器
              track.addEventListener('ended', handleAudioTrackEnded);
              console.log('已添加音频轨道结束事件监听器，轨道ID:', track.id);
            }
          });
          
          // 合并到现有的流中（如果有摄像头流）
          if (cameraStreamRef.current) {
            // 移除旧的音频轨道（如果有）
            const oldAudioTracks = cameraStreamRef.current.getAudioTracks();
            oldAudioTracks.forEach(track => {
              cameraStreamRef.current.removeTrack(track);
              track.stop(); // 停止旧轨道
            });
            
            // 添加新的音频轨道
            const audioTrack = audioStream.getAudioTracks()[0];
            if (audioTrack) {
              cameraStreamRef.current.addTrack(audioTrack);
              console.log('已将音频轨道添加到摄像头流');
            }
          } else {
            // 如果没有摄像头流，创建一个只包含音频的流
            cameraStreamRef.current = audioStream;
            console.log('创建了仅音频流');
          }
          
          // 更新 WebRTC 流
          if (webrtcManagerRef.current && cameraStreamRef.current) {
            const allAudioTracks = cameraStreamRef.current.getAudioTracks();
            console.log('更新 WebRTC 流 - 音频轨道数量:', allAudioTracks.length);
            allAudioTracks.forEach(track => {
              console.log('音频轨道详情:', {
                enabled: track.enabled,
                readyState: track.readyState,
                muted: track.muted
              });
              // 确保音频轨道已启用
              if (!track.enabled) {
                track.enabled = true;
              }
            });
            webrtcManagerRef.current.setLocalStream(cameraStreamRef.current);
            console.log('已更新 WebRTC 流（包含音频）');
          }
        }
      } catch (err) {
        console.error('无法访问麦克风:', err);
        alert('无法访问麦克风。请检查麦克风权限设置。\n\n错误: ' + err.message);
        setIsMicOn(false);
      }
    }
  };

  // 处理发言（保留原有功能，用于计分）
  const handleSpeak = () => {
    handleAction('SPEAK');
    // 如果麦克风未开启，自动开启
    if (!isMicOn) {
      handleToggleMic();
    }
  };

  // 检查浏览器是否支持摄像头访问
  useEffect(() => {
    const checkCameraSupport = async () => {
      console.log('检查摄像头支持情况...');
      console.log('navigator.mediaDevices:', !!navigator.mediaDevices);
      console.log('navigator.mediaDevices.getUserMedia:', !!navigator.mediaDevices?.getUserMedia);
      console.log('window.location.protocol:', window.location.protocol);
      console.log('window.location.hostname:', window.location.hostname);
      
      // 检查是否在安全上下文中（HTTPS 或 localhost）
      const isSecureContext = window.isSecureContext || 
                             window.location.protocol === 'https:' ||
                             window.location.hostname === 'localhost' ||
                             window.location.hostname === '127.0.0.1';
      console.log('安全上下文:', isSecureContext);
      
      if (!isSecureContext && window.location.protocol !== 'https:') {
        const warningMsg = `⚠️ 警告：不在安全上下文中，浏览器可能不允许访问摄像头
        
当前访问方式：${window.location.protocol}//${window.location.hostname}:${window.location.port}

解决方案：
1. 使用 HTTPS 访问（推荐）
   - 如果使用 ngrok，请使用 HTTPS URL
   - 例如：https://xxxx.ngrok-free.app

2. 使用 localhost 访问（本地测试）
   - 访问：http://localhost:4100
   - localhost 被视为安全上下文

3. 配置浏览器允许不安全上下文（不推荐）
   - Chrome: 启动时添加参数 --unsafely-treat-insecure-origin-as-secure=http://172.26.0.232:4100
   - 仅用于开发测试，不建议生产环境使用`;
        console.warn(warningMsg);
        
        // 如果 mediaDevices 不存在，显示更明显的提示
        if (!navigator.mediaDevices) {
          console.error('❌ navigator.mediaDevices 不可用！');
          console.error('原因：通过 HTTP 访问非 localhost 地址时，浏览器出于安全考虑禁用了摄像头 API');
          console.error('请使用 HTTPS 或 localhost 访问');
        }
      }
      
      // 尝试枚举设备（不需要权限）
      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices.filter(device => device.kind === 'videoinput');
          console.log('检测到的视频设备数量:', videoDevices.length);
          videoDevices.forEach((device, index) => {
            console.log(`视频设备 ${index + 1}:`, {
              deviceId: device.deviceId.substring(0, 20) + '...',
              label: device.label || '未命名设备',
              kind: device.kind
            });
          });
          
          if (videoDevices.length === 0) {
            console.warn('未检测到任何视频输入设备！');
          }
        } catch (err) {
          console.error('枚举设备失败:', err);
        }
      } else {
        console.warn('浏览器不支持 mediaDevices API，无法枚举设备');
      }
    };
    
    checkCameraSupport();
  }, []);

  // 处理摄像头开关
  const handleToggleCamera = async () => {
    if (isCameraOn) {
      // 关闭摄像头
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(track => track.stop());
        cameraStreamRef.current = null;
      }
      if (webrtcManagerRef.current) {
        webrtcManagerRef.current.removeLocalStream();
      }
      setIsCameraOn(false);
      // 注意：不关闭麦克风，保持独立
    } else {
      // 打开摄像头
      try {
        // 检查浏览器支持
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          // 检查是否是因为非安全上下文
          const isSecureContext = window.isSecureContext || 
                                 window.location.protocol === 'https:' ||
                                 window.location.hostname === 'localhost' ||
                                 window.location.hostname === '127.0.0.1';
          
          if (!isSecureContext) {
            const errorMsg = `❌ 无法访问摄像头：浏览器安全限制

当前访问方式：${window.location.protocol}//${window.location.hostname}:${window.location.port}

🔒 现代浏览器要求 HTTPS 或 localhost 才能访问摄像头

✅ 解决方案：

方案 1：使用 HTTPS（推荐，用于远程访问）
  - 如果使用 ngrok，请使用 HTTPS URL
  - 例如：https://xxxx.ngrok-free.app?server=https://yyyy.ngrok-free.app

方案 2：使用 localhost（推荐，用于本地测试）
  - 访问：http://localhost:4100
  - localhost 被视为安全上下文，可以使用 HTTP

方案 3：配置浏览器（仅开发测试，不推荐）
  - Chrome: 关闭浏览器，然后用以下命令启动：
    chrome.exe --unsafely-treat-insecure-origin-as-secure=http://172.26.0.232:4100
  - 注意：这仅用于开发，不建议生产环境使用`;
            
            console.error(errorMsg);
            alert(errorMsg);
            return;
          }
          
          // 尝试使用旧版 API 作为降级方案（仅当在安全上下文中但 API 不存在时）
          const getUserMedia = navigator.getUserMedia ||
                               navigator.webkitGetUserMedia ||
                               navigator.mozGetUserMedia ||
                               navigator.msGetUserMedia;
          
          if (!getUserMedia) {
            throw new Error('浏览器不支持摄像头访问 API。请使用现代浏览器（Chrome、Edge、Firefox）。');
          }
          
          // 使用旧版 API（需要 Promise 包装）
          const stream = await new Promise((resolve, reject) => {
            getUserMedia.call(
              navigator,
              { video: true, audio: false },
              resolve,
              reject
            );
          });
          
          // 继续处理流...
          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack) {
            const settings = videoTrack.getSettings();
            console.log('视频轨道设置:', settings);
          }
          console.log('摄像头流获取成功（使用降级 API）', stream);
          cameraStreamRef.current = stream;
          setIsCameraOn(true);
          
          setTimeout(() => {
            if (webrtcManagerRef.current && cameraStreamRef.current) {
              const currentTracks = cameraStreamRef.current.getVideoTracks();
              if (currentTracks.length > 0 && currentTracks[0].readyState === 'live') {
                webrtcManagerRef.current.setLocalStream(cameraStreamRef.current);
                if (roomState?.users) {
                  const currentUsers = Array.isArray(roomState.users) ? roomState.users : [];
                  currentUsers.forEach(user => {
                    if (user.userId !== userInfo.userId) {
                      webrtcManagerRef.current.connectToUser(user.userId, user.userId);
                    }
                  });
                }
              }
            }
          }, 200);
          return;
        }
        
        // 再次检查，确保 mediaDevices 存在（双重保险）
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('浏览器不支持摄像头访问 API。可能原因：\n1. 浏览器版本过旧\n2. 页面不是通过 HTTPS 访问（某些浏览器要求）\n3. 浏览器不支持 WebRTC API\n\n请使用 Chrome、Edge 或 Firefox 浏览器，并确保通过 HTTPS 或 localhost 访问。');
        }
        
        // 使用标准 API（只获取视频，不获取音频）
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
            facingMode: 'user',
            aspectRatio: { ideal: 16/9 }
          },
          audio: false
        });
        
        // 检查视频轨道的实际约束
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          const settings = videoTrack.getSettings();
          console.log('视频轨道设置:', settings);
          const capabilities = videoTrack.getCapabilities();
          console.log('视频轨道能力:', capabilities);
        }
        console.log('摄像头流获取成功', stream);
        const videoTracks = stream.getVideoTracks();
        console.log('视频轨道:', videoTracks);
        
        // 检查轨道状态
        videoTracks.forEach(track => {
          console.log('轨道初始状态:', {
            enabled: track.enabled,
            readyState: track.readyState,
            label: track.label
          });
          
          // 监听轨道结束事件
          track.addEventListener('ended', () => {
            console.error('视频轨道意外结束！');
            // 轨道结束后，关闭摄像头状态
            setIsCameraOn(false);
            if (cameraStreamRef.current) {
              // 保留音频轨道（如果有）
              const audioTracks = cameraStreamRef.current.getAudioTracks();
              if (audioTracks.length > 0) {
                cameraStreamRef.current = new MediaStream(audioTracks);
              } else {
                cameraStreamRef.current = null;
              }
            }
          });
        });
        
        // 创建混合流：视频 + 音频（如果麦克风已开启）
        const mixedStream = new MediaStream(videoTracks);
        if (audioStreamRef.current) {
          audioStreamRef.current.getAudioTracks().forEach(track => {
            mixedStream.addTrack(track);
          });
        }
        cameraStreamRef.current = mixedStream;
        setIsCameraOn(true);
        
        // 延迟设置本地流到 WebRTC Manager，确保流稳定
        setTimeout(() => {
          if (webrtcManagerRef.current && cameraStreamRef.current) {
            // 再次检查轨道状态
            const currentTracks = cameraStreamRef.current.getVideoTracks();
            if (currentTracks.length > 0 && currentTracks[0].readyState === 'live') {
              webrtcManagerRef.current.setLocalStream(cameraStreamRef.current);
              
              // 连接到房间内所有其他用户
              // 在当前的实现中，userId 就是 socketId
              if (roomState?.users) {
                const currentUsers = Array.isArray(roomState.users) ? roomState.users : [];
                console.log('摄像头已开启，连接到所有其他用户:', currentUsers.map(u => u.userId));
                currentUsers.forEach(user => {
                  if (user.userId !== userInfo.userId) {
                    console.log('连接到用户:', user.userId);
                    webrtcManagerRef.current.connectToUser(user.userId, user.userId);
                  }
                });
              } else {
                console.log('房间状态未就绪，等待连接其他用户');
              }
            } else {
              console.error('视频轨道状态异常，无法设置到 WebRTC Manager');
            }
          }
        }, 200);
      } catch (err) {
        console.error('无法访问摄像头:', err);
        console.error('错误详情:', {
          name: err.name,
          message: err.message,
          constraint: err.constraint,
          stack: err.stack
        });
        
        // 根据不同的错误类型提供更详细的提示
        let errorMessage = '无法访问摄像头。';
        
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          errorMessage = '摄像头权限被拒绝。\n\n请：\n1. 点击浏览器地址栏左侧的锁图标\n2. 允许摄像头权限\n3. 刷新页面后重试';
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          errorMessage = '未找到摄像头设备。\n\n请检查：\n1. 摄像头是否正确连接\n2. 摄像头是否被其他应用占用\n3. 设备管理器中摄像头是否正常工作';
        } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
          errorMessage = '摄像头无法读取。\n\n可能原因：\n1. 摄像头正被其他应用使用\n2. 摄像头驱动问题\n3. 请关闭其他使用摄像头的应用后重试';
        } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
          errorMessage = '摄像头不支持请求的设置。\n\n将尝试使用默认设置...';
          // 尝试使用更简单的约束
          try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
              throw new Error('mediaDevices API 不可用');
            }
            const simpleStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: true
            });
            console.log('使用简化约束成功获取摄像头流');
            // 只保留视频轨道
            const videoOnlyStream = new MediaStream(simpleStream.getVideoTracks());
            if (audioStreamRef.current) {
              // 如果有独立的音频流，合并进去
              audioStreamRef.current.getAudioTracks().forEach(track => {
                videoOnlyStream.addTrack(track);
              });
            }
            cameraStreamRef.current = videoOnlyStream;
            setIsCameraOn(true);
            if (webrtcManagerRef.current) {
              webrtcManagerRef.current.setLocalStream(mixedStream);
            }
            cameraStreamRef.current = mixedStream;
            return; // 成功获取，直接返回
          } catch (simpleErr) {
            console.error('使用简化约束也失败:', simpleErr);
            errorMessage = '无法访问摄像头，即使使用简化设置也失败。';
          }
        } else if (err.name === 'SecurityError') {
          const currentUrl = `${window.location.protocol}//${window.location.hostname}${window.location.port ? ':' + window.location.port : ''}`;
          errorMessage = `❌ 安全错误：无法访问摄像头

当前访问方式：${currentUrl}

🔒 现代浏览器要求 HTTPS 或 localhost 才能访问摄像头

✅ 解决方案：

方案 1：使用 HTTPS（推荐，用于远程访问）
  - 如果使用 ngrok，请使用 HTTPS URL
  - 例如：https://xxxx.ngrok-free.app?server=https://yyyy.ngrok-free.app

方案 2：使用 localhost（推荐，用于本地测试）
  - 访问：http://localhost:4100
  - localhost 被视为安全上下文，可以使用 HTTP

方案 3：配置浏览器（仅开发测试，不推荐）
  - Chrome: 关闭浏览器，然后用以下命令启动：
    chrome.exe --unsafely-treat-insecure-origin-as-secure=${currentUrl}
  - 注意：这仅用于开发，不建议生产环境使用`;
        } else if (err.name === 'TypeError') {
          const currentUrl = `${window.location.protocol}//${window.location.hostname}${window.location.port ? ':' + window.location.port : ''}`;
          const isSecureContext = window.isSecureContext || 
                                 window.location.protocol === 'https:' ||
                                 window.location.hostname === 'localhost' ||
                                 window.location.hostname === '127.0.0.1';
          
          if (!isSecureContext) {
            errorMessage = `❌ 浏览器不支持摄像头访问：安全限制

当前访问方式：${currentUrl}

🔒 现代浏览器要求 HTTPS 或 localhost 才能访问摄像头

✅ 解决方案：

方案 1：使用 HTTPS（推荐，用于远程访问）
  - 如果使用 ngrok，请使用 HTTPS URL
  - 例如：https://xxxx.ngrok-free.app?server=https://yyyy.ngrok-free.app

方案 2：使用 localhost（推荐，用于本地测试）
  - 访问：http://localhost:4100
  - localhost 被视为安全上下文，可以使用 HTTP`;
          } else {
            errorMessage = '浏览器不支持摄像头访问。\n\n请：\n1. 使用现代浏览器（Chrome、Edge、Firefox）\n2. 更新浏览器到最新版本\n3. 检查浏览器是否支持 getUserMedia API';
          }
        }
        
        // 使用更友好的提示方式
        console.error('摄像头访问错误:', errorMessage);
        alert(errorMessage);
        
        // 检查浏览器支持
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          console.error('浏览器不支持 getUserMedia API');
          const currentUrl = `${window.location.protocol}//${window.location.hostname}${window.location.port ? ':' + window.location.port : ''}`;
          const isSecureContext = window.isSecureContext || 
                                 window.location.protocol === 'https:' ||
                                 window.location.hostname === 'localhost' ||
                                 window.location.hostname === '127.0.0.1';
          
          if (!isSecureContext) {
            alert(`❌ 浏览器不支持摄像头访问：安全限制\n\n当前访问方式：${currentUrl}\n\n请使用 HTTPS 或 localhost 访问`);
          } else {
            alert('您的浏览器不支持摄像头访问。请使用 Chrome、Edge 或 Firefox 浏览器。');
          }
        }
      }
    }
  };

  // 处理屏幕分享切换
  const handleToggleScreenShare = async () => {
    if (isSharingScreen) {
      // 停止屏幕分享
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
        screenStreamRef.current = null;
      }
      setIsSharingScreen(false);
      console.log('屏幕分享已停止');
    } else {
      // 开始屏幕分享
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          alert('您的浏览器不支持屏幕分享功能。请使用 Chrome、Edge 或 Firefox 浏览器。');
          return;
        }

        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            cursor: 'always',
            displaySurface: 'monitor'
          },
          audio: false
        });

        screenStreamRef.current = screenStream;
        setIsSharingScreen(true);
        console.log('屏幕分享已开始');

        // 监听屏幕分享结束事件（用户点击浏览器停止按钮）
        screenStream.getVideoTracks()[0].addEventListener('ended', () => {
          if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
          }
          setIsSharingScreen(false);
          console.log('屏幕分享已结束（用户停止）');
        });
      } catch (err) {
        console.error('无法访问屏幕分享:', err);
        if (err.name === 'NotAllowedError') {
          alert('屏幕分享权限被拒绝。请允许屏幕分享权限后重试。');
        } else if (err.name === 'NotFoundError') {
          alert('未找到可分享的屏幕。');
        } else {
          alert('无法开始屏幕分享: ' + err.message);
        }
      }
    }
  };

  // 清理摄像头流和 WebRTC 连接
  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (webrtcManagerRef.current) {
        webrtcManagerRef.current.cleanup();
      }
    };
  }, []);

  // 处理举手
  const handleRaiseHand = () => {
    // 管理员模式下，举手按钮为用户A触发举手效果
    if (isAdminMode) {
      if (!roomState) {
        console.error('无法执行操作: 缺少房间状态');
        return;
      }
      // 找到用户A
      const userA = roomState.users.find(u => u.label === 'A' || u.userId === 'A');
      if (userA) {
        const targetId = userA.userId || userA.label || 'A';
        handleAdminActionForUser(targetId, 'RAISE_HAND');
      } else {
        console.warn('管理员模式：未找到用户A，无法触发举手');
      }
    } else {
      // 非管理员模式：正常处理
      handleAction('RAISE_HAND');
      setIsRaiseActive(!isRaiseActive); // 切换举手状态
    }
  };

  // 处理反应
  const handleReaction = (reaction) => {
    // 管理员模式下，反应映射到用户A
    if (isAdminMode) {
      if (!roomState) {
        console.error('无法执行操作: 缺少房间状态');
        return;
      }
      // 找到用户A
      const userA = roomState.users.find(u => u.label === 'A' || u.userId === 'A');
      if (userA) {
        const targetId = userA.userId || userA.label || 'A';
        handleAdminActionForUser(targetId, 'REACTION', { reaction });
      } else {
        console.warn('管理员模式：未找到用户A，无法发送反应');
      }
    } else {
      // 非管理员模式：正常处理
      handleAction('REACTION', { reaction });
    }
  };

  // 处理笔记更新（编辑时，不计分，只同步）
  const handleUpdateNote = (noteText) => {
    // 先更新本地状态（乐观更新）
    setNotes(noteText);
    // 编辑时只同步到服务器，不计分
    // 通过socket直接发送笔记更新，不通过userAction（不计分）
    if (socket.connected && roomId) {
      socket.emit('updateNoteOnly', { roomId, note: noteText });
    }
  };

  // 处理笔记保存（保存时，计分）
  const handleSaveNote = (noteText) => {
    // 更新本地状态
    setNotes(noteText);
    // 保存时通过userAction发送，会计分
    handleAction('UPDATE_NOTE', { note: noteText });
  };

  // 处理笔记面板显示/隐藏
  const handleToggleNotesPanel = () => {
    if (showTranscriptionPanel) {
      // 如果transcription面板打开，先关闭它，然后打开notes面板
      setShowTranscriptionPanel(false);
      setShowNotesPanel(true);
    } else {
      // 如果transcription面板未打开，正常切换notes面板
      setShowNotesPanel(!showNotesPanel);
    }
    // activeButton会根据showNotesPanel和showTranscriptionPanel自动计算
  };

  // 处理句式起始语选择
  const handleStarterSelect = (starter) => {
    setMessageInput(starter);
    // 聚焦到输入框
    setTimeout(() => {
      const input = document.querySelector('.message-input');
      if (input) {
        input.focus();
        // 将光标移动到文本末尾
        const length = starter.length;
        input.setSelectionRange(length, length);
      }
    }, 100);
  };

  // 管理员为特定用户发送操作
  const handleAdminActionForUser = (targetUserId, type, payload = {}) => {
    if (!isAdminMode) {
      console.warn('只有管理员模式才能为其他用户发送操作');
      return;
    }

    if (!roomState) {
      console.error('无法执行操作: 缺少房间状态');
      return;
    }

    console.log('handleAdminActionForUser 被调用', { targetUserId, type, payload, roomStateUsers: roomState.users });

    const updatedUsers = [...roomState.users];
    // 优先匹配 userId，然后匹配 label
    const targetUserIndex = updatedUsers.findIndex(u => 
      u.userId === targetUserId || 
      u.label === targetUserId ||
      (targetUserId === 'A' && u.label === 'A')
    );
    
    if (targetUserIndex < 0) {
      console.error(`未找到用户: ${targetUserId}`, { 
        availableUsers: updatedUsers.map(u => ({ userId: u.userId, label: u.label }))
      });
      return;
    }

    const targetUser = updatedUsers[targetUserIndex];
    console.log('找到目标用户', { targetUser, targetUserIndex, currentIsRaisingHand: targetUser.isRaisingHand });
    let scoreChange = 0;

    // 根据不同的行为类型更新目标用户的状态
    switch (type) {
      case 'PIN_NOTE':
        scoreChange = 2;
        if (payload.note) {
          const pinNotes = targetUser.pinNotes || [];
          updatedUsers[targetUserIndex] = {
            ...targetUser,
            pinNotes: [...pinNotes, { note: payload.note, timestamp: new Date().toISOString() }]
          };
        }
        break;
      case 'RAISE_HAND':
        // 切换举手状态
        const newIsRaisingHand = !targetUser.isRaisingHand;
        console.log('切换举手状态', { 
          userId: targetUser.userId, 
          label: targetUser.label,
          oldState: targetUser.isRaisingHand, 
          newState: newIsRaisingHand 
        });
        updatedUsers[targetUserIndex] = {
          ...targetUser,
          isRaisingHand: newIsRaisingHand
        };
        break;
      case 'REACTION':
        // 设置反应
        if (payload.reaction) {
          updatedUsers[targetUserIndex] = {
            ...targetUser,
            lastReaction: {
              reaction: payload.reaction,
              timestamp: new Date().toISOString()
            }
          };
        }
        break;
      default:
        console.log('管理员模式：未处理的行为类型:', type);
        return;
    }

    // 更新参与度分数（仅对 PIN_NOTE）
    if (scoreChange > 0) {
      updatedUsers[targetUserIndex] = {
        ...updatedUsers[targetUserIndex],
        participationScore: (updatedUsers[targetUserIndex].participationScore || 0) + scoreChange
      };
    }

    // 更新房间状态
    setRoomState(prev => ({ ...prev, users: updatedUsers }));

    // 重新计算 Gini 系数
    const totalScore = updatedUsers.reduce((sum, u) => sum + (u.participationScore || 0), 0);
    const gini = calculateGini(updatedUsers);
    setGiniCoefficient(gini);
  };

  // 处理 Chat 按钮点击：如果 Notes 或 Transcription 面板打开，则关闭它们
  const handleChatClick = () => {
    if (showNotesPanel) {
      setShowNotesPanel(false);
    }
    if (showTranscriptionPanel) {
      setShowTranscriptionPanel(false);
    }
    // activeButton会根据showNotesPanel和showTranscriptionPanel自动计算为'chat'
  };

  // 旧的转录服务初始化代码已移除，现在使用自动转录模块（client/src/utils/transcription.js）

  // 处理转录开关（现在只用于切换面板显示）
  const handleToggleTranscription = () => {
    // 只切换面板显示，不影响后台转录
    setShowTranscriptionPanel(!showTranscriptionPanel);
  };

  // 处理转录面板显示/隐藏（同handleToggleTranscription）
  const handleToggleTranscriptionPanel = () => {
    setShowTranscriptionPanel(!showTranscriptionPanel);
    // activeButton会根据showTranscriptionPanel自动计算
  };

  // 处理离开房间
  const handleLeaveRoom = () => {
    // 清除管理员模式标记
    if (isAdminMode) {
      localStorage.removeItem('adminMode');
    }
    
    // 先通知服务器从房间中移除用户（非管理员模式）
    if (!isAdminMode && socket.connected && roomId) {
      socket.emit('leaveRoom', { roomId });
    }
    
    // 清理本地资源
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(track => track.stop());
      audioStreamRef.current = null;
    }
    if (webrtcManagerRef.current) {
      webrtcManagerRef.current.cleanup();
    }
    // 停止转录
    stopTranscription();
    setIsTranscribing(false);
    
    // 调用原始的 onLeave 回调
    onLeave();
  };

  // 确定当前激活的按钮（用于显示紫色指示线）
  // 注意：chat 和 notes 是互斥的，但 raise 是独立的
  const activeButton = showTranscriptionPanel ? 'transcription' : (showNotesPanel ? 'notes' : 'chat');

  // 计算 Gini 系数的辅助函数
  const calculateGini = (users) => {
    if (!users || users.length === 0) return 0;
    const scores = users.map(u => u.participationScore || 0);
    const totalScore = scores.reduce((sum, score) => sum + score, 0);
    if (totalScore === 0) return 0;
    if (scores.length === 1) return 1;
    const sortedScores = [...scores].sort((a, b) => a - b);
    const n = sortedScores.length;
    let sumIY = 0;
    for (let i = 0; i < n; i++) {
      sumIY += (i + 1) * sortedScores[i];
    }
    const gini = (2 * sumIY) / (n * totalScore) - (n + 1) / n;
    return Math.max(0, Math.min(1, gini));
  };

  // 管理员模式：根据初始用户数量创建默认成员
  useEffect(() => {
    if (isAdminMode && (!roomState || roomState.users.length === 0)) {
      const labels = ['A', 'B', 'C', 'D'];
      const userCount = Math.max(3, Math.min(4, initialAdminUserCount)); // 确保在3-4范围内
      const adminUsers = [];
      
      // 根据用户数量创建用户
      for (let i = 0; i < userCount; i++) {
        const label = labels[i];
        const score = 10 - i * 3; // A=10, B=7, C=4, D=1
        adminUsers.push({
          userId: `admin-user-${label}`,
          label: label,
          participationScore: Math.max(1, score),
          pinNotes: [],
          lastReaction: null,
          isRaisingHand: false
        });
      }
      
      const adminRoomState = {
        roomId: roomId || 'admin-room',
        users: adminUsers,
        messages: [],
        notes: '',
        createdAt: new Date().toISOString(),
        maxUsers: userCount // 使用初始用户数量作为最大用户数
      };
      
      setRoomState(adminRoomState);
      
      // 计算初始 Gini 系数
      const gini = calculateGini(adminUsers);
      setGiniCoefficient(gini);
    }
  }, [isAdminMode, roomId, initialAdminUserCount]);

  // 同步 isAdminMode 到 ref，以便在事件监听器中使用最新值
  useEffect(() => {
    isAdminModeRef.current = isAdminMode;
  }, [isAdminMode]);

  // 如果从 Home 页面传入管理员模式，自动初始化
  useEffect(() => {
    if (initialAdminMode && !isAdminMode) {
      setIsAdminMode(true);
    }
  }, [initialAdminMode]);

  // 管理员控制面板回调函数
  const handleTriggerTeamPromptLevel1 = () => {
    const message = TEAM_PROMPT_LEVEL_1[Math.floor(Math.random() * TEAM_PROMPT_LEVEL_1.length)];
    setTeamPrompt({ level: 1, message });
  };

  const handleTriggerTeamPromptLevel2 = () => {
    const message = TEAM_PROMPT_LEVEL_2[Math.floor(Math.random() * TEAM_PROMPT_LEVEL_2.length)];
    setTeamPrompt({ level: 2, message });
  };

  const handleTriggerIndividualPrompt = () => {
    if (!userInfo?.userId) {
      alert('请先设置当前用户');
      return;
    }
    // 轮流显示三种prompt
    const promptIndex = currentIndividualPromptIndex;
    const message = INDIVIDUAL_FUNCTIONAL_PROMPTS[promptIndex];
    setIndividualPrompt({ type: 'functional', message, index: promptIndex });
    // 使用映射函数将提示索引映射到虚线框索引
    const highlightIndex = mapPromptIndexToHighlightIndex(promptIndex);
    setHighlightPromptIndex(highlightIndex);
    
    // 更新索引，下次点击时显示下一个prompt（循环）
    setCurrentIndividualPromptIndex((prevIndex) => (prevIndex + 1) % INDIVIDUAL_FUNCTIONAL_PROMPTS.length);
    
    setTimeout(() => {
      setHighlightPromptIndex(null);
    }, 6000);
  };

  const handleTriggerSentenceStarter = () => {
    setShowSentenceStarterBar(true);
  };

  const handleSetGiniCoefficient = (gini) => {
    adminGiniRef.current = gini;
    setGiniCoefficient(gini);
  };

  const handleSetUserParticipation = (userId, score) => {
    if (!roomState) return;
    
    const updatedUsers = roomState.users.map(user => {
      if (user.userId === userId || user.label === userId) {
        return { ...user, participationScore: parseFloat(score) || 0 };
      }
      return user;
    });
    
    setRoomState({ ...roomState, users: updatedUsers });
    
    // 重新计算 Gini 系数
    const gini = calculateGini(updatedUsers);
    setGiniCoefficient(gini);
    adminGiniRef.current = null; // 清除手动设置的 Gini，使用计算值
  };

  // 处理设置房间最大用户数
  const handleSetMaxUsers = (maxUsers) => {
    // 验证范围
    if (maxUsers < 2 || maxUsers > 4) {
      console.warn('最大用户数必须在 2-4 之间');
      alert('最大用户数必须在 2-4 之间');
      return;
    }

    // 管理员模式：直接更新本地状态，并移除多余用户
    if (isAdminMode) {
      if (roomState) {
        const labels = ['A', 'B', 'C', 'D'];
        const labelsToKeep = labels.slice(0, maxUsers); // 保留的标签（A、B 或 A、B、C）
        
        // 过滤用户，只保留前 maxUsers 个标签的用户
        const filteredUsers = roomState.users.filter(user => 
          labelsToKeep.includes(user.label)
        );
        
        const updatedRoomState = {
          ...roomState,
          users: filteredUsers,
          maxUsers: maxUsers
        };
        
        setRoomState(updatedRoomState);
        console.log('管理员模式：设置最大用户数为', maxUsers, '，移除后的用户数:', filteredUsers.length);
      }
      return;
    }

    // 非管理员模式：发送到服务器（服务器会自动移除多余用户）
    if (!roomId) {
      console.warn('无法设置最大用户数: 缺少 roomId');
      alert('无法设置：缺少房间ID');
      return;
    }

    socket.emit('adminSetMaxUsers', { roomId, maxUsers });
  };

  // 管理员模式下，使用手动设置的 Gini 系数
  const displayGiniCoefficient = isAdminMode && adminGiniRef.current !== null 
    ? adminGiniRef.current 
    : giniCoefficient;


  if (!roomState) {
    return <div className="loading">Loading...</div>;
  }

  // 确保 users 是数组
  // 管理员模式下，如果没有当前用户，设置为第一个成员
  let users = Array.isArray(roomState.users) ? roomState.users : [];
  if (isAdminMode && users.length > 0 && !userInfo?.userId) {
    // 在管理员模式下，如果没有 userInfo，创建一个临时的
    const tempUserInfo = { userId: users[0].userId, label: users[0].label };
    if (!userInfo) {
      userInfo = tempUserInfo;
    }
  }
  
  // console.log('RoomPage render - users:', users.length, users.map(u => ({ userId: u?.userId, label: u?.label })));

  const currentUser = users.find(u => u.userId === userInfo?.userId) || (isAdminMode && users.length > 0 ? users[0] : null);
  const totalScore = users.reduce((sum, u) => sum + (u.participationScore || 0), 0);


  return (
    <ZoomableContainer>
      <div className="room-page-container">
        <CameraAccessWarning />

        <RoomLayout
        roomId={roomId}
        currentUser={currentUser}
        users={users}
        giniCoefficient={displayGiniCoefficient}
        isAdminMode={isAdminMode}
        onTriggerTeamPromptLevel1={handleTriggerTeamPromptLevel1}
        onTriggerTeamPromptLevel2={handleTriggerTeamPromptLevel2}
        onTriggerIndividualPrompt={handleTriggerIndividualPrompt}
        onTriggerSentenceStarter={handleTriggerSentenceStarter}
        onSetGiniCoefficient={handleSetGiniCoefficient}
        onSetUserParticipation={handleSetUserParticipation}
        onAdminActionForUser={handleAdminActionForUser}
        totalScore={totalScore}
        messages={messages}
        elapsedSeconds={elapsedSeconds}
        messageInput={messageInput}
        onMessageInputChange={setMessageInput}
        onSendMessage={handleSendMessage}
        onPinNote={handlePinNote}
        onUnpinNote={handleUnpinNote}
        onSpeak={handleSpeak}
        onRaiseHand={handleRaiseHand}
        onReaction={handleReaction}
        onLeave={handleLeaveRoom}
        isCameraOn={isCameraOn}
        onToggleCamera={handleToggleCamera}
        isMicOn={isMicOn}
        onToggleMic={handleToggleMic}
        cameraStream={cameraStreamRef.current}
        screenStream={screenStreamRef.current}
        isSharingScreen={isSharingScreen}
        onToggleScreenShare={handleToggleScreenShare}
        remoteStreams={remoteStreams}
        notes={notes}
        showNotesPanel={showNotesPanel}
        onUpdateNote={handleUpdateNote}
        onSaveNote={handleSaveNote}
        onToggleNotesPanel={handleToggleNotesPanel}
        onChat={handleChatClick}
        activeButton={activeButton}
        isRaiseActive={isRaiseActive}
        showSentenceStarterBar={showSentenceStarterBar}
        onSelectStarter={handleStarterSelect}
        isTranscribing={isTranscribing}
        onToggleTranscription={handleToggleTranscription}
        showTranscriptionPanel={showTranscriptionPanel}
        onToggleTranscriptionPanel={handleToggleTranscriptionPanel}
        committedFinalText={committedFinalText}
        livePartialText={livePartialText}
        livePartialTexts={livePartialTexts}
        partialSegments={partialSegments}
        transcriptionSummary={transcriptionSummary}
        highlightPromptIndex={highlightPromptIndex}
        meetingStartTime={meetingStartTime}
        teamPrompt={teamPrompt}
        onTeamPromptClose={() => setTeamPrompt(null)}
        individualPrompt={individualPrompt}
        onIndividualPromptClose={() => {
          setIndividualPrompt(null);
          setHighlightPromptIndex(null);
        }}
      />
      </div>
    </ZoomableContainer>
  );
}

export default RoomPage;

