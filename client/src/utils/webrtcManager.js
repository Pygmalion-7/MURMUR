import SimplePeer from 'simple-peer';
const Peer = SimplePeer.default || SimplePeer;

class WebRTCManager {
  constructor(socket, roomId, currentUserId) {
    this.socket = socket;
    this.roomId = roomId;
    this.currentUserId = currentUserId;
    this.currentSocketId = socket.id;
    this.peers = new Map(); // socketId -> peer instance
    this.streams = new Map(); // socketId -> MediaStream
    this.socketIdToUserId = new Map(); // socketId -> userId
    this.userIdToSocketId = new Map(); // userId -> socketId
    this.localStream = null;
    this.iceCandidates = new Map(); // socketId -> {host: [], srflx: [], relay: []}
  }

  // 设置本地视频流
  setLocalStream(stream) {
    // 检查流的轨道状态（视频和音频）
    const videoTracks = stream.getVideoTracks();
    const audioTracks = stream.getAudioTracks();
    
    console.log('设置本地流 - 轨道信息:', {
      videoTracks: videoTracks.length,
      audioTracks: audioTracks.length,
      totalTracks: stream.getTracks().length
    });
    
    videoTracks.forEach(track => {
      console.log('视频轨道状态:', {
        enabled: track.enabled,
        readyState: track.readyState,
        muted: track.muted
      });
    });
    
    audioTracks.forEach(track => {
      console.log('音频轨道状态:', {
        enabled: track.enabled,
        readyState: track.readyState,
        muted: track.muted
      });
    });
    
    this.localStream = stream;
    // 为所有已存在的连接添加流
    this.peers.forEach((peer, userId) => {
      if (peer && !peer.destroyed) {
        try {
          // 使用 replaceTrack 或 addStream 更新流
          // 对于 simple-peer，addStream 会替换整个流
          peer.addStream(stream);
          console.log('已为 peer 添加流:', userId, {
            hasVideo: videoTracks.length > 0,
            hasAudio: audioTracks.length > 0
          });
        } catch (err) {
          console.error('添加流到 peer 失败:', err);
        }
      }
    });
    
    // 再次检查轨道状态
    setTimeout(() => {
      videoTracks.forEach(track => {
        console.log('设置流后视频轨道状态:', {
          enabled: track.enabled,
          readyState: track.readyState
        });
      });
      audioTracks.forEach(track => {
        console.log('设置流后音频轨道状态:', {
          enabled: track.enabled,
          readyState: track.readyState
        });
      });
    }, 100);
  }

  // 移除本地视频流
  removeLocalStream() {
    if (this.localStream) {
      this.peers.forEach((peer) => {
        if (peer && !peer.destroyed) {
          // 移除流的所有轨道（但不停止轨道，因为可能还在其他地方使用）
          this.localStream.getTracks().forEach(track => {
            try {
              peer.removeTrack(track, this.localStream);
            } catch (e) {
              // 如果 removeTrack 不可用，只从 peer 中移除，不停止轨道
              console.log('无法从 peer 移除轨道:', e);
            }
          });
        }
      });
      // 注意：这里不停止轨道，因为轨道可能还在 video 元素中使用
      // 轨道的停止应该由调用者控制
    }
    this.localStream = null;
  }

