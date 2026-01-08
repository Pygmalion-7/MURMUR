import { getLabelForUser } from './utils.js';
import { getScoreForAction } from './scoring.js';

// Store all rooms in memory
const rooms = {};

// Export function to get rooms (for inactivity checking)
export function getAllRooms() {
  return rooms;
}

// Create room
export function createRoom(roomId) {
  rooms[roomId] = {
    users: {},
    messages: [], // Room message list
    transcriptions: [], // Room transcription list (similar to messages)
    notes: '', // Shared notes
    createdAt: new Date().toISOString(),
    lastNoteUpdate: null, // Last time note was updated
    noteInactivityPromptSent: false, // Flag to prevent duplicate prompts
    maxUsers: 4 // 默认最大用户数为4
  };
  return rooms[roomId];
}

// Join room
export function joinRoom(roomId, socketId, isAdmin = false) {
  if (!rooms[roomId]) {
    return { success: false, message: 'Room does not exist' };
  }

  const room = rooms[roomId];
  
  // 确保房间有 maxUsers 字段（向后兼容）
  if (!room.maxUsers) {
    room.maxUsers = 4;
  }
  
  // 管理员模式：不占用用户位置，不检查房间是否已满
  if (isAdmin) {
    // 初始化管理员列表（如果不存在）
    if (!room.admins) {
      room.admins = {};
    }
    
    // 检查管理员是否已经加入
    if (room.admins[socketId]) {
      return { success: false, message: 'Admin is already in this room' };
    }
    
    // 添加管理员到管理员列表（不占用用户位置）
    room.admins[socketId] = {
      userId: socketId,
      label: 'Admin',
      isAdmin: true
    };
    
    console.log('Server: joinRoom - Admin added to room (does not count as user)', roomId, {
      socketId: socketId,
      roomUsersCount: Object.keys(room.users).length,
      roomAdminsCount: Object.keys(room.admins).length
    });
    
    return {
      success: true,
      userId: socketId,
      label: 'Admin',
      isAdmin: true
    };
  }
  
  // 普通用户模式：检查房间是否已满
  if (Object.keys(room.users).length >= room.maxUsers) {
    return { success: false, message: `Room is full (max ${room.maxUsers} people)` };
  }

  // Check if already joined
  if (room.users[socketId]) {
    return { success: false, message: 'You are already in this room' };
  }

  // Assign label
  const label = getLabelForUser(room);
  if (!label) {
    return { success: false, message: 'Cannot assign label' };
  }

  // Create user
  room.users[socketId] = {
    userId: socketId,
    label: label,
    participationScore: 0,
    pinNotes: [],
    lastReaction: null,
    isRaisingHand: false, // Raise hand status
    // 文字统计字段（用于计算参与分数）
    transcriptionTextLength: 0, // 语音转写文字长度总和
    chatMessageTextLength: 0,  // chat消息文字长度总和
    notesTextLength: 0,        // notes输入文字长度总和
    lastSavedNotesLength: 0     // 用户上次保存时的笔记长度（用于计算新增长度）
  };

  console.log('Server: joinRoom - User added to room', roomId, {
    socketId: socketId,
    label: label,
    roomUsersKeys: Object.keys(room.users),
    roomUsersCount: Object.keys(room.users).length,
    roomUsers: Object.values(room.users).map(u => ({ userId: u?.userId, label: u?.label }))
  });

  return {
    success: true,
    userId: socketId,
    label: label
  };
}

// Leave room
export function leaveRoom(roomId, socketId) {
  if (!rooms[roomId]) {
    return { success: false, message: 'Room does not exist' };
  }

  const room = rooms[roomId];
  
  // 检查是否是管理员
  if (room.admins && room.admins[socketId]) {
    // 从管理员列表中移除
    delete room.admins[socketId];
    console.log('Server: leaveRoom - Admin removed from room', roomId, {
      socketId: socketId,
      roomAdminsCount: Object.keys(room.admins || {}).length
    });
    return { success: true };
  }
  
  // Check if user is in room
  if (!room.users[socketId]) {
    return { success: false, message: 'User is not in room' };
  }

  // Remove user from room
  delete room.users[socketId];
  
  console.log('Server: leaveRoom - User removed from room', roomId, {
    socketId: socketId,
    roomUsersKeys: Object.keys(room.users),
    roomUsersCount: Object.keys(room.users).length,
    roomUsers: Object.values(room.users).map(u => ({ userId: u?.userId, label: u?.label }))
  });

  return { success: true };
}

