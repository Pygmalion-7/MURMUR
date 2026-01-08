// 手动加载 .env 文件（不使用 import "dotenv/config"，因为它可能从错误的工作目录加载）
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 强制指定：server/.env
const envPath = path.join(__dirname, ".env");
const result = dotenv.config({ path: envPath });

console.log("dotenv path =", envPath);
console.log("dotenv loaded =", !result.error, result.error?.message || "");
if (result.parsed) {
  console.log("dotenv 加载的变量数量:", Object.keys(result.parsed).length);
  console.log("dotenv 加载的变量名:", Object.keys(result.parsed).join(", "));
}

// 检查 OPENAI_API_KEY_LOCAL（可选，不强制要求）
console.log("========== 环境变量检查 ==========");
let rawKey = process.env.OPENAI_API_KEY_LOCAL || process.env.OPENAI_API_KEY;

if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY_LOCAL) {
  console.warn("⚠️  检测到旧变量名 OPENAI_API_KEY，建议在 .env 中改为 OPENAI_API_KEY_LOCAL");
  // 自动迁移旧变量名
  process.env.OPENAI_API_KEY_LOCAL = process.env.OPENAI_API_KEY;
  rawKey = process.env.OPENAI_API_KEY_LOCAL;
}

console.log("ENV KEY 原始值是否存在:", !!rawKey);
console.log("ENV KEY 原始长度:", rawKey ? rawKey.length : 0);

