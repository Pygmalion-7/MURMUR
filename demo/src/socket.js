import { io } from 'socket.io-client';

// 检查是否在管理员模式（通过 URL 参数或 localStorage）
const checkAdminMode = () => {
  const urlHasAdmin = window.location.search.includes('admin=true');
  const localStorageHasAdmin = localStorage.getItem('adminMode') === 'true';
  
  // 如果 URL 中没有 admin=true，但 localStorage 中有，说明可能是残留数据
  // 只有在 URL 中明确指定 admin=true 时才启用管理员模式
  // 这样可以避免 localStorage 残留导致的问题
  const isAdmin = urlHasAdmin; // 只检查 URL 参数，不检查 localStorage
  
  // 如果 localStorage 中有残留数据但 URL 中没有，清除它
  if (localStorageHasAdmin && !urlHasAdmin) {
    console.log('[Socket] 检测到 localStorage 中有残留的 adminMode，已清除');
    localStorage.removeItem('adminMode');
  }
  
  // 调试日志
  console.log('[Socket] 管理员模式检测:', {
    urlHasAdmin,
    localStorageHasAdmin,
    currentUrl: window.location.href,
    localStorageValue: localStorage.getItem('adminMode'),
    isAdmin,
    note: urlHasAdmin ? 'URL 中指定了管理员模式' : '正常模式（Socket.IO 将连接）'
  });
  
  return isAdmin;
};

const isAdminMode = checkAdminMode();

// 获取 Socket.IO 服务器地址
// 优先使用环境变量，否则根据当前访问方式智能判断
const getSocketUrl = () => {
  // 检查是否有环境变量配置
  const envUrl = import.meta.env.VITE_SOCKET_URL;
  if (envUrl) {
    console.log('[Socket] 使用环境变量配置的服务器地址:', envUrl);
    return envUrl;
  }
  
  // 获取当前页面的 origin
  const origin = window.location.origin;
  const port = window.location.port;
  
  console.log('[Socket] 当前页面 origin:', origin);
  console.log('[Socket] 当前页面 port:', port);
  
  // 如果当前访问的是 localhost 且端口不是 4100，可能是通过 Vite 开发服务器访问
  // 此时应该连接到 4100 端口的服务器
  if ((origin.includes('localhost') || origin.includes('127.0.0.1')) && port && port !== '4100') {
    const socketUrl = `http://localhost:4100`;
    console.log('[Socket] 检测到非 4100 端口访问，使用服务器地址:', socketUrl);
    return socketUrl;
  }
  
  // 其他情况使用当前 origin（包括 ngrok 等远程访问）
  console.log('[Socket] 使用当前 origin 作为服务器地址:', origin);
  return origin;
};

const socketUrl = getSocketUrl();
console.log('[Socket] 最终使用的服务器地址:', socketUrl);
console.log('[Socket] 管理员模式:', isAdminMode);

// 在管理员模式下，不自动连接 socket
let socket = null;
if (!isAdminMode) {
  console.log('[Socket] 创建 Socket.IO 客户端实例...');
  socket = io(socketUrl, {
    path: '/socket.io',
    transports: ['polling', 'websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 5,
    timeout: 20000,
    // 添加额外的配置以确保连接正常
    forceNew: false,
    withCredentials: false,
  });
  console.log('[Socket] Socket.IO 客户端实例已创建:', socket ? '成功' : '失败');
  console.log('[Socket] Socket 对象类型:', typeof socket);
  console.log('[Socket] Socket 是否有 connect 方法:', typeof socket?.connect === 'function');
} else {
  console.log('[Socket] 管理员模式，跳过 Socket.IO 连接');
}

// 创建一个模拟的 socket 对象，避免代码报错
const mockSocket = {
  connected: false,
  id: null,
  on: () => {},
  off: () => {},
  emit: () => {},
  once: () => {},
  connect: () => {},
  disconnect: () => {},
};

const finalSocket = socket || mockSocket;

// 只在非管理员模式下添加监听
if (socket) {
  console.log('[Socket] 设置事件监听器...');
  
  socket.on('connect', () => {
    console.log('[Socket] ========== Socket 已连接 ==========');
    console.log('[Socket] Socket ID:', socket.id);
    console.log('[Socket] 连接状态:', socket.connected);
    console.log('[Socket] ====================================');
  });

  socket.on('disconnect', (reason) => {
    console.log('[Socket] Socket 断开连接，原因:', reason);
  });

  socket.on('connect_error', (error) => {
    console.error('========== Socket 连接错误 ==========');
    console.error('错误对象:', error);
    console.error('错误类型:', error.type);
    console.error('错误消息:', error.message);
    console.error('当前页面 URL:', window.location.href);
    console.error('当前页面 origin:', window.location.origin);
    console.error('当前页面 port:', window.location.port);
    console.error('Socket.IO 服务器地址:', socketUrl);
    console.error('Socket.IO 路径:', '/socket.io');
    console.error('Socket 连接状态:', socket.connected);
    console.error('Socket ID:', socket.id);
    console.error('=====================================');
    
    // 如果是连接超时或无法连接，提供诊断建议
    if (error.message && (error.message.includes('timeout') || error.message.includes('ECONNREFUSED'))) {
      console.error('诊断建议:');
      console.error('1. 确认服务器是否在 http://localhost:4100 运行');
      console.error('2. 检查浏览器控制台的 Network 标签页，查看 Socket.IO 请求是否失败');
      console.error('3. 如果通过 Vite 开发服务器访问，确保服务器地址配置正确');
      console.error('4. 尝试直接访问 http://localhost:4100 而不是开发服务器端口');
    }
  });
} else {
  console.log('管理员模式：Socket 连接已禁用');
}

export default finalSocket;