// 计算用户参与分数（基于文字长度总和）
export function calculateParticipationScore(user) {
  if (!user) return 0;
  
  // 确保文字统计字段存在
  const transcriptionLength = user.transcriptionTextLength || 0;
  const chatLength = user.chatMessageTextLength || 0;
  const notesLength = user.notesTextLength || 0;
  
  // 参与分数 = 语音转写文字长度 + chat消息文字长度 + notes输入文字长度
  return transcriptionLength + chatLength + notesLength;
}

// Handle user actions
export function getUserAction(roomId, socketId, type, payload) {
  const room = rooms[roomId];
  if (!room) {
    return { success: false, message: 'Room does not exist' };
  }

  // 检查是否是管理员（管理员可以发送操作，但不影响参与度分数）
  const isAdmin = room.admins && room.admins[socketId];
  const user = room.users[socketId];
  
  // 管理员和普通用户都可以发送操作，但只有普通用户会影响参与度分数
  if (!user && !isAdmin) {
    return { success: false, message: 'User is not in room' };
  }
  
  // 如果是管理员，只允许发送消息等不影响参与度的操作
  if (isAdmin && !user) {
    // 管理员可以发送消息，但不计分
    if (type === 'SEND_MESSAGE' && payload?.message) {
      if (!room.messages) {
        room.messages = [];
      }
      const newMessage = {
        id: Date.now().toString() + '_' + socketId,
        senderId: socketId,
        senderName: 'Admin',
        text: payload.message,
        timestamp: new Date().toISOString()
      };
      room.messages.push(newMessage);
      console.log('服务器: 管理员发送消息（不计分）:', newMessage);
      return { success: true };
    }
    // 管理员的其他操作（如 REACTION、RAISE_HAND 等）不影响房间状态
    return { success: true };
  }

  // 确保用户有文字统计字段
  if (user.transcriptionTextLength === undefined) user.transcriptionTextLength = 0;
  if (user.chatMessageTextLength === undefined) user.chatMessageTextLength = 0;
  if (user.notesTextLength === undefined) user.notesTextLength = 0;
  if (user.lastSavedNotesLength === undefined) user.lastSavedNotesLength = 0;

  // Handle special actions
  if (type === 'SEND_MESSAGE' && payload?.message) {
    // Ensure room object has messages field
    if (!room.messages) {
      console.warn('Server warning: Room object does not have messages field, initializing as empty array', roomId);
      room.messages = [];
    }
    
    // 计算消息文字长度并累计
    const messageText = payload.message || '';
    const messageLength = messageText.length;
    user.chatMessageTextLength += messageLength;
    
    // Add message to room's message list
    const newMessage = {
      id: Date.now().toString() + '_' + socketId,
      senderId: socketId,
      senderName: user.label,
      text: payload.message,
      timestamp: new Date().toISOString()
    };
    room.messages.push(newMessage);
    
    // 更新参与分数
    user.participationScore = calculateParticipationScore(user);
    
    console.log('服务器: 添加新消息到房间', roomId, ':', {
      messageLength,
      chatTextLength: user.chatMessageTextLength,
      participationScore: user.participationScore
    });
  }

  if ((type === 'PIN_NOTE' || type === 'PIN_NOTE_FROM_MESSAGE') && payload?.note) {
    user.pinNotes.push({
      note: payload.note,
      timestamp: new Date().toISOString()
    });
    
    // 计算 Pin Note 文字长度并累计到chat消息（因为Pin Note也会显示在消息列表中）
    const noteText = payload.note || '';
    const noteLength = noteText.length;
    user.chatMessageTextLength += noteLength;
    
    // 同时将 Pin Note 作为消息添加到消息列表
    if (!room.messages) {
      console.warn('服务器警告: 房间对象中没有 messages 字段，初始化为空数组', roomId);
      room.messages = [];
    }
    
    const newMessage = {
      id: Date.now().toString() + '_' + socketId + '_pin',
      senderId: socketId,
      senderName: user.label,
      text: payload.note,
      timestamp: new Date().toISOString(),
      type: 'PIN_NOTE' // 标记为 Pin Note 类型
    };
    room.messages.push(newMessage);
    
    // 更新参与分数
    user.participationScore = calculateParticipationScore(user);
    
    console.log('服务器: 添加 Pin Note 消息到房间', roomId, ':', {
      noteLength,
      chatTextLength: user.chatMessageTextLength,
      participationScore: user.participationScore
    });
  }

  if (type === 'UNPIN_NOTE' && payload?.pinIndex !== undefined) {
    // 移除指定索引的 pin note
    const pinIndex = payload.pinIndex;
    if (pinIndex >= 0 && pinIndex < user.pinNotes.length) {
      user.pinNotes.splice(pinIndex, 1);
      console.log('服务器: 移除 pin note', { userId: socketId, pinIndex, remainingCount: user.pinNotes.length });
    } else {
      console.warn('服务器警告: 无效的 pinIndex', { userId: socketId, pinIndex, pinNotesLength: user.pinNotes.length });
    }
  }

  if (type === 'REACTION' && payload?.reaction) {
    user.lastReaction = {
      reaction: payload.reaction,
      timestamp: new Date().toISOString()
    };
  }

  if (type === 'RAISE_HAND') {
    // 切换举手状态（点击一次举手，再点击一次取消）
    user.isRaisingHand = !user.isRaisingHand;
    console.log('服务器: 用户举手状态更新', {
      userId: socketId,
      label: user.label,
      isRaisingHand: user.isRaisingHand
    });
  }

  if (type === 'UPDATE_NOTE' && payload?.note !== undefined) {
    // 计算新增的文字长度（当前保存的notes长度 - 用户上次保存时的notes长度）
    // 注意：不能使用 room.notes 的长度，因为编辑时 updateNoteOnly 已经更新了它
    const previousSavedLength = user.lastSavedNotesLength || 0;
    const currentNotesLength = (payload.note || '').length;
    const addedLength = Math.max(0, currentNotesLength - previousSavedLength);
    
    // 累计用户输入的notes文字长度
    user.notesTextLength += addedLength;
    
    // 更新用户上次保存时的笔记长度
    user.lastSavedNotesLength = currentNotesLength;
    
    // 更新房间的共享笔记
    room.notes = payload.note;
    room.lastNoteUpdate = new Date().toISOString();
    room.noteInactivityPromptSent = false; // Reset flag when note is updated
    
    // 更新参与分数
    user.participationScore = calculateParticipationScore(user);
    
    console.log('服务器: 更新房间笔记', roomId, {
      userId: socketId,
      previousSavedLength,
      currentLength: currentNotesLength,
      addedLength,
      notesTextLength: user.notesTextLength,
      participationScore: user.participationScore
    });
  }

  // 处理转写更新（类似 SEND_MESSAGE 的逻辑）
  if (type === 'TRANSCRIPTION_UPDATE' && payload?.transcription) {
    // 确保房间对象有 transcriptions 字段
    if (!room.transcriptions) {
      console.warn('Server warning: Room object does not have transcriptions field, initializing as empty array', roomId);
      room.transcriptions = [];
    }
    
    const transcriptionData = payload.transcription;
    const { text, segmentId, timestamp, speaker } = transcriptionData;
    
    // 如果是最终结果（completed），累计文字长度到参与分数
    const isFinalResult = transcriptionData.type === 'completed' || transcriptionData.isFinal === true;
    if (isFinalResult && text && user) {
      // 累计语音转写文字长度
      const textLength = (text || '').length;
      user.transcriptionTextLength += textLength;
      
      // 更新参与分数
      user.participationScore = calculateParticipationScore(user);
      
      console.log('[服务器] 累计语音转写文字长度:', {
        userId: socketId,
        textLength,
        transcriptionTextLength: user.transcriptionTextLength,
        participationScore: user.participationScore
      });
    }
    
    // 添加转写到房间的转写列表（类似消息列表）
    const newTranscription = {
      id: segmentId || `${Date.now()}_${socketId}_${Math.random().toString(36).substr(2, 9)}`,
      segmentId: segmentId || null,
      speaker: speaker || user?.label || '?',
      userId: socketId,
      text: text || '',
      timestamp: timestamp || Date.now(),
      type: transcriptionData.type || 'completed',
      isFinal: isFinalResult,
      tStartMs: transcriptionData.tStartMs || 0,
      tEndMs: transcriptionData.tEndMs || timestamp || Date.now()
    };
    
    room.transcriptions.push(newTranscription);
    
    console.log('[服务器] 添加转写到房间', roomId, ':', {
      segmentId: newTranscription.segmentId,
      speaker: newTranscription.speaker,
      textLength: (text || '').length,
      isFinal: isFinalResult,
      totalTranscriptions: room.transcriptions.length
    });
  }

  return { success: true };
}