  // 创建新的 Peer 连接
  createPeer(socketId, userId, initiator) {
    if (this.peers.has(socketId)) {
      return this.peers.get(socketId);
    }

    console.log('创建 Peer 连接:', { socketId, userId, initiator, hasLocalStream: !!this.localStream });

    // 构建配置对象
    // 配置 STUN 服务器以支持跨网络连接（不在同一 WiFi 下也能连接）
    
    // 构建 ICE 服务器列表
    const iceServers = [
      // Google 公共 STUN 服务器（多个以提高成功率）
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      // 备用 STUN 服务器
      { urls: 'stun:stun.stunprotocol.org:3478' },
      { urls: 'stun:stun.voiparound.com' },
      { urls: 'stun:stun.voipbuster.com' },
      { urls: 'stun:stun.voipstunt.com' }
    ];
    
    // 优先使用环境变量配置的 TURN 服务器（如果存在）
    const customTurnUrl = import.meta.env.VITE_TURN_SERVER_URL;
    const customTurnUsername = import.meta.env.VITE_TURN_USERNAME;
    const customTurnPassword = import.meta.env.VITE_TURN_PASSWORD;
    
    if (customTurnUrl && customTurnUsername && customTurnPassword) {
      console.log('使用自定义 TURN 服务器:', customTurnUrl);
      // 添加 UDP 版本
      iceServers.push({
        urls: customTurnUrl,
        username: customTurnUsername,
        credential: customTurnPassword
      });
      // 添加 TCP 版本（如果 URL 中没有指定 transport）
      if (!customTurnUrl.includes('transport=')) {
        iceServers.push({
          urls: customTurnUrl + '?transport=tcp',
          username: customTurnUsername,
          credential: customTurnPassword
        });
      }
    } else {
      // 如果没有配置自定义 TURN 服务器，使用免费的公共服务器
      // 注意：这些是公共服务器，可能不稳定，生产环境建议使用自己的 TURN 服务器
      // 推荐：注册 Metered.ca 获取免费 TURN 服务器凭据（https://www.metered.ca/tools/openrelay/）
      console.log('使用公共 TURN 服务器（建议配置自己的 TURN 服务器）');
      iceServers.push(
        // Open Relay Project（Metered.ca 提供的免费服务，优先使用）
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:80?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        // 备用 TURN 服务器
        {
          urls: 'turn:numb.viagenie.ca',
          credential: 'muazkh',
          username: 'webrtc@live.com'
        },
        {
          urls: 'turn:numb.viagenie.ca?transport=tcp',
          credential: 'muazkh',
          username: 'webrtc@live.com'
        }
      );
    }
    
    const peerConfig = {
      initiator: initiator,
      trickle: true, // 启用 trickle ICE，有助于更快建立连接
      config: {
        iceServers: iceServers,
        iceCandidatePoolSize: 10, // 预生成更多 ICE candidate，提高连接成功率
        iceTransportPolicy: 'all' // 允许使用所有传输方式（host, srflx, relay）
      }
    };

    // 只有在有本地流时才添加 stream
    if (this.localStream) {
      peerConfig.stream = this.localStream;
    }

    console.log('Peer 配置:', peerConfig);

    const peer = new Peer(peerConfig);

    peer.on('signal', (data) => {
      // simple-peer 的 signal 事件会发送 SDP offer/answer 或 ICE candidate
      // 统一使用 webrtc-signal 事件传输所有信令数据
      if (data.type === 'offer' || data.type === 'answer' || data.candidate) {
        console.log('========== 发送 WebRTC 信令 ==========');
        console.log('信令类型:', data.type || (data.candidate ? 'candidate' : 'unknown'));
        console.log('目标 socketId:', socketId);
        console.log('信令数据:', {
          type: data.type,
          hasCandidate: !!data.candidate,
          sdp: data.sdp ? data.sdp.substring(0, 100) + '...' : undefined
        });
        
        this.socket.emit('webrtc-signal', {
          roomId: this.roomId,
          signal: data,
          targetSocketId: socketId
        });
      }
    });

    peer.on('stream', (stream) => {
      console.log('========== 收到远程流 ==========');
      console.log('收到远程流:', { socketId, userId, stream });
      
      // 检查流的轨道
      const videoTracks = stream.getVideoTracks();
      const audioTracks = stream.getAudioTracks();
      console.log('远程流轨道详情:', {
        videoTracks: videoTracks.length,
        audioTracks: audioTracks.length,
        totalTracks: stream.getTracks().length
      });
      
      videoTracks.forEach((track, index) => {
        console.log(`视频轨道 ${index}:`, {
          enabled: track.enabled,
          readyState: track.readyState,
          muted: track.muted,
          id: track.id,
          label: track.label
        });
      });
      
      audioTracks.forEach((track, index) => {
        console.log(`音频轨道 ${index}:`, {
          enabled: track.enabled,
          readyState: track.readyState,
          muted: track.muted,
          id: track.id,
          label: track.label
        });
      });
      
      this.streams.set(socketId, stream);
      // 触发自定义事件通知组件，使用 userId
      window.dispatchEvent(new CustomEvent('webrtc-stream', {
        detail: { userId, socketId, stream }
      }));
    });

    peer.on('error', (err) => {
      console.error('========== WebRTC peer error ==========');
      console.error('WebRTC peer error:', { socketId, userId, err });
      console.error('错误详情:', {
        message: err.message,
        name: err.name,
        stack: err.stack
      });
      
      // 如果是连接失败，尝试重新连接
      if (err.message && err.message.includes('Connection failed')) {
        console.warn('连接失败，可能是 NAT 穿透问题。建议：');
        console.warn('1. 检查 STUN/TURN 服务器配置');
        console.warn('2. 如果使用严格 NAT，可能需要 TURN 服务器');
        console.warn('3. 尝试重新建立连接');
        
        // 延迟后尝试重新连接（最多重试 2 次）
        if (!this.peerRetryCount) {
          this.peerRetryCount = new Map();
        }
        const currentRetries = this.peerRetryCount.get(socketId) || 0;
        
        if (currentRetries < 2) {
          this.peerRetryCount.set(socketId, currentRetries + 1);
          
          console.log(`将在 3 秒后尝试重新连接 (第 ${currentRetries + 1} 次重试)...`);
          setTimeout(() => {
            if (this.peers.has(socketId)) {
              console.log('尝试重新连接到用户:', { socketId, userId });
              const oldPeer = this.peers.get(socketId);
              if (oldPeer && !oldPeer.destroyed) {
                oldPeer.destroy();
              }
              this.peers.delete(socketId);
              this.streams.delete(socketId);
              
              // 重新创建连接
              if (this.localStream) {
                this.connectToUser(socketId, userId);
              }
            }
          }, 3000);
        } else {
          console.error('已达到最大重试次数，停止重试');
          this.peerRetryCount.delete(socketId);
        }
      }
    });

    peer.on('close', () => {
      console.log('Peer 连接关闭:', { socketId, userId });
      this.peers.delete(socketId);
      this.streams.delete(socketId);
      this.iceCandidates.delete(socketId);
    });

    peer.on('connect', () => {
      console.log('========== Peer 连接建立 ==========');
      console.log('Peer 连接建立:', { socketId, userId });
      console.log('连接状态:', {
        hasLocalStream: !!this.localStream,
        localVideoTracks: this.localStream?.getVideoTracks().length || 0,
        localAudioTracks: this.localStream?.getAudioTracks().length || 0
      });
    });
    
    // 监听 ICE 连接状态变化（通过 RTCPeerConnection 的内部状态）
    // 注意：simple-peer 内部使用 RTCPeerConnection，我们可以通过 peer._pc 访问
    if (peer._pc) {
      peer._pc.addEventListener('iceconnectionstatechange', () => {
        const state = peer._pc.iceConnectionState;
        console.log('========== ICE 连接状态变化 ==========');
        console.log('ICE 连接状态:', { socketId, userId, state });
        
        if (state === 'failed') {
          console.error('ICE 连接失败！可能的原因：');
          console.error('1. 无法通过 STUN 服务器建立直接连接');
          console.error('2. TURN 服务器不可用或配置错误');
          console.error('3. 网络防火墙阻止了连接');
          console.error('4. 双方都在严格的 NAT 后面');
        } else if (state === 'disconnected') {
          console.warn('ICE 连接断开:', { socketId, userId });
        } else if (state === 'connected' || state === 'completed') {
          console.log('✅ ICE 连接成功！', { socketId, userId, state });
        }
      });
      
      peer._pc.addEventListener('icegatheringstatechange', () => {
        const state = peer._pc.iceGatheringState;
        console.log('ICE gathering 状态:', { socketId, userId, state });
      });
      
      // 初始化 candidate 统计
      if (!this.iceCandidates.has(socketId)) {
        this.iceCandidates.set(socketId, { host: [], srflx: [], relay: [] });
      }
      
      peer._pc.addEventListener('icecandidate', (event) => {
        if (event.candidate) {
          const candidate = event.candidate;
          const candidateType = candidate.type; // 'host', 'srflx', 'relay'
          const isRelay = candidateType === 'relay';
          
          // 记录 candidate
          const candidates = this.iceCandidates.get(socketId);
          if (candidates) {
            candidates[candidateType].push(candidate);
          }
          
          console.log('========== 收到 ICE candidate ==========');
          console.log('ICE candidate:', {
            socketId,
            userId,
            candidate: candidate.candidate,
            type: candidateType,
            isRelay: isRelay,
            protocol: candidate.protocol,
            address: candidate.address,
            port: candidate.port
          });
          
          if (isRelay) {
            console.log('✅ 使用 TURN 服务器（中继）！这有助于跨网络连接');
          } else if (candidateType === 'srflx') {
            console.log('✅ 使用 STUN 服务器（服务器反射）');
          } else if (candidateType === 'host') {
            console.log('ℹ️ 使用本地候选（host）');
          }
          
          // 显示当前 candidate 统计
          if (candidates) {
            console.log('当前 candidate 统计:', {
              host: candidates.host.length,
              srflx: candidates.srflx.length,
              relay: candidates.relay.length,
              total: candidates.host.length + candidates.srflx.length + candidates.relay.length
            });
            
            // 如果没有收到 relay candidate，发出警告
            if (candidates.relay.length === 0 && candidates.srflx.length === 0) {
              console.warn('⚠️ 警告：只收到 host candidate，没有 STUN/TURN candidate！');
              console.warn('跨网络连接可能会失败。请检查：');
              console.warn('1. STUN/TURN 服务器是否可访问');
              console.warn('2. 网络防火墙是否阻止了连接');
              console.warn('3. TURN 服务器配置是否正确');
            }
          }
        } else {
          console.log('========== ICE candidate gathering 完成 ==========');
          const candidates = this.iceCandidates.get(socketId);
          if (candidates) {
            console.log('最终 candidate 统计:', {
              socketId,
              userId,
              host: candidates.host.length,
              srflx: candidates.srflx.length,
              relay: candidates.relay.length,
              total: candidates.host.length + candidates.srflx.length + candidates.relay.length
            });
            
            if (candidates.relay.length === 0 && candidates.srflx.length === 0) {
              console.error('❌ 严重问题：没有收到任何 STUN/TURN candidate！');
              console.error('这意味着无法进行跨网络连接。');
              console.error('建议：');
              console.error('1. 检查 TURN 服务器是否可用');
              console.error('2. 检查网络防火墙设置');
              console.error('3. 考虑使用自己的 TURN 服务器');
            } else if (candidates.relay.length === 0) {
              console.warn('⚠️ 没有收到 TURN relay candidate，可能无法穿透严格 NAT');
            }
          }
        }
      });
    }
    
    // 监听 track 事件（simple-peer 可能通过 track 事件发送单个轨道）
    peer.on('track', (track, stream) => {
      console.log('========== 收到 track 事件 ==========');
      console.log('收到 track:', { socketId, userId, track, stream });
      console.log('Track 类型:', track.kind, 'Track ID:', track.id);
      
      // 如果收到 track，需要合并到流中
      if (track.kind === 'video' || track.kind === 'audio') {
        // 检查是否已经有这个用户的流
        let existingStream = this.streams.get(socketId);
        if (!existingStream) {
          existingStream = new MediaStream();
          this.streams.set(socketId, existingStream);
        }
        
        // 添加轨道到流
        existingStream.addTrack(track);
        console.log('已添加轨道到流:', {
          kind: track.kind,
          streamTracks: existingStream.getTracks().length
        });
        
        // 触发流更新事件
        window.dispatchEvent(new CustomEvent('webrtc-stream', {
          detail: { userId, socketId, stream: existingStream }
        }));
      }
    });

    this.peers.set(socketId, peer);
    this.socketIdToUserId.set(socketId, userId);
    this.userIdToSocketId.set(userId, socketId);
    return peer;
  }