if (!rawKey) {
  console.warn("⚠️  OPENAI_API_KEY_LOCAL 未配置（可选）");
  console.warn("如果需要使用 OpenAI 相关功能，请在 server/.env 文件中配置：");
  console.warn("  OPENAI_API_KEY_LOCAL=sk-proj-***");
  console.warn("服务器将继续启动，但 OpenAI 相关功能将不可用");
} else {
  // 清理 API key（去除前后空格、换行符、引号等）
  const cleanedKey = rawKey.trim().replace(/^["']|["']$/g, '');
  console.log("ENV KEY 清理后长度:", cleanedKey.length);
  console.log("ENV KEY 前缀:", cleanedKey.slice(0, 15) + "...");
  console.log("ENV KEY 是否以 sk- 开头:", cleanedKey.startsWith('sk-'));
  console.log("ENV KEY 是否以 sk-proj- 开头:", cleanedKey.startsWith('sk-proj-'));

  // 检查是否有隐藏字符
  const hasWhitespace = cleanedKey !== cleanedKey.trim();
  const hasNewlines = cleanedKey.includes('\n') || cleanedKey.includes('\r');
  if (hasWhitespace || hasNewlines) {
    console.warn("⚠️  警告: API Key 包含意外的空白字符");
  }

  // 将清理后的 key 存回 process.env 以确保使用干净的版本
  process.env.OPENAI_API_KEY_LOCAL = cleanedKey;
  console.log("✅ OPENAI_API_KEY_LOCAL 已清理并注入");
}
console.log("==================================");

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import multer from 'multer';
import { createRoom, joinRoom, leaveRoom, getUserAction, getRoomState, calculateGiniCoefficient, getAllRooms, calculateParticipationScore, setRoomMaxUsers } from './roomManager.js';
import { getScoreForAction } from './scoring.js';
import { generateRoomId } from './utils.js';

const app = express();
const httpServer = createServer(app);

// 添加请求日志中间件（用于调试 Socket.IO 连接问题）
app.use((req, res, next) => {
  const url = req.path || req.url || '';
  if (url.startsWith('/socket.io')) {
    console.log('[Socket.IO 请求]', req.method, url, '来自:', req.headers.origin || req.headers.referer || 'unknown');
  }
  next();
});

const io = new Server(httpServer, {
  cors: {
    origin: "*", // 允许所有来源访问（用于 ngrok 等远程访问）
    methods: ["GET", "POST"],
    credentials: false
  },
  // 允许跨域和多种传输方式
  allowEIO3: true,
  // 确保 WebSocket 正常工作
  transports: ['polling', 'websocket'],
  // 升级超时设置
  upgradeTimeout: 10000,
  // ping 超时设置
  pingTimeout: 60000,
  pingInterval: 25000
});

// 监听 Socket.IO 引擎事件（用于调试）
io.engine.on('connection_error', (err) => {
  console.error('[Socket.IO 引擎错误]', err);
});

console.log('Socket.IO 服务器已初始化，路径: /socket.io');

app.use(cors());
app.use(express.json());

// 重要：在静态文件路由之前，确保 Socket.IO 请求不被拦截
// Socket.IO 的路径是 /socket.io，需要确保这个路径不被 Express 路由处理
app.use((req, res, next) => {
  const url = req.path || req.url || '';
  // 如果是 Socket.IO 相关请求，直接传递给下一个中间件（Socket.IO 会处理）
  if (url.startsWith('/socket.io')) {
    return next();
  }
  next();
});

// 创建房间（支持 /rooms/create 和 /api/rooms/create 两种路径）
app.post('/rooms/create', (req, res) => {
  try {
    const roomId = generateRoomId();
    createRoom(roomId);
    res.json({ roomId });
  } catch (error) {
    console.error('创建房间失败:', error.message);
    res.status(500).json({ error: '创建房间失败: ' + error.message });
  }
});

app.post('/api/rooms/create', (req, res) => {
  try {
    const roomId = generateRoomId();
    createRoom(roomId);
    res.json({ roomId });
  } catch (error) {
    console.error('创建房间失败:', error.message);
    res.status(500).json({ error: '创建房间失败: ' + error.message });
  }
});

// WebSocket 连接处理
io.on('connection', (socket) => {
  console.log('========== Socket.IO 新连接 ==========');
  console.log('Socket ID:', socket.id);
  console.log('客户端地址:', socket.handshake.address);
  console.log('请求头:', socket.handshake.headers);
  console.log('=====================================');
  
  // 测试：监听一个简单的测试事件
  socket.on('test', (data) => {
    socket.emit('testResponse', { received: true, data });
  });

  // 加入房间
  socket.on('joinRoom', ({ roomId, isAdmin = false }) => {
    const result = joinRoom(roomId, socket.id, isAdmin);
    
    if (result.success) {
      socket.join(roomId);
      
      // 验证 socket 是否成功加入房间
      const socketRoom = io.sockets.adapter.rooms.get(roomId);
      const isInRoom = socketRoom && socketRoom.has(socket.id);
      console.log(`[服务器] 用户加入房间 ${roomId}:`, {
        socketId: socket.id,
        userId: result.userId,
        label: result.label,
        isInRoom: isInRoom,
        roomUserCount: socketRoom ? socketRoom.size : 0
      });
      
      if (!isInRoom) {
        console.error(`[服务器] ⚠️ 警告：Socket ${socket.id} 未能成功加入房间 ${roomId}`);
      }
      
      // 获取房间状态
      const roomState = getRoomState(roomId);
      
      socket.emit('joinedRoom', {
        userId: result.userId,
        label: result.label,
        roomState: roomState
      });
      
      // 确保包含 messages 字段
      if (roomState && !roomState.messages) {
        roomState.messages = [];
      }
      
      // 广播房间状态更新
      io.to(roomId).emit('roomStateUpdate', roomState);
      
      // 通知房间内其他用户有新用户加入（用于建立WebRTC连接）
      socket.to(roomId).emit('userJoined', {
        userId: result.userId,
        socketId: socket.id
      });
      
      // 通知新加入的用户关于房间内已存在的其他用户
      if (roomState && roomState.users) {
        roomState.users.forEach(user => {
          if (user.userId !== result.userId) {
            socket.emit('existingUser', {
              userId: user.userId,
              socketId: user.userId
            });
          }
        });
      }
    } else {
      socket.emit('joinRoomError', { message: result.message });
    }
  });

  // WebRTC 信令：统一处理所有信令（offer、answer、candidate）
  socket.on('webrtc-signal', ({ roomId, signal, targetSocketId }) => {
    socket.to(targetSocketId).emit('webrtc-signal', {
      signal,
      fromSocketId: socket.id
    });
  });

  // 保留旧的事件监听器以向后兼容
  socket.on('webrtc-offer', ({ roomId, offer, targetSocketId }) => {
    socket.to(targetSocketId).emit('webrtc-offer', {
      offer,
      fromSocketId: socket.id
    });
  });

  socket.on('webrtc-answer', ({ roomId, answer, targetSocketId }) => {
    socket.to(targetSocketId).emit('webrtc-answer', {
      answer,
      fromSocketId: socket.id
    });
  });

  socket.on('webrtc-ice-candidate', ({ roomId, candidate, targetSocketId }) => {
    socket.to(targetSocketId).emit('webrtc-ice-candidate', {
      candidate,
      fromSocketId: socket.id
    });
  });

  // 处理转录更新（来自客户端的 Web Speech API 结果）
  socket.on('transcription-update', (data) => {
    const { roomId, participantId, type, text, speaker, userId, timestamp, segmentId, isFinal } = data || {};
    
    if (!roomId) {
      console.warn('transcription-update: roomId 为空');
      return;
    }
    
    // 获取房间对象
    const rooms = getAllRooms();
    const room = rooms[roomId];
    
    // 如果是最终结果（completed），累计文字长度到参与分数
    const isFinalResult = type === 'completed' || isFinal === true;
    if (isFinalResult && text && room) {
      const targetUserId = participantId || userId || socket.id;
      const user = room.users[targetUserId];
      
      if (user) {
        // 确保用户有文字统计字段
        if (user.transcriptionTextLength === undefined) user.transcriptionTextLength = 0;
        
        // 累计语音转写文字长度
        const textLength = (text || '').length;
        user.transcriptionTextLength += textLength;
        
        // 更新参与分数
        user.participationScore = calculateParticipationScore(user);
        
        console.log('[服务器] 累计语音转写文字长度:', {
          userId: targetUserId,
          textLength,
          transcriptionTextLength: user.transcriptionTextLength,
          participationScore: user.participationScore
        });
        
        // 广播更新后的房间状态
        const roomState = getRoomState(roomId);
        if (roomState) {
          io.to(roomId).emit('roomStateUpdate', roomState);
          const giniCoefficient = calculateGiniCoefficient(roomState);
          io.to(roomId).emit('giniCoefficientUpdate', { giniCoefficient });
        }
      }
    }
    
    console.log('[服务器] 收到转录更新:', {
      roomId,
      participantId,
      type,
      speaker,
      textLength: text?.length,
      textPreview: text?.substring(0, 50),
      isFinal: isFinalResult
    });
    
    // 广播转录结果到房间内所有用户
    const transcriptionData = {
      roomId,
      participantId,
      type, // 'delta' 或 'completed'
      text,
      speaker: speaker || '?',
      userId,
      timestamp: timestamp || Date.now(),
      segmentId,
      isFinal: isFinalResult
    };
    
    // 获取房间内的用户数量和 socket ID 列表
    const socketRoom = io.sockets.adapter.rooms.get(roomId);
    const userCount = socketRoom ? socketRoom.size : 0;
    const socketIds = socketRoom ? Array.from(socketRoom) : [];
    
    console.log(`[服务器] 广播转录更新到房间 ${roomId}`);
    console.log(`[服务器] 房间内用户数: ${userCount}`);
    console.log(`[服务器] Socket ID 列表:`, socketIds);
    console.log(`[服务器] 转录数据:`, {
      participantId,
      speaker: transcriptionData.speaker,
      textLength: text?.length,
      textPreview: text?.substring(0, 50),
      type,
      isFinal: isFinalResult
    });
    
    // 广播到房间内所有用户
    io.to(roomId).emit('transcription-update', transcriptionData);
    
    // 验证广播是否成功（检查房间内是否有 socket）
    if (userCount === 0) {
      console.warn(`[服务器] ⚠️ 警告：房间 ${roomId} 内没有用户，转录无法广播`);
    } else {
      console.log(`[服务器] ✅ 转录已广播到 ${userCount} 个用户`);
    }
  });

  // 用户行为处理
  socket.on('userAction', (data) => {
    const { roomId, type, payload } = data || {};
    
    // 调试：记录收到的 userAction
    if (type === 'TRANSCRIPTION_UPDATE') {
      console.log('[服务器] ========== 收到 TRANSCRIPTION_UPDATE ==========');
      console.log('[服务器] 数据检查:', {
        roomId: roomId || '空',
        type: type || '空',
        hasPayload: !!payload,
        hasTranscription: !!payload?.transcription,
        transcriptionData: payload?.transcription ? {
          participantId: payload.transcription.participantId,
          userId: payload.transcription.userId,
          speaker: payload.transcription.speaker,
          textLength: payload.transcription.text?.length,
          textPreview: payload.transcription.text?.substring(0, 50),
          type: payload.transcription.type,
          isFinal: payload.transcription.isFinal
        } : null,
        socketId: socket.id
      });
    }
    
    if (!roomId) {
      console.error('userAction: roomId 为空');
      socket.emit('userActionError', { message: 'roomId is empty' });
      return;
    }
    
    if (!type) {
      console.error('userAction: type 为空');
      socket.emit('userActionError', { message: 'type is empty' });
      return;
    }
    
    const result = getUserAction(roomId, socket.id, type, payload);
    
    if (!result.success) {
      console.error('userAction: 处理失败', result.message);
      socket.emit('userActionError', { message: result.message || 'Processing failed' });
      return;
    }
    
    const roomState = getRoomState(roomId);
    if (!roomState) {
      console.error('userAction: 无法获取房间状态', roomId);
      socket.emit('userActionError', { message: 'Cannot get room state' });
      return;
    }
    
    const giniCoefficient = calculateGiniCoefficient(roomState);
    
    // 确保 roomState 存在且包含 messages 字段
    if (!roomState.messages) {
      roomState.messages = [];
    } else if (!Array.isArray(roomState.messages)) {
      roomState.messages = [];
    }
    
    // 确保 roomState 存在且包含 transcriptions 字段
    if (!roomState.transcriptions) {
      roomState.transcriptions = [];
    } else if (!Array.isArray(roomState.transcriptions)) {
      roomState.transcriptions = [];
    }
    
    // 如果是转写更新，单独发送 transcription-update 事件确保所有客户端（包括管理员端）都能实时接收
    if (type === 'TRANSCRIPTION_UPDATE' && payload?.transcription) {
      const transcriptionData = payload.transcription;
      
      console.log('[服务器] 广播转写更新 - roomStateUpdate 和 transcription-update:', {
        roomId,
        transcriptionsCount: roomState.transcriptions.length,
        lastTranscription: roomState.transcriptions.length > 0 ? {
          speaker: roomState.transcriptions[roomState.transcriptions.length - 1].speaker,
          textLength: roomState.transcriptions[roomState.transcriptions.length - 1].text?.length,
          textPreview: roomState.transcriptions[roomState.transcriptions.length - 1].text?.substring(0, 50)
        } : null,
        transcriptionData: {
          participantId: transcriptionData.participantId || transcriptionData.userId,
          speaker: transcriptionData.speaker,
          textLength: transcriptionData.text?.length,
          textPreview: transcriptionData.text?.substring(0, 50),
          type: transcriptionData.type,
          isFinal: transcriptionData.isFinal
        }
      });
      
      // 构建 transcription-update 事件数据（确保格式与客户端期望的一致）
      const transcriptionUpdateData = {
        roomId: roomId,
        participantId: transcriptionData.participantId || transcriptionData.userId || socket.id,
        type: transcriptionData.type || 'completed', // 'delta' 或 'completed'
        text: transcriptionData.text || '',
        speaker: transcriptionData.speaker || '?',
        userId: transcriptionData.userId || socket.id,
        timestamp: transcriptionData.timestamp || Date.now(),
        segmentId: transcriptionData.segmentId || null,
        isFinal: transcriptionData.type === 'completed' || transcriptionData.isFinal === true,
        tStartMs: transcriptionData.tStartMs || 0,
        tEndMs: transcriptionData.tEndMs || transcriptionData.timestamp || Date.now()
      };
      
      // 获取房间内的用户数量（包括管理员）
      const socketRoom = io.sockets.adapter.rooms.get(roomId);
      const userCount = socketRoom ? socketRoom.size : 0;
      
      console.log(`[服务器] 通过 transcription-update 事件广播转写到房间 ${roomId}`);
      console.log(`[服务器] 房间内客户端数（包括管理员）: ${userCount}`);
      
      // 广播 transcription-update 事件到房间内所有客户端（包括管理员端）
      // 这确保了所有客户端都能实时接收转写更新，而不仅仅是通过 roomStateUpdate 同步
      io.to(roomId).emit('transcription-update', transcriptionUpdateData);
      
      // 验证广播是否成功
      if (userCount === 0) {
        console.warn(`[服务器] ⚠️ 警告：房间 ${roomId} 内没有客户端，转写无法广播`);
      } else {
        console.log(`[服务器] ✅ transcription-update 事件已广播到 ${userCount} 个客户端`);
      }
    }
    
    // 广播房间状态更新（包含转写列表，用于初始同步）
    io.to(roomId).emit('roomStateUpdate', roomState);
    io.to(roomId).emit('giniCoefficientUpdate', { giniCoefficient });
  });

  // 处理笔记编辑（不计分，只同步）
  socket.on('updateNoteOnly', ({ roomId, note }) => {
    if (!roomId) {
      return;
    }
    
    const rooms = getAllRooms();
    const room = rooms[roomId];
    if (!room) {
      return;
    }
    
    // 只更新笔记，不计分
    room.notes = note;
    room.lastNoteUpdate = new Date().toISOString();
    
    // 广播笔记更新给房间内所有用户（但不触发计分）
    const roomState = getRoomState(roomId);
    if (roomState) {
      io.to(roomId).emit('roomStateUpdate', roomState);
    }
  });

  // 主动离开房间
  socket.on('leaveRoom', ({ roomId }) => {
    if (roomId) {
      const leaveResult = leaveRoom(roomId, socket.id);
      if (leaveResult.success) {
        socket.leave(roomId);
        
        // 获取更新后的房间状态
        const roomState = getRoomState(roomId);
        if (roomState) {
          // 广播更新后的房间状态给房间内其他用户
          io.to(roomId).emit('roomStateUpdate', roomState);
          
          // 计算并广播 Gini 系数
          const giniCoefficient = calculateGiniCoefficient(roomState);
          io.to(roomId).emit('giniCoefficientUpdate', { giniCoefficient });
        }
        
        // 通知房间内其他用户有用户离开（用于清理WebRTC连接）
        socket.to(roomId).emit('userLeft', { 
          userId: socket.id,
          socketId: socket.id
        });
        
        socket.emit('leftRoom', { success: true });
      } else {
        socket.emit('leftRoom', { success: false, message: leaveResult.message });
      }
    }
  });

  // 管理员设置房间最大用户数
  socket.on('adminSetMaxUsers', ({ roomId, maxUsers }) => {
    if (!roomId) {
      socket.emit('adminSetMaxUsersError', { message: 'roomId is required' });
      return;
    }

    const rooms = getAllRooms();
    const room = rooms[roomId];
    if (!room) {
      socket.emit('adminSetMaxUsersError', { message: 'Room does not exist' });
      return;
    }

    // 保存被移除的用户ID列表（在移除之前记录）
    const labels = ['A', 'B', 'C', 'D'];
    const labelsToRemove = labels.slice(maxUsers);
    const removedUserIds = [];
    
    // 找到将被移除的用户
    for (const socketId in room.users) {
      const user = room.users[socketId];
      if (labelsToRemove.includes(user.label)) {
        removedUserIds.push(socketId);
      }
    }

    const result = setRoomMaxUsers(roomId, maxUsers);
    
    if (result.success) {
      // 通知被移除的用户离开房间
      removedUserIds.forEach(userSocketId => {
        const userSocket = io.sockets.sockets.get(userSocketId);
        if (userSocket) {
          userSocket.leave(roomId);
          userSocket.emit('userLeft', { 
            userId: userSocketId,
            socketId: userSocketId,
            reason: 'maxUsersLimit'
          });
        }
      });

      // 广播更新后的房间状态（包含 maxUsers 信息）
      const roomState = getRoomState(roomId);
      if (roomState) {
        // 将 maxUsers 添加到房间状态中
        if (room) {
          roomState.maxUsers = room.maxUsers;
        }
        io.to(roomId).emit('roomStateUpdate', roomState);
        
        // 通知房间内其他用户有用户离开（用于清理WebRTC连接）
        removedUserIds.forEach(userSocketId => {
          socket.to(roomId).emit('userLeft', { 
            userId: userSocketId,
            socketId: userSocketId
          });
        });
      }
      socket.emit('adminSetMaxUsersSuccess', { maxUsers });
    } else {
      socket.emit('adminSetMaxUsersError', { message: result.message });
    }
  });

  // 断开连接
  socket.on('disconnect', () => {
    // 找到用户所在的房间
    const rooms = Array.from(socket.rooms);
    rooms.forEach(roomId => {
      if (roomId !== socket.id) { // socket.id 是默认的房间
        // 从房间中移除用户
        const leaveResult = leaveRoom(roomId, socket.id);
        if (leaveResult.success) {
          // 获取更新后的房间状态
          const roomState = getRoomState(roomId);
          if (roomState) {
            // 广播更新后的房间状态给房间内其他用户
            io.to(roomId).emit('roomStateUpdate', roomState);
            
            // 计算并广播 Gini 系数
            const giniCoefficient = calculateGiniCoefficient(roomState);
            io.to(roomId).emit('giniCoefficientUpdate', { giniCoefficient });
          }
          
          // 通知房间内其他用户有用户离开（用于清理WebRTC连接）
          socket.to(roomId).emit('userLeft', { 
            userId: socket.id,
            socketId: socket.id
          });
        }
      }
    });
  });
});

// Check for note inactivity (5 minutes without note updates)
const NOTE_INACTIVITY_THRESHOLD = 5 * 60 * 1000; // 5 minutes in milliseconds
setInterval(() => {
  const now = Date.now();
  const rooms = getAllRooms();
  Object.keys(rooms).forEach(roomId => {
    const room = rooms[roomId];
    if (!room) return;
    
    // Skip if room has no users
    if (!room.users || Object.keys(room.users).length === 0) return;
    
    // Skip if prompt already sent
    if (room.noteInactivityPromptSent === true) return;
    
    // Ensure room has required fields (for backward compatibility)
    if (room.noteInactivityPromptSent === undefined) {
      room.noteInactivityPromptSent = false;
    }
    if (room.lastNoteUpdate === undefined) {
      room.lastNoteUpdate = null;
    }
    
    // Skip if prompt already sent
    if (room.noteInactivityPromptSent === true) return;
    
    // Check if note was never updated or hasn't been updated in 5 minutes
    const lastUpdate = room.lastNoteUpdate ? new Date(room.lastNoteUpdate).getTime() : null;
    const timeSinceUpdate = lastUpdate ? now - lastUpdate : null;
    
    // If note was never updated, use room creation time
    if (!lastUpdate) {
      const roomAge = now - new Date(room.createdAt).getTime();
      if (roomAge >= NOTE_INACTIVITY_THRESHOLD) {
        // Send prompt to all users in the room
        io.to(roomId).emit('groupPrompt', {
          message: "No one has used the notes in the last 5 minutes. Consider sharing your thoughts!"
        });
        room.noteInactivityPromptSent = true;
        console.log(`Note inactivity prompt sent to room ${roomId}`);
      }
    } else if (timeSinceUpdate >= NOTE_INACTIVITY_THRESHOLD) {
      // Send prompt to all users in the room
      io.to(roomId).emit('groupPrompt', {
        message: "No one has used the notes in the last 5 minutes. Consider sharing your thoughts!"
      });
      room.noteInactivityPromptSent = true;
      console.log(`Note inactivity prompt sent to room ${roomId}`);
    }
  });
}, 30000); // Check every 30 seconds

// ================== 静态托管前端（单端口模式，默认启用） ==================
// 后端在 4100 端口同时提供 API、Socket.IO、WebSocket 和前端静态文件
// 可通过环境变量禁用：set SERVE_CLIENT=false
const SERVE_CLIENT =
  process.env.SERVE_CLIENT !== 'false'; // 默认启用，除非明确设置为 false

if (SERVE_CLIENT) {
  const clientDistPath = path.join(__dirname, '../client/dist');
  console.log('SERVE_CLIENT 已启用，托管前端静态文件目录:', clientDistPath);

  // 静态资源（JS/CSS/图片等）
  // 注意：express.static 会自动处理静态文件，但不会拦截 Socket.IO 请求
  // 因为 Socket.IO 是在 HTTP 服务器级别处理的，不是 Express 路由
  app.use(express.static(clientDistPath, {
    // 确保不拦截 Socket.IO 请求
    index: false
  }));

  // 将除 API、Socket.IO、转录 WS 之外的所有 GET 请求交给前端路由
  app.get('*', (req, res, next) => {
    const url = req.path || req.url || '';

    // 保留后端接口和 Socket/WebSocket 路径
    // 注意：Socket.IO 请求不应该到达这里，因为它在 HTTP 服务器级别处理
    if (
      url.startsWith('/api') ||
      url.startsWith('/rooms') ||
      url.startsWith('/socket.io') ||
      url.startsWith('/ws')
    ) {
      return next();
    }

    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// 注意：3000/3100 端口可能被其他项目或浏览器占用，这里改为 4100
const PORT = 4100;

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`服务器运行在 http://0.0.0.0:${PORT}`);
  console.log(`本地访问: http://localhost:${PORT}`);
  if (SERVE_CLIENT) {
    console.log(`前端已由服务器托管，可直接访问：http://localhost:${PORT}`);
  } else {
    console.log('SERVE_CLIENT 未启用，仅提供 API / Socket.IO 服务');
  }
});