// 获取房间状态
export function getRoomState(roomId) {
  console.log('服务器: getRoomState 被调用，roomId:', roomId);
  console.log('服务器: 当前所有房间ID:', Object.keys(rooms));
  
  const room = rooms[roomId];
  if (!room) {
    console.error('服务器错误: 房间不存在', roomId, '可用房间:', Object.keys(rooms));
    return null;
  }

  console.log('服务器: 找到房间对象，room.users 类型:', typeof room.users, '是否为对象:', typeof room.users === 'object' && !Array.isArray(room.users), '是否为数组:', Array.isArray(room.users));
  console.log('服务器: room.users 内容:', room.users);
  console.log('服务器: room.users 的键:', Object.keys(room.users || {}));

  // 确保房间对象有 messages 字段
  if (!room.messages) {
    console.warn('服务器警告: 房间对象中没有 messages 字段，初始化为空数组', roomId);
    room.messages = [];
  } else if (!Array.isArray(room.messages)) {
    console.warn('服务器警告: 房间对象中的 messages 不是数组，重置为空数组', roomId, typeof room.messages);
    room.messages = [];
  }

  // 获取用户列表
  let usersArray = [];
  if (room.users && typeof room.users === 'object' && !Array.isArray(room.users)) {
    // room.users 是一个对象 {socketId: userObject}
    usersArray = Object.values(room.users);
    console.log('服务器: 从对象转换为数组，用户数量:', usersArray.length);
  } else if (Array.isArray(room.users)) {
    usersArray = room.users;
    console.log('服务器: users 已经是数组，用户数量:', usersArray.length);
  } else {
    console.warn('服务器警告: 房间对象中的 users 不是对象或数组，类型:', typeof room.users, '值:', room.users);
    usersArray = [];
  }
  
  console.log('服务器: getRoomState - 房间', roomId, '用户数量:', usersArray.length, '用户列表:', usersArray.map(u => ({ userId: u?.userId, label: u?.label })));
  
  // 确保房间对象有 transcriptions 字段
  if (!room.transcriptions) {
    room.transcriptions = [];
  } else if (!Array.isArray(room.transcriptions)) {
    room.transcriptions = [];
  }
  
  // 创建一个新的状态对象，确保所有字段都存在
  const state = {
    roomId: roomId,
    users: usersArray,
    messages: Array.isArray(room.messages) ? [...room.messages] : [], // 创建副本，确保是数组
    transcriptions: Array.isArray(room.transcriptions) ? [...room.transcriptions] : [], // 转写列表（类似消息列表）
    notes: room.notes || '', // 共享笔记
    createdAt: room.createdAt || new Date().toISOString(),
    maxUsers: room.maxUsers || 4 // 最大用户数
  };
  
  // 验证 messages 字段
  if (!Array.isArray(state.messages)) {
    console.error('服务器错误: 状态对象中的 messages 不是数组！', typeof state.messages);
    state.messages = [];
  }
  
  // 验证 users 字段
  if (!Array.isArray(state.users)) {
    console.error('服务器错误: 状态对象中的 users 不是数组！', typeof state.users);
    state.users = [];
  }
  
  // 验证 transcriptions 字段
  if (!Array.isArray(state.transcriptions)) {
    console.error('服务器错误: 状态对象中的 transcriptions 不是数组！', typeof state.transcriptions);
    state.transcriptions = [];
  }
  
  console.log('服务器: getRoomState - 返回状态:', {
    roomId: state.roomId,
    usersCount: state.users.length,
    messagesCount: state.messages.length,
    transcriptionsCount: state.transcriptions.length
  });
  
  // 详细日志
  console.log('服务器: 获取房间状态', roomId, {
    usersCount: state.users.length,
    messagesCount: state.messages.length,
    messagesIsArray: Array.isArray(state.messages),
    messages: state.messages.length > 0 ? state.messages.map(m => ({ id: m.id, sender: m.senderName, text: m.text?.substring(0, 20) })) : '空'
  });
  
  return state;
}