  // 处理收到的信令（统一处理 offer、answer、candidate）
  handleSignal(fromSocketId, fromUserId, signal) {
    console.log('========== 收到 WebRTC 信令 ==========');
    console.log('收到信令:', { fromSocketId, fromUserId, signalType: signal.type || (signal.candidate ? 'candidate' : 'unknown') });
    
    const peer = this.peers.get(fromSocketId);
    
    if (signal.type === 'offer') {
      // 如果是 offer，创建新的 peer（作为接收方）
      if (!peer) {
        console.log('收到 offer，创建新 peer:', { fromSocketId, fromUserId });
        const newPeer = this.createPeer(fromSocketId, fromUserId, false);
        newPeer.signal(signal);
      } else {
        console.warn('收到 offer 但 peer 已存在，使用现有 peer');
        peer.signal(signal);
      }
    } else if (signal.type === 'answer') {
      // 如果是 answer，应该已经有 peer 了
      if (peer) {
        console.log('收到 answer，应用信令');
        peer.signal(signal);
      } else {
        console.warn('收到 answer 但找不到对应的 peer:', fromSocketId);
      }
    } else if (signal.candidate) {
      // 如果是 ICE candidate
      if (peer) {
        console.log('收到 ICE candidate，应用信令');
        peer.signal(signal);
      } else {
        console.warn('收到 ICE candidate 但找不到对应的 peer:', fromSocketId);
      }
    } else {
      console.warn('未知的信令类型:', signal);
    }
  }

