import { useState } from 'react';
import socket from './socket';

function Home({ onJoinRoom }) {
  const [roomId, setRoomId] = useState('');
  const [createdRoomId, setCreatedRoomId] = useState(''); // 跟踪通过创建获得的房间ID
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState('');
  const [showAdminPasswordInput, setShowAdminPasswordInput] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminUserCount, setAdminUserCount] = useState(4); // 默认4个用户

  // 创建房间
  const handleCreateRoom = async () => {
    setIsCreating(true);
    setError('');
    try {
      // 使用相对路径，通过同源访问后端（4100 端口）
      const apiUrl = '/api';
      
      console.log('创建房间 - API URL:', apiUrl);
      console.log('创建房间 - 完整 URL:', `${apiUrl}/rooms/create`);
      
      const response = await fetch(`${apiUrl}/rooms/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      
      console.log('创建房间 - 响应状态:', response.status, response.statusText);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('创建房间失败 - 响应内容:', errorText);
        throw new Error(`创建房间失败: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('创建房间成功 - 房间ID:', data.roomId);
      setCreatedRoomId(data.roomId);
      setRoomId(data.roomId);
    } catch (err) {
      console.error('创建房间错误:', err);
      setError('Failed to create room: ' + err.message + '. Please check if the server is running, URL: ' + (apiUrl || 'unknown'));
    } finally {
      setIsCreating(false);
    }
  };

  // 加入房间
  const handleJoinRoom = () => {
    if (!roomId.trim()) {
      setError('Please enter a room ID');
      return;
    }

    setError('');
    setIsJoining(true);

    // 检查 socket 连接状态
    console.log('========== 开始加入房间 ==========');
    console.log('Socket 连接状态:', socket.connected);
    console.log('Socket ID:', socket.id);
    console.log('房间ID:', roomId.trim());
    
    if (!socket.connected) {
      console.log('Socket 未连接，等待连接...');
      console.log('当前 URL:', window.location.origin);
      console.log('Socket.IO 路径:', '/socket.io');
      
      let connectTimeoutId = null;
      let connectErrorHandler = null;
      
      // 监听连接成功
      const connectHandler = () => {
        console.log('Socket 已连接，Socket ID:', socket.id);
        if (connectTimeoutId) {
          clearTimeout(connectTimeoutId);
          connectTimeoutId = null;
        }
        if (connectErrorHandler) {
          socket.off('connect_error', connectErrorHandler);
          connectErrorHandler = null;
        }
        console.log('发送加入房间请求');
        doJoinRoom();
      };
      
      // 监听连接错误
      connectErrorHandler = (error) => {
        console.error('========== Socket 连接错误（在 Home.jsx 中） ==========');
        console.error('错误对象:', error);
        console.error('错误类型:', error.type);
        console.error('错误消息:', error.message);
        console.error('当前页面 URL:', window.location.href);
        console.error('当前页面 origin:', window.location.origin);
        console.error('当前页面 port:', window.location.port);
        console.error('====================================================');
        
        if (connectTimeoutId) {
          clearTimeout(connectTimeoutId);
          connectTimeoutId = null;
        }
        setIsJoining(false);
        
        // 根据错误类型提供更详细的错误信息
        let errorMessage = '无法连接到服务器。';
        if (error.message) {
          if (error.message.includes('timeout')) {
            errorMessage += '连接超时。';
          } else if (error.message.includes('ECONNREFUSED')) {
            errorMessage += '连接被拒绝。';
          } else {
            errorMessage += `错误: ${error.message}`;
          }
        }
        errorMessage += '\n请检查：\n1. 服务器是否在 http://localhost:4100 运行\n2. 浏览器控制台是否有更多错误信息\n3. 如果通过开发服务器访问，请尝试直接访问 http://localhost:4100';
        
        setError(errorMessage);
      };
      
      socket.once('connect', connectHandler);
      socket.once('connect_error', connectErrorHandler);
      
      // 尝试手动连接
      console.log('尝试手动连接 Socket.IO...');
      console.log('Socket 对象是否存在:', !!socket);
      console.log('Socket 对象类型:', typeof socket);
      console.log('Socket 是否有 connect 方法:', typeof socket?.connect === 'function');
      
      if (socket && typeof socket.connect === 'function') {
        try {
          socket.connect();
          console.log('socket.connect() 调用成功');
        } catch (err) {
          console.error('socket.connect() 调用失败:', err);
        }
      } else {
        console.error('Socket 对象无效，无法连接！');
        setIsJoining(false);
        setError('Socket 对象无效，无法连接到服务器。请刷新页面重试。');
        return;
      }
      
      // 设置超时（增加到 10 秒，因为 Socket.IO 可能需要更长时间）
      connectTimeoutId = setTimeout(() => {
        if (!socket.connected) {
          console.error('Socket 连接超时 (10秒)');
          socket.off('connect', connectHandler);
          socket.off('connect_error', connectErrorHandler);
          setIsJoining(false);
          setError('无法连接到服务器（连接超时）。请检查：\n1. 服务器是否在 http://localhost:4100 运行\n2. 浏览器控制台是否有错误信息\n3. 防火墙是否阻止了连接');
        }
      }, 10000);
    } else {
      console.log('Socket 已连接，直接加入房间');
      doJoinRoom();
    }

    function doJoinRoom() {
      const trimmedRoomId = roomId.trim();
      
      console.log('准备加入房间:', trimmedRoomId);
      
      // 设置超时处理
      const timeout = setTimeout(() => {
        console.error('加入房间超时 (10秒)');
        setIsJoining(false);
        setError('加入房间超时，请重试。请检查服务器是否正常运行。');
      }, 10000);

      // 监听成功事件
      const handleJoinedRoom = (data) => {
        console.log('========== 收到 joinedRoom 事件 ==========');
        console.log('数据:', data);
        clearTimeout(timeout);
        setIsJoining(false);
        console.log('成功加入房间:', data);
        // 将 roomState 也传递给 RoomPage
        if (onJoinRoom) {
          onJoinRoom(trimmedRoomId, {
            userId: data.userId,
            label: data.label,
            roomState: data.roomState // 传递初始房间状态
          });
        } else {
          console.error('onJoinRoom 回调函数不存在！');
          setError('系统错误：无法进入房间');
        }
      };

      // 监听错误事件
      const handleJoinRoomError = (data) => {
        console.error('========== 收到 joinRoomError 事件 ==========');
        console.error('错误数据:', data);
        clearTimeout(timeout);
        setIsJoining(false);
        console.error('加入房间错误:', data);
        setError(data.message || 'Failed to join room');
      };

      // 使用 once 确保只监听一次
      socket.once('joinedRoom', handleJoinedRoom);
      socket.once('joinRoomError', handleJoinRoomError);

      console.log('发送 joinRoom 事件，房间ID:', trimmedRoomId);
      socket.emit('joinRoom', { roomId: trimmedRoomId }, (response) => {
        console.log('joinRoom emit 回调响应:', response);
      });
      
      console.log('========== 等待服务器响应 ==========');
    }
  };

  // 处理输入框变化，清除创建的房间ID标记（如果用户手动输入了不同的房间ID）
  const handleRoomIdChange = (e) => {
    const newRoomId = e.target.value.toUpperCase();
    setRoomId(newRoomId);
    // 如果用户手动输入的房间ID与创建的房间ID不同，清除创建标记
    if (newRoomId !== createdRoomId) {
      setCreatedRoomId('');
    }
  };

  // 管理员模式：处理密码输入和房间号
  const handleAdminPasswordSubmit = (e) => {
    e.preventDefault();
    if (adminPassword === '123456') {
      // 检查是否输入了房间号
      if (!roomId.trim()) {
        alert('请输入房间号');
        return;
      }

      // 设置 localStorage 标记，以便在 socket.js 中检测
      localStorage.setItem('adminMode', 'true');
      
      // 管理员模式：真正加入房间，而不是本地模拟
      // 先确保 socket 连接
      if (!socket.connected) {
        console.log('Socket 未连接，等待连接...');
        const connectHandler = () => {
          console.log('Socket 已连接，开始加入房间');
          doAdminJoinRoom();
        };
        const connectErrorHandler = (error) => {
          console.error('Socket 连接错误:', error);
          setError('无法连接到服务器，请检查服务器是否运行');
          setShowAdminPasswordInput(false);
          setAdminPassword('');
        };
        
        socket.once('connect', connectHandler);
        socket.once('connect_error', connectErrorHandler);
        
        if (socket && typeof socket.connect === 'function') {
          socket.connect();
        }
        
        // 设置超时
        setTimeout(() => {
          if (!socket.connected) {
            socket.off('connect', connectHandler);
            socket.off('connect_error', connectErrorHandler);
            setError('连接超时，请重试');
            setShowAdminPasswordInput(false);
            setAdminPassword('');
          }
        }, 10000);
      } else {
        doAdminJoinRoom();
      }

      function doAdminJoinRoom() {
        const trimmedRoomId = roomId.trim();
        console.log('管理员模式：准备加入房间:', trimmedRoomId);
        
        const timeout = setTimeout(() => {
          console.error('加入房间超时');
          setError('加入房间超时，请重试');
          setShowAdminPasswordInput(false);
          setAdminPassword('');
        }, 10000);

        const handleJoinedRoom = (data) => {
          console.log('管理员模式：成功加入房间:', data);
          clearTimeout(timeout);
          setShowAdminPasswordInput(false);
          setAdminPassword('');
          
          if (onJoinRoom) {
            onJoinRoom(trimmedRoomId, {
              userId: data.userId,
              label: data.label || 'Admin',
              roomState: data.roomState,
              isAdminMode: true // 标记为管理员模式，但使用真实房间数据
            });
          }
        };

        const handleJoinRoomError = (data) => {
          console.error('管理员模式：加入房间错误:', data);
          clearTimeout(timeout);
          setError(data.message || 'Failed to join room');
          setShowAdminPasswordInput(false);
          setAdminPassword('');
        };

        socket.once('joinedRoom', handleJoinedRoom);
        socket.once('joinRoomError', handleJoinRoomError);

        console.log('发送 joinRoom 事件（管理员模式），房间ID:', trimmedRoomId);
        socket.emit('joinRoom', { roomId: trimmedRoomId, isAdmin: true }, (response) => {
          console.log('joinRoom emit 回调响应:', response);
        });
      }
    } else {
      alert('Incorrect password');
      setAdminPassword('');
    }
  };

  return (
    <div className="home-container">
      <h1>MURMUR: Supporting Awareness of Participation in Small-Group Online Discussions</h1>
      
      {/* 管理员密码输入模态框 */}
      {showAdminPasswordInput && (
        <div className="admin-password-modal">
          <div className="admin-password-content">
            <h3>Admin Mode</h3>
            <form onSubmit={handleAdminPasswordSubmit}>
              <div className="admin-password-field">
                <label htmlFor="admin-password">Password:</label>
                <input
                  id="admin-password"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter password"
                  className="admin-password-input"
                  autoFocus
                />
              </div>
              <div className="admin-password-field">
                <label htmlFor="admin-room-id">Room ID:</label>
                <input
                  id="admin-room-id"
                  type="text"
                  value={roomId}
                  onChange={handleRoomIdChange}
                  placeholder="Enter Room ID"
                  className="admin-password-input"
                  style={{ textTransform: 'uppercase' }}
                />
              </div>
              <div className="admin-password-buttons">
                <button type="submit" className="admin-password-btn">Join Room as Admin</button>
                <button 
                  type="button" 
                  className="admin-password-btn admin-password-btn-cancel"
                  onClick={() => {
                    setShowAdminPasswordInput(false);
                    setAdminPassword('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="home-content">
        <div className="create-section">
          <button onClick={handleCreateRoom} disabled={isCreating}>
            {isCreating ? 'Creating...' : 'Create New Room'}
          </button>
          {createdRoomId && createdRoomId === roomId && (
            <div className="room-id-display">
              <p>Room ID: <strong>{createdRoomId}</strong></p>
              <button onClick={handleJoinRoom}>Join This Room</button>
            </div>
          )}
        </div>

        <div className="join-section">
          <h2>Or Join Existing Room</h2>
          <input
            type="text"
            placeholder="Enter Room ID"
            value={roomId}
            onChange={handleRoomIdChange}
            onKeyPress={(e) => e.key === 'Enter' && !isJoining && handleJoinRoom()}
            disabled={isJoining}
          />
          <button onClick={handleJoinRoom} disabled={isJoining}>
            {isJoining ? 'Joining...' : 'Join Room'}
          </button>
        </div>

        {/* 管理员入口按钮 */}
        <div className="admin-section">
          <button 
            className="admin-entry-btn-home"
            onClick={() => setShowAdminPasswordInput(true)}
            title="Admin Mode"
          >
            Admin Mode
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}
        {isJoining && <div className="loading-message">Joining room, please wait...</div>}
      </div>
    </div>
  );
}

export default Home;