// 计算失衡比例
/**
 * 计算 Gini 系数来衡量参与度的不平等程度
 * Gini 系数范围：0 (完全平等) 到 1 (完全不平等)
 * 通常 > 0.3 表示不平衡
 */
export function calculateGiniCoefficient(roomState) {
  if (!roomState || roomState.users.length === 0) {
    return 0; // 没有用户，视为完全平等
  }

  const scores = roomState.users.map(u => u.participationScore || 0);
  const totalScore = scores.reduce((sum, score) => sum + score, 0);

  // 如果总分为0，视为完全平等
  if (totalScore === 0) {
    return 0;
  }

  // 如果只有一个用户，视为完全不平等
  if (scores.length === 1) {
    return 1;
  }

  // 对分数进行排序（从小到大）
  const sortedScores = [...scores].sort((a, b) => a - b);
  const n = sortedScores.length;

  // 计算 Gini 系数
  // 公式: G = (2 * Σ(i * yi)) / (n * Σ(yi)) - (n + 1) / n
  let sumIY = 0;
  for (let i = 0; i < n; i++) {
    sumIY += (i + 1) * sortedScores[i];
  }

  const gini = (2 * sumIY) / (n * totalScore) - (n + 1) / n;

  // 确保结果在 [0, 1] 范围内
  return Math.max(0, Math.min(1, gini));
}