  // 连接到新用户
  connectToUser(socketId, userId) {
    if (socketId === this.currentSocketId) {
      console.log('不能连接到自己');
      return;
    }
    if (this.peers.has(socketId)) {
      console.log('已经连接到该用户:', socketId);
      return;
    }

    console.log('连接到用户:', { socketId, userId, hasLocalStream: !!this.localStream });
    const peer = this.createPeer(socketId, userId, true);
  }

  // 断开与用户的连接
  disconnectFromUser(socketId, userId) {
    const peer = this.peers.get(socketId);
    if (peer) {
      console.log('断开连接:', { socketId, userId });
      peer.destroy();
      this.peers.delete(socketId);
      this.streams.delete(socketId);
      this.socketIdToUserId.delete(socketId);
      if (userId) {
        this.userIdToSocketId.delete(userId);
      }
    }
  }

  // 获取用户的视频流
  getStream(socketId) {
    return this.streams.get(socketId);
  }

  // 测试 TURN 服务器连接
  async testTURNServer() {
    console.log('========== 测试 TURN 服务器连接 ==========');
    console.log('ℹ️ 提示: 这是诊断性测试，某些服务器超时是正常的');
    console.log('ℹ️ 即使测试失败，STUN 服务器仍可用，基本功能不受影响');
    console.log('开始时间:', new Date().toLocaleTimeString());
    
    const testServers = [
      {
        urls: 'turn:openrelay.metered.ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:openrelay.metered.ca:443',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:openrelay.metered.ca:443?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:numb.viagenie.ca',
        credential: 'muazkh',
        username: 'webrtc@live.com'
      }
    ];
    
    const results = [];
    
    for (const server of testServers) {
      let pc = null;
      let timeoutId = null;
      const startTime = Date.now();
      const candidates = [];
      
      try {
        console.log(`\n🔍 测试服务器: ${server.urls}`);
        pc = new RTCPeerConnection({ iceServers: [server] });
        const dataChannel = pc.createDataChannel('test');
        
        const promise = new Promise((resolve, reject) => {
          // 增加超时时间到 15 秒，给服务器更多响应时间
          timeoutId = setTimeout(() => {
            pc.close();
            reject(new Error('超时（15秒）- 服务器可能不可用或网络延迟较高'));
          }, 15000);
          
          let hasRelayCandidate = false;
          let gatheringComplete = false;
          
          pc.onicecandidate = (event) => {
            if (event.candidate) {
              const candidate = event.candidate;
              candidates.push({
                type: candidate.type,
                protocol: candidate.protocol,
                address: candidate.address,
                port: candidate.port,
                candidate: candidate.candidate
              });
              
              // 检查是否是 relay 类型的候选
              if (candidate.type === 'relay' || 
                  (candidate.candidate && candidate.candidate.includes('relay'))) {
                hasRelayCandidate = true;
                console.log(`  ✅ 发现 relay 候选: ${candidate.type} - ${candidate.address}:${candidate.port}`);
                if (!gatheringComplete) {
                  clearTimeout(timeoutId);
                  gatheringComplete = true;
                  resolve({ success: true, hasRelay: true, candidates });
                }
              } else {
                console.log(`  ℹ️  候选: ${candidate.type} - ${candidate.address}:${candidate.port}`);
              }
            } else {
              // ICE gathering 完成
              gatheringComplete = true;
              clearTimeout(timeoutId);
              resolve({ success: true, hasRelay: hasRelayCandidate, candidates });
            }
          };
          
          // 监听 ICE gathering state 变化
          pc.onicegatheringstatechange = () => {
            console.log(`  📊 ICE Gathering 状态: ${pc.iceGatheringState}`);
            if (pc.iceGatheringState === 'complete' && !gatheringComplete) {
              gatheringComplete = true;
              clearTimeout(timeoutId);
              resolve({ success: true, hasRelay: hasRelayCandidate, candidates });
            }
          };
        });
        
        // 创建 offer 并设置本地描述以触发 ICE gathering
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        
        const result = await promise;
        const duration = Date.now() - startTime;
        
        results.push({
          server: server.urls,
          success: result.success,
          hasRelay: result.hasRelay,
          duration: `${duration}ms`,
          candidatesCount: candidates.length,
          candidates: candidates
        });
        
        if (result.hasRelay) {
          console.log(`✅ TURN 服务器可用: ${server.urls} (耗时: ${duration}ms)`);
        } else {
          console.warn(`⚠️ TURN 服务器可能不可用: ${server.urls} (耗时: ${duration}ms, 候选数: ${candidates.length})`);
        }
        
        if (pc) {
          pc.close();
        }
      } catch (err) {
        const duration = Date.now() - startTime;
        // 超时是正常情况，使用警告而不是错误
        if (err.message.includes('超时')) {
          console.warn(`⏱️ TURN 服务器测试超时: ${server.urls} (耗时: ${duration}ms) - 这是正常的，服务器可能暂时不可用`);
        } else {
          console.error(`❌ TURN 服务器测试失败: ${server.urls} (耗时: ${duration}ms)`, err.message);
        }
        
        results.push({
          server: server.urls,
          success: false,
          hasRelay: false,
          duration: `${duration}ms`,
          error: err.message,
          candidatesCount: candidates.length,
          candidates: candidates
        });
        
        if (pc) {
          pc.close();
        }
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    }
    
    // 输出测试总结
    console.log('\n========== 测试总结 ==========');
    const workingServers = results.filter(r => r.hasRelay);
    const failedServers = results.filter(r => !r.success);
    
    console.log(`总计: ${results.length} 个服务器`);
    console.log(`✅ 可用: ${workingServers.length} 个`);
    console.log(`❌ 失败: ${failedServers.length} 个`);
    
    if (workingServers.length > 0) {
      console.log('\n可用的服务器:');
      workingServers.forEach(r => {
        console.log(`  ✅ ${r.server} (${r.duration})`);
      });
    }
    
    if (failedServers.length > 0) {
      console.log('\n失败的服务器:');
      failedServers.forEach(r => {
        console.log(`  ❌ ${r.server} - ${r.error || '未找到 relay 候选'}`);
      });
    }
    
    console.log('========== 测试完成 ==========\n');
    
    return results;
  }

  // 清理所有连接
  cleanup() {
    this.peers.forEach((peer) => {
      if (peer && !peer.destroyed) {
        peer.destroy();
      }
    });
    this.peers.clear();
    this.streams.clear();
    this.iceCandidates.clear();
    
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }
  }
}

export default WebRTCManager;