// 保持向后兼容的别名（已废弃）
export function calculateBalanceRatio(roomState) {
  const gini = calculateGiniCoefficient(roomState);
  // 将 Gini 系数转换为类似 balanceRatio 的值（用于兼容）
  // Gini 0 -> 1, Gini 0.3 -> 2, Gini 1 -> 10
  return 1 + gini * 9;
}

// 设置房间的最大用户数
export function setRoomMaxUsers(roomId, maxUsers) {
  if (!rooms[roomId]) {
    return { success: false, message: 'Room does not exist' };
  }

  // 验证用户数量范围（2-4）
  if (maxUsers < 2 || maxUsers > 4) {
    return { success: false, message: 'Max users must be between 2 and 4' };
  }

  const room = rooms[roomId];
  const currentUserCount = Object.keys(room.users).length;
  
  // 如果当前用户数超过新的限制，按标签顺序（D、C、B、A）移除多余的用户
  if (currentUserCount > maxUsers) {
    const labels = ['A', 'B', 'C', 'D'];
    const usersToRemove = labels.slice(maxUsers); // 获取需要移除的标签列表（从后往前）
    
    console.log('Server: setRoomMaxUsers - Removing users with labels:', usersToRemove);
    
    // 找到需要移除的用户并删除
    for (const socketId in room.users) {
      const user = room.users[socketId];
      if (usersToRemove.includes(user.label)) {
        console.log('Server: setRoomMaxUsers - Removing user', socketId, 'with label', user.label);
        delete room.users[socketId];
      }
    }
  }

  room.maxUsers = maxUsers;
  
  console.log('Server: setRoomMaxUsers - Room', roomId, 'maxUsers set to', maxUsers, 'current users:', Object.keys(room.users).length);
  
  return { success: true, maxUsers };
}

