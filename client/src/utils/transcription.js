/**
 * 自动转录模块（优化版）
 * 使用 Google Web Speech API（浏览器原生 API）
 * 转录功能一直开启，当用户开启麦克风后开始识别
 * 
 * 优化内容：
 * - 改进错误处理和重试机制
 * - 添加防抖优化 UI 更新
 * - 增强状态管理
 * - 优化文本处理
 * - 添加配置选项
 */

// 模块加载日志已禁用，减少控制台噪音

// ========== 配置选项 ==========
const CONFIG = {
  // 默认语言
  defaultLanguage: 'zh-CN',
  // 自动重启延迟（毫秒）- 减少到 50ms，快速重启以保持持续识别
  restartDelay: 50,
  // 网络错误重试延迟（毫秒）
  networkRetryDelay: 2000,
  // 最大重试次数
  maxRetries: 3,
  // UI 更新防抖延迟（毫秒）
  uiUpdateDebounce: 100,
  // 是否启用详细日志
  verboseLogging: false
};

// ========== 状态管理 ==========
let recognition = null;
let isRecording = false;
let isInitialized = false;
let isManuallyStopped = false; // 标记是否被手动停止（防止自动重启）
let liveText = ''; // 当前句子的实时文本（interim 结果）
let finalLines = []; // 已完成的句子数组，格式: { speaker: string, text: string, userId: string, timestamp: number }
let microphone = null; // 音频流引用（用于检查麦克风状态）
let retryCount = 0; // 当前重试次数
let restartTimeoutId = null; // 重启定时器 ID
let uiUpdateTimeoutId = null; // UI 更新防抖定时器 ID
let monitoringIntervalId = null; // 监控定时器 ID（用于定期检查识别状态）
let lastResultTime = null; // 上次收到识别结果的时间

// 回调函数，用于通知外部更新 UI
let onTranscriptUpdate = null;
let currentUserInfo = null; // 当前用户信息
let socket = null; // Socket.IO 实例，用于广播转录结果
let isAdminModeOverride = null; // 管理员模式覆盖（如果设置，优先使用此值）

/**
 * 检查浏览器是否支持 Web Speech API
 * @returns {boolean} 是否支持
 */
function checkSpeechRecognitionSupport() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    transcriptionError('❌ 浏览器不支持 Web Speech API');
    transcriptionError('支持的浏览器: Chrome, Edge, Safari (iOS 14.5+)');
    return false;
  }
  return true;
}

/**
 * 日志输出（带条件控制和统一前缀）
 * @param {...any} args - 日志参数
 */
function log(...args) {
  if (CONFIG.verboseLogging) {
    console.log('[转录]', ...args);
  }
}

/**
 * 转录日志（始终输出，带统一前缀）
 * @param {...any} args - 日志参数
 */
function transcriptionLog(...args) {
  console.log('[转录]', ...args);
}

/**
 * 转录错误日志（始终输出，带统一前缀）
 * @param {...any} args - 日志参数
 */
function transcriptionError(...args) {
  console.error('[转录]', ...args);
}

/**
 * 转录警告日志（始终输出，带统一前缀）
 * @param {...any} args - 日志参数
 */
function transcriptionWarn(...args) {
  console.warn('[转录]', ...args);
}

/**
 * 清理文本（去除多余空格和标点）
 * @param {string} text - 原始文本
 * @returns {string} 清理后的文本
 */
function cleanText(text) {
  if (!text) return '';
  return text
    .trim()
    .replace(/\s+/g, ' ') // 多个空格替换为单个
    .replace(/[。，、；：！？]+/g, (match) => match[0]); // 多个标点替换为单个
}

/**
 * 检查麦克风是否激活
 * @returns {boolean}
 */
function hasActiveMicrophone() {
  if (!microphone) {
    log('hasActiveMicrophone: microphone 变量不存在');
    return false;
  }
  
  try {
    const audioTracks = microphone.getAudioTracks();
    log('hasActiveMicrophone: 音频轨道数量:', audioTracks.length);
    
    if (audioTracks.length === 0) {
      log('hasActiveMicrophone: 没有音频轨道');
      return false;
    }
    
    // 检查是否有至少一个启用的活跃轨道
    const hasActiveTrack = audioTracks.some(track => {
      const isActive = track.enabled && track.readyState === 'live';
      log(`hasActiveMicrophone: 轨道 ${track.id}:`, {
        enabled: track.enabled,
        readyState: track.readyState,
        isActive
      });
      return isActive;
    });
    
    log('hasActiveMicrophone: 结果:', hasActiveTrack);
    return hasActiveTrack;
  } catch (error) {
    transcriptionError('检查麦克风状态时出错:', error);
    return false;
  }
}

/**
 * 启动监控机制：定期检查识别是否还在运行
 */
function startMonitoring() {
  // 清除旧的监控定时器
  if (monitoringIntervalId) {
    clearInterval(monitoringIntervalId);
    monitoringIntervalId = null;
  }
  
  log('启动识别状态监控...');
  
  // 每 1 秒检查一次识别状态（更积极的监控）
  monitoringIntervalId = setInterval(() => {
    if (!recognition || isManuallyStopped) {
      // 如果识别器不存在或已被手动停止，停止监控
      stopMonitoring();
      return;
    }
    
    // 检查识别是否还在运行
    // 如果 isRecording 为 false，说明识别可能已停止
    if (!isRecording) {
      log('监控检测到识别可能已停止，尝试重启...');
      
      // 立即重启，保持持续识别
      if (recognition && !isManuallyStopped && !isRecording) {
        try {
          log('监控触发立即重启识别...');
          recognition.start();
          log('监控触发重启成功');
        } catch (error) {
          if (error.name !== 'InvalidStateError') {
            transcriptionError('❌ 监控触发重启失败:', error);
            // 如果失败，延迟后重试
            setTimeout(() => {
              if (recognition && !isManuallyStopped && !isRecording) {
                try {
                  recognition.start();
                  log('监控触发重启重试成功');
                } catch (e) {
                  if (e.name !== 'InvalidStateError') {
                    transcriptionError('❌ 监控触发重启重试失败:', e);
                  }
                }
              }
            }, 200);
          } else {
            log('识别已在运行中，更新 isRecording 标志');
            isRecording = true;
          }
        }
      }
    } else {
      // 识别仍在运行，更新上次结果时间（用于检测长时间无结果的情况）
      // 如果超过 10 秒没有收到结果，可能是识别已停止但没有触发 onend
      if (lastResultTime && Date.now() - lastResultTime > 10000) {
        log('监控检测到长时间未收到识别结果（超过 10 秒），检查识别状态...');
        // 这里不主动重启，因为可能是正常的静音期
        // 但如果 isRecording 为 false，说明识别已停止
        if (!isRecording) {
          log('识别已停止但未触发 onend，尝试重启...');
          setTimeout(() => {
            if (recognition && !isManuallyStopped && !isRecording) {
              try {
                recognition.start();
                log('长时间无结果后重启成功');
              } catch (error) {
                if (error.name !== 'InvalidStateError') {
                  transcriptionError('❌ 长时间无结果后重启失败:', error);
                }
              }
            }
          }, 300);
        }
      }
    }
  }, 1000); // 每 1 秒检查一次（更积极的监控）
}

/**
 * 停止监控机制
 */
function stopMonitoring() {
  if (monitoringIntervalId) {
    clearInterval(monitoringIntervalId);
    monitoringIntervalId = null;
    log('停止识别状态监控');
  }
}

/**
 * 初始化自动转录
 * @param {Function} updateCallback - 更新回调函数，参数: { liveText, finalLines }
 * @param {Object} userInfo - 用户信息，包含 userId、label 和 roomId
 * @param {MediaStream} existingAudioStream - 可选的现有音频流（用于检查麦克风状态）
 * @param {Object} socketInstance - Socket.IO 实例，用于广播转录结果
 * @param {Object} options - 配置选项 { language?: string, verbose?: boolean }
 */
export function initAutoTranscription(
  updateCallback, 
  userInfo = null, 
  existingAudioStream = null, 
  socketInstance = null,
  options = {}
) {
  transcriptionLog('========== initAutoTranscription 被调用 ==========');
  transcriptionLog('参数:', {
    hasCallback: !!updateCallback,
    hasUserInfo: !!userInfo,
    hasAudioStream: !!existingAudioStream,
    hasSocket: !!socketInstance,
    options: options
  });
  
  // 检查浏览器支持
  if (!checkSpeechRecognitionSupport()) {
    transcriptionError('无法初始化转录：浏览器不支持 Web Speech API');
    return false;
  }
  
  transcriptionLog('✅ 浏览器支持检查通过');

  // 应用配置选项
  if (options.verbose !== undefined) {
    CONFIG.verboseLogging = options.verbose;
  }
  
  // 设置管理员模式覆盖（如果通过 options 传递）
  if (options.isAdminMode !== undefined) {
    isAdminModeOverride = options.isAdminMode;
    transcriptionLog('✅ 管理员模式已通过 options 设置:', isAdminModeOverride);
  }

  // 先设置回调函数和用户信息（确保在清理旧实例之前设置好，避免回调函数为空）
  // 这样可以避免在清理和重新设置之间的时间窗口内，旧识别器的延迟回调找不到回调函数
  onTranscriptUpdate = updateCallback;
  currentUserInfo = userInfo;
  socket = socketInstance;
  
  transcriptionLog('✅ 回调函数和用户信息已设置:', {
    hasCallback: !!updateCallback,
    hasUserInfo: !!userInfo,
    hasSocket: !!socketInstance,
    socketConnected: socketInstance?.connected,
    userId: userInfo?.userId,
    roomId: userInfo?.roomId
  });
  
  // 调试日志：检查参数是否正确传递
  transcriptionLog('参数检查:', {
    hasCallback: !!updateCallback,
    hasUserInfo: !!userInfo,
    userId: userInfo?.userId,
    label: userInfo?.label,
    roomId: userInfo?.roomId,
    hasSocket: !!socketInstance,
    socketConnected: socketInstance?.connected
  });

  // 强制重新创建识别器实例：每次调用都清理旧实例
  if (isInitialized && recognition) {
    transcriptionLog('========== 强制重新创建识别器实例 ==========');
    transcriptionLog('清理旧实例（回调函数已预先设置）');
    stopRecognition(true); // 传递 true 表示手动停止，防止自动重启
    
    // 清除所有定时器
    if (restartTimeoutId) {
      clearTimeout(restartTimeoutId);
      restartTimeoutId = null;
    }
    if (uiUpdateTimeoutId) {
      clearTimeout(uiUpdateTimeoutId);
      uiUpdateTimeoutId = null;
    }
    
    // 移除旧识别器的事件监听器并销毁实例
    if (recognition) {
      try {
        // 尝试停止识别器（如果还在运行）
        recognition.stop();
      } catch (e) {
        // 忽略错误，可能已经停止
      }
      
      // 移除所有事件监听器
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      
      // 销毁旧实例
      recognition = null;
      transcriptionLog('✅ 旧识别器实例已销毁');
    }
    
    // 重置识别相关状态（但保留回调函数、用户信息和socket）
    microphone = null;
    isInitialized = false;
    isManuallyStopped = false; // 重置手动停止标志
    retryCount = 0;
    liveText = '';
    finalLines = [];
    
    transcriptionLog('✅ 旧实例清理完成，准备创建新实例');
  }

  // 创建新的 SpeechRecognition 实例（每次打开麦克风都会创建新实例）
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  transcriptionLog('========== 创建新的 SpeechRecognition 实例 ==========');
  
  // 确保清除手动停止标志（创建新实例时应该允许启动）
  isManuallyStopped = false;
  
  recognition = new SpeechRecognition();
  transcriptionLog('✅ 新 SpeechRecognition 实例创建成功');
  transcriptionLog('实例 ID:', recognition ? '已创建' : '创建失败');

  // 配置识别参数
  recognition.continuous = true; // 持续识别 - 关键设置，确保识别不会在一句话后停止
  recognition.interimResults = true; // 返回中间结果
  recognition.lang = options.language || CONFIG.defaultLanguage; // 支持自定义语言
  
  // 重要：即使设置了 continuous = true，某些浏览器在识别完一句话后仍可能停止
  // 因此我们需要在收到最终结果后主动检查并重启（见 onresult 事件处理）

  // 识别开始事件
  recognition.onstart = () => {
    transcriptionLog('========== ✅ 语音识别已开始 ==========');
    transcriptionLog('isRecording 设置为 true');
    
    // 清除手动停止标志（识别已成功启动）
    isManuallyStopped = false;
    
    // 检查回调函数是否已设置
    if (!onTranscriptUpdate) {
      transcriptionWarn('⚠️ 识别已开始，但回调函数不存在，可能初始化未完成');
      transcriptionWarn('当前状态:', {
        hasCallback: false,
        hasUserInfo: !!currentUserInfo,
        userId: currentUserInfo?.userId,
        roomId: currentUserInfo?.roomId,
        hasSocket: !!socket,
        socketConnected: socket?.connected
      });
      // 仍然设置 isRecording，但不通知外部
      isRecording = true;
      retryCount = 0;
      return;
    }
    
    isRecording = true;
    retryCount = 0; // 重置重试计数
    lastResultTime = Date.now(); // 重置上次结果时间
    
    // 启动监控机制：定期检查识别是否还在运行
    startMonitoring();
    
    // 通知外部识别已开始
    onTranscriptUpdate({
      liveText: '',
      finalLines: [...finalLines],
      status: 'started'
    });
  };

  // 识别结果事件
  recognition.onresult = (event) => {
    transcriptionLog('========== 🎤 收到识别结果 ==========');
    transcriptionLog('resultIndex:', event.resultIndex);
    transcriptionLog('results.length:', event.results.length);
    
    // 检查回调函数和用户信息是否已设置
    if (!onTranscriptUpdate) {
      transcriptionWarn('⚠️ 识别结果收到，但回调函数不存在，可能初始化未完成');
      transcriptionWarn('当前状态:', {
        hasCallback: false,
        hasUserInfo: !!currentUserInfo,
        userId: currentUserInfo?.userId,
        roomId: currentUserInfo?.roomId,
        hasSocket: !!socket,
        socketConnected: socket?.connected
      });
      return; // 直接返回，不处理结果
    }
    
    let interimTranscript = '';
    let finalTranscript = '';

    // 遍历所有识别结果
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0]?.transcript || '';
      
      log(`结果 ${i}:`, {
        transcript: transcript,
        isFinal: result.isFinal,
        confidence: result[0]?.confidence
      });
      
      if (result.isFinal) {
        // 最终结果
        finalTranscript += transcript;
      } else {
        // 中间结果
        interimTranscript += transcript;
      }
    }

    // 更新实时文本（中间结果）
    if (interimTranscript) {
      const cleanedInterim = cleanText(interimTranscript);
      transcriptionLog('🔄 中间结果:', cleanedInterim);
      if (cleanedInterim !== liveText) {
        liveText = cleanedInterim;
        log('✅ 更新 liveText:', liveText);
        debouncedUpdateUI();
      }
    }

    // 处理最终结果
    if (finalTranscript) {
      const cleanedFinal = cleanText(finalTranscript);
      transcriptionLog('✅ 最终结果:', cleanedFinal);
      if (cleanedFinal) {
        const transcriptItem = {
          speaker: currentUserInfo?.label || '?',
          text: cleanedFinal,
          userId: currentUserInfo?.userId || null,
          timestamp: Date.now()
        };
        
        finalLines.push(transcriptItem);
        liveText = '';
        transcriptionLog('✅ 添加转录项:', transcriptItem);
        log('当前 finalLines 数量:', finalLines.length);
        debouncedUpdateUI();

        // 检查是否是管理员模式
        // 优先使用通过 options 传递的 isAdminMode，否则检查 URL 和 localStorage
        const isAdminMode = isAdminModeOverride !== null 
          ? isAdminModeOverride 
          : (window.location.search.includes('admin=true') || localStorage.getItem('adminMode') === 'true');
        
        // 通过 userAction 发送转写更新（类似聊天消息的逻辑，确保广播到所有客户端）
        // 调试：检查发送条件
        transcriptionLog('========== 准备发送转写更新 ==========');
        transcriptionLog('发送条件检查:', {
          isAdminMode: isAdminMode,
          hasSocket: !!socket,
          socketConnected: socket?.connected,
          socketId: socket?.id,
          hasRoomId: !!currentUserInfo?.roomId,
          roomId: currentUserInfo?.roomId,
          userId: currentUserInfo?.userId,
          label: currentUserInfo?.label,
          currentUserInfo: currentUserInfo, // 完整对象
          textLength: cleanedFinal.length,
          textPreview: cleanedFinal.substring(0, 50)
        });
        
        // 详细检查每个条件
        if (isAdminMode) {
          transcriptionWarn('⚠️ 管理员模式，不发送转写更新');
        }
        if (!socket) {
          transcriptionError('❌ Socket 不存在');
        } else if (!socket.connected) {
          transcriptionError('❌ Socket 未连接，状态:', socket.connected);
        }
        if (!currentUserInfo) {
          transcriptionError('❌ currentUserInfo 不存在');
        } else if (!currentUserInfo.roomId) {
          transcriptionError('❌ currentUserInfo.roomId 不存在，currentUserInfo:', currentUserInfo);
        }
        
        if (!isAdminMode && socket && socket.connected && currentUserInfo?.roomId) {
          // 生成唯一的 segmentId 用于精确去重
          const timestamp = Date.now();
          const segmentId = `${currentUserInfo.userId}_${timestamp}_${Math.random().toString(36).substr(2, 9)}`;
          
          const transcriptionPayload = {
            roomId: currentUserInfo.roomId,
            participantId: currentUserInfo.userId,
            type: 'completed',
            text: cleanedFinal,
            speaker: currentUserInfo.label || '?',
            userId: currentUserInfo.userId,
            timestamp: timestamp,
            segmentId: segmentId,
            isFinal: true
          };
          
          transcriptionLog('📢 发送转录更新到服务器 (通过 userAction):', {
            roomId: transcriptionPayload.roomId,
            participantId: transcriptionPayload.participantId,
            type: transcriptionPayload.type,
            speaker: transcriptionPayload.speaker,
            textLength: transcriptionPayload.text.length,
            textPreview: transcriptionPayload.text.substring(0, 50),
            socketConnected: socket.connected,
            socketId: socket.id
          });
          
          // 使用 userAction 发送转写更新（与聊天消息相同的逻辑）
          socket.emit('userAction', {
            roomId: currentUserInfo.roomId,
            type: 'TRANSCRIPTION_UPDATE',
            payload: {
              transcription: transcriptionPayload
            }
          }, (response) => {
            if (response && response.success) {
              transcriptionLog('✅ 转录更新已通过 userAction 发送，服务器响应:', response);
            } else {
              transcriptionWarn('⚠️ 转录更新发送失败:', response?.message || 'Unknown error', response);
            }
          });
          
          // 添加发送确认日志
          transcriptionLog('📤 userAction 事件已发出，等待服务器响应...');
        } else {
          // 详细记录为什么没有发送
          transcriptionWarn('⚠️ 转写更新未发送，原因:', {
            isAdminMode: isAdminMode ? '管理员模式（不发送）' : '否',
            hasSocket: socket ? '是' : '否',
            socketConnected: socket?.connected ? '是' : '否',
            hasRoomId: currentUserInfo?.roomId ? '是' : '否',
            userId: currentUserInfo?.userId || '未设置',
            label: currentUserInfo?.label || '未设置'
          });
        }
      }
      
      // 关键修复：在收到最终结果后，立即主动重启识别，确保持续运行
      // 即使设置了 continuous = true，某些浏览器在识别完一句话后仍可能停止
      // 因此我们在收到最终结果后立即重启，而不是等待检测到停止
      // 这样可以确保识别一句话完成后立即继续运行，不会停止
      transcriptionLog('🔄 收到最终结果，立即重启识别以保持持续运行...');
      
      // 使用很短的延迟，确保识别器完全处理完当前结果
      setTimeout(() => {
        if (recognition && !isManuallyStopped) {
          try {
            // 无论 isRecording 状态如何，都尝试重启
            // 如果识别已在运行，会抛出 InvalidStateError，我们可以忽略
            transcriptionLog('🚀 立即重启识别（确保持续运行）...');
            recognition.start();
            transcriptionLog('✅ 立即重启识别成功，识别将继续运行');
            // 更新状态标志
            isRecording = true;
          } catch (error) {
            if (error.name === 'InvalidStateError') {
              // 识别已在运行中，这是正常的，说明 continuous 模式正常工作
              transcriptionLog('✅ 识别已在运行中（continuous 模式正常工作），无需重启');
              isRecording = true;
            } else {
              transcriptionError('❌ 立即重启识别失败:', error);
              // 如果失败，检查状态并重试
              if (!isRecording) {
                transcriptionLog('⏳ 识别已停止，稍后重试重启...');
                setTimeout(() => {
                  if (recognition && !isManuallyStopped && !isRecording) {
                    try {
                      recognition.start();
                      transcriptionLog('✅ 重试重启识别成功');
                      isRecording = true;
                    } catch (e) {
                      if (e.name !== 'InvalidStateError') {
                        transcriptionError('❌ 重试重启识别失败:', e);
                      } else {
                        transcriptionLog('识别已在运行中');
                        isRecording = true;
                      }
                    }
                  }
                }, 100);
              }
            }
          }
        }
      }, 50); // 很短的延迟，快速重启
    }
    
    log('====================================');
  };

  // 识别错误事件
  recognition.onerror = (event) => {
    const error = event.error;
    transcriptionError('❌ 语音识别错误:', error);
    
    // 根据错误类型处理
    switch (error) {
      case 'no-speech':
        // 没有检测到语音，继续识别（这是正常的，不需要处理）
        log('未检测到语音，继续监听...');
        return; // 不改变状态，继续识别

      case 'audio-capture':
        transcriptionError('❌ 无法捕获音频，请检查麦克风权限和连接');
        isRecording = false;
        handleError('audio-capture', '无法访问麦克风，请检查设备连接和权限设置');
        break;

      case 'not-allowed':
        transcriptionError('❌ 麦克风权限被拒绝，请允许麦克风访问');
        isRecording = false;
        handleError('not-allowed', '麦克风权限被拒绝，请在浏览器设置中允许麦克风访问');
        break;

      case 'network':
        transcriptionError('❌ 网络错误，尝试重新连接');
        isRecording = false;
        handleNetworkError();
        break;

      case 'aborted':
        // 识别被中止（可能是手动停止、被其他操作中断或浏览器内部原因）
        transcriptionLog('⚠️ 识别已中止');
        transcriptionLog('isManuallyStopped:', isManuallyStopped);
        transcriptionLog('recognition 存在:', !!recognition);
        isRecording = false;
        
        // 如果被手动停止，不自动重启
        if (isManuallyStopped) {
          transcriptionLog('识别被手动停止，不自动重启（aborted）');
          isManuallyStopped = false; // 重置标志
          break;
        }
        
        // 如果识别器存在，尝试自动重启（持续识别模式）
        // 不依赖 hasActiveMicrophone()，因为识别器存在说明之前是成功启动的
        if (recognition) {
          transcriptionLog('识别器存在，将在延迟后自动重启识别（aborted）...');
          setTimeout(() => {
            // 再次检查是否被手动停止（可能在延迟期间被停止）
            if (isManuallyStopped) {
              transcriptionLog('延迟期间识别被手动停止，取消自动重启（aborted）');
              isManuallyStopped = false;
              return;
            }
            
            // 再次检查识别器是否存在
            if (!recognition) {
              transcriptionWarn('⚠️ 延迟后识别器不存在，取消自动重启（aborted）');
              return;
            }
            
            // 尝试重启识别（带重试机制）
            let retryCount = 0;
            const maxRetries = 3;
            const retryDelay = 200;
            
            const attemptRestart = () => {
              try {
                transcriptionLog(`🚀 尝试自动重启识别（aborted）(尝试 ${retryCount + 1}/${maxRetries})...`);
                recognition.start();
                transcriptionLog('✅ aborted 后自动重启识别成功');
              } catch (error) {
                // 如果识别已经在运行，会抛出错误，可以忽略
                if (error.name !== 'InvalidStateError') {
                  transcriptionError('❌ aborted 后自动重启识别失败:', error);
                  transcriptionError('错误名称:', error.name);
                  transcriptionError('错误消息:', error.message);
                  
                  // 如果还有重试次数，延迟后重试
                  retryCount++;
                  if (retryCount < maxRetries && recognition && !isManuallyStopped) {
                    transcriptionLog(`⏳ ${retryDelay}ms 后重试（aborted）(${retryCount}/${maxRetries})...`);
                    setTimeout(attemptRestart, retryDelay);
                  } else {
                    transcriptionError(`❌ 已达到最大重试次数（aborted）(${maxRetries})，停止重试`);
                  }
                } else {
                  transcriptionLog('识别已在运行中，跳过重启（aborted）');
                }
              }
            };
            
            attemptRestart();
          }, CONFIG.restartDelay);
        } else {
          transcriptionWarn('⚠️ 识别器不存在，不自动重启（aborted）');
        }
        break;

      case 'service-not-allowed':
        transcriptionError('❌ 语音识别服务不可用');
        isRecording = false;
        handleError('service-not-allowed', '语音识别服务不可用，请检查网络连接');
        break;

      default:
        transcriptionError('❌ 未知错误:', error);
        isRecording = false;
        handleError('unknown', `未知错误: ${error}`);
    }
  };

  /**
   * 处理网络错误（带重试机制）
   */
  function handleNetworkError() {
    if (retryCount >= CONFIG.maxRetries) {
      transcriptionError(`❌ 已达到最大重试次数 (${CONFIG.maxRetries})，停止重试`);
      handleError('network', '网络连接失败，已达到最大重试次数');
      return;
    }

    retryCount++;
    const delay = CONFIG.networkRetryDelay * retryCount; // 指数退避
    transcriptionLog(`⏳ ${delay}ms 后重试 (${retryCount}/${CONFIG.maxRetries})...`);

    setTimeout(() => {
      if (microphone && hasActiveMicrophone()) {
        try {
          recognition.start();
          transcriptionLog('✅ 网络错误后重试成功');
        } catch (e) {
          if (e.name !== 'InvalidStateError') {
            transcriptionError('重启识别失败:', e);
            handleNetworkError(); // 继续重试
          }
        }
      } else {
        log('麦克风未激活，取消重试');
        retryCount = 0;
      }
    }, delay);
  }

  /**
   * 处理错误（通知外部）
   * @param {string} errorType - 错误类型
   * @param {string} message - 错误消息
   */
  function handleError(errorType, message) {
    if (onTranscriptUpdate) {
      onTranscriptUpdate({
        liveText,
        finalLines: [...finalLines],
        error: { type: errorType, message }
      });
    }
  }

  // 识别结束事件
  recognition.onend = () => {
    transcriptionLog('========== 语音识别已结束 ==========');
    transcriptionLog('isManuallyStopped:', isManuallyStopped);
    transcriptionLog('hasActiveMicrophone():', hasActiveMicrophone());
    transcriptionLog('microphone 存在:', !!microphone);
    isRecording = false;

    // 清除之前的重启定时器
    if (restartTimeoutId) {
      clearTimeout(restartTimeoutId);
      restartTimeoutId = null;
    }

    // 如果被手动停止，不自动重启（防止快速开关麦克风时的冲突）
    if (isManuallyStopped) {
      transcriptionLog('识别被手动停止，不自动重启');
      isManuallyStopped = false; // 重置标志，允许下次自动重启
      return;
    }

    // 检查麦克风状态：优先检查 microphone 变量，如果没有则尝试检查是否有活跃的音频轨道
    const hasActiveMic = hasActiveMicrophone();
    transcriptionLog('麦克风状态检查:', {
      hasActiveMic,
      hasMicrophoneVar: !!microphone,
      microphoneTracks: microphone ? microphone.getAudioTracks().length : 0
    });

    // 如果识别器存在，说明之前是成功启动的，应该立即自动重启（持续识别模式）
    // 这样可以实现连续识别，不会因为一句话结束而停止
    // 注意：即使 hasActiveMic 为 false，只要识别器存在，也尝试重启
    // 因为识别器存在说明之前是成功启动的，可能是 microphone 变量没有正确设置
    if (recognition) {
      transcriptionLog('识别器存在，立即自动重启识别（持续识别模式）');
      
      // 立即尝试重启，保持持续识别
      // 使用很短的延迟，确保识别器完全停止
      restartTimeoutId = setTimeout(() => {
        // 再次检查是否被手动停止（可能在延迟期间被停止）
        if (isManuallyStopped) {
          transcriptionLog('延迟期间识别被手动停止，取消自动重启');
          isManuallyStopped = false;
          restartTimeoutId = null;
          return;
        }
        
        // 再次检查识别器是否存在
        if (!recognition) {
          transcriptionWarn('⚠️ 延迟后识别器不存在，取消自动重启');
          restartTimeoutId = null;
          return;
        }
        
        // 尝试重启识别（即使 hasActiveMic 为 false 也尝试，因为可能是 microphone 变量没有正确设置）
        let retryCount = 0;
        const maxRetries = 3;
        const retryDelay = 200;
        
        const attemptRestart = () => {
          try {
            transcriptionLog(`🚀 尝试自动重启识别 (尝试 ${retryCount + 1}/${maxRetries})...`);
            recognition.start();
            transcriptionLog('✅ 自动重启识别成功');
            restartTimeoutId = null;
          } catch (error) {
            // 如果识别已经在运行，会抛出错误，可以忽略
            if (error.name !== 'InvalidStateError') {
              transcriptionError('❌ 自动重启识别失败:', error);
              transcriptionError('错误名称:', error.name);
              transcriptionError('错误消息:', error.message);
              
              // 如果是因为没有音频输入而失败，记录警告但不重试
              if (error.message && error.message.includes('audio')) {
                transcriptionWarn('⚠️ 可能是音频输入问题，取消自动重启');
                restartTimeoutId = null;
                return;
              }
              
              // 如果还有重试次数，延迟后重试
              retryCount++;
              if (retryCount < maxRetries && recognition && !isManuallyStopped) {
                transcriptionLog(`⏳ ${retryDelay}ms 后重试 (${retryCount}/${maxRetries})...`);
                setTimeout(attemptRestart, retryDelay);
              } else {
                transcriptionError(`❌ 已达到最大重试次数 (${maxRetries})，停止重试`);
                restartTimeoutId = null;
              }
            } else {
              transcriptionLog('识别已在运行中，跳过重启');
              restartTimeoutId = null;
            }
          }
        };
        
        attemptRestart();
      }, CONFIG.restartDelay);
    } else {
      transcriptionWarn('⚠️ 识别器不存在，不自动重启');
    }
  };

  // 如果提供了音频流，先设置 microphone，然后延迟启动识别
  // 延迟启动确保音频流和音频轨道已经完全准备好
  if (existingAudioStream) {
    transcriptionLog('========== 检测到音频流，准备开始识别 ==========');
    microphone = existingAudioStream;
    
    // 检查音频流状态
    const audioTracks = existingAudioStream.getAudioTracks();
    transcriptionLog('音频轨道数量:', audioTracks.length);
    audioTracks.forEach((track, index) => {
      transcriptionLog(`音频轨道 ${index}:`, {
        enabled: track.enabled,
        readyState: track.readyState,
        muted: track.muted,
        label: track.label
      });
    });
    
    // 确保音频轨道已启用
    let hasEnabledTrack = false;
    audioTracks.forEach(track => {
      if (track.readyState === 'live') {
        if (!track.enabled) {
          track.enabled = true;
          transcriptionLog('已启用音频轨道:', track.id);
        }
        hasEnabledTrack = true;
      }
    });
    
    if (!hasEnabledTrack) {
      transcriptionError('❌ 没有可用的音频轨道（readyState 不是 live）');
      return true; // 返回 true 表示初始化成功，但启动失败
    }
    
    // 延迟启动，确保音频流完全准备好
    setTimeout(() => {
      // 再次检查音频流是否仍然有效
      if (!microphone || !hasActiveMicrophone()) {
        transcriptionError('❌ 延迟启动时音频流已失效');
        return;
      }
      
      const started = startTranscription(existingAudioStream);
      if (started) {
        transcriptionLog('✅ 转录已启动（延迟启动成功）');
      } else {
        transcriptionError('❌ 转录启动失败（延迟启动）');
      }
    }, 50); // 50ms 延迟，确保音频流完全准备好
  } else {
    transcriptionLog('⚠️ 未提供音频流，转录已初始化但未启动');
    transcriptionLog('提示: 调用 startTranscription(audioStream) 来启动识别');
  }

  isInitialized = true;
  transcriptionLog('✅ 转录模块初始化完成');
  log('当前状态:', {
    isInitialized,
    isRecording,
    hasMicrophone: !!microphone,
    hasCallback: !!onTranscriptUpdate,
    hasSocket: !!socket,
    language: recognition.lang
  });
  return true;
}

/**
 * 开始语音识别
 * @param {MediaStream} existingStream - 可选的现有音频流
 * @returns {boolean} 是否成功启动
 */
export function startTranscription(existingStream = null) {
  transcriptionLog('========== startTranscription 被调用 ==========');
  log('recognition 存在:', !!recognition);
  log('isRecording:', isRecording);
  log('existingStream:', !!existingStream);
  log('回调函数存在:', !!onTranscriptUpdate);
  log('用户信息存在:', !!currentUserInfo);
  
  if (!recognition) {
    transcriptionError('❌ 转录未初始化，请先调用 initAutoTranscription');
    return false;
  }

  // 检查回调函数是否已设置
  if (!onTranscriptUpdate) {
    transcriptionError('❌ 回调函数未设置，无法启动识别。请确保已调用 initAutoTranscription 并传入回调函数');
    return false;
  }

  if (isRecording) {
    transcriptionLog('✅ 转录已在运行中');
    return true;
  }

  // 保存音频流引用
  if (existingStream) {
    microphone = existingStream;
    transcriptionLog('✅ 已保存音频流引用');
    
    // 检查音频流状态
    const audioTracks = existingStream.getAudioTracks();
    log('音频轨道数量:', audioTracks.length);
    audioTracks.forEach((track, index) => {
      log(`音频轨道 ${index}:`, {
        enabled: track.enabled,
        readyState: track.readyState,
        muted: track.muted,
        label: track.label
      });
    });
  }

  // 检查是否有有效的音频流
  if (!hasActiveMicrophone()) {
    transcriptionWarn('⚠️ 没有激活的音频流，无法开始识别');
    log('microphone:', !!microphone);
    if (microphone) {
      const tracks = microphone.getAudioTracks();
      log('音频轨道状态:', tracks.map(t => ({
        enabled: t.enabled,
        readyState: t.readyState
      })));
    }
    return false;
  }

  // 检查是否被手动停止（如果是，先清除标志）
  if (isManuallyStopped) {
    transcriptionLog('⚠️ 检测到手动停止标志，清除后继续启动');
    isManuallyStopped = false;
  }

  try {
    transcriptionLog('🚀 尝试启动 SpeechRecognition...');
    recognition.start();
    transcriptionLog('✅ SpeechRecognition.start() 调用成功');
    transcriptionLog('等待 onstart 事件触发...');
    // 清除手动停止标志（启动成功）
    isManuallyStopped = false;
    return true;
  } catch (error) {
    // 如果识别已经在运行，会抛出错误，可以忽略
    if (error.name !== 'InvalidStateError') {
      transcriptionError('❌ 启动语音识别失败:', error);
      transcriptionError('错误名称:', error.name);
      transcriptionError('错误消息:', error.message);
      log('错误堆栈:', error.stack);
      return false;
    }
    transcriptionLog('⚠️ InvalidStateError: 识别已在运行中');
    // 清除手动停止标志（识别已在运行）
    isManuallyStopped = false;
    return true; // InvalidStateError 表示已在运行，视为成功
  }
}

/**
 * 停止语音识别（但不清理资源，保留回调函数和用户信息）
 * @param {boolean} manualStop - 是否为手动停止（默认为 false）
 */
function stopRecognition(manualStop = false) {
  // 如果为手动停止，设置标志以防止自动重启
  if (manualStop) {
    isManuallyStopped = true;
    transcriptionLog('设置手动停止标志，防止自动重启');
  }
  
  // 停止监控
  stopMonitoring();
  
  // 清除重启定时器
  if (restartTimeoutId) {
    clearTimeout(restartTimeoutId);
    restartTimeoutId = null;
    transcriptionLog('已清除重启定时器');
  }

  if (recognition) {
    try {
      // 尝试停止识别（无论是否在录制状态）
      // 如果识别器正在启动但还没触发 onstart，stop() 可以防止它启动
      recognition.stop();
      isRecording = false;
      transcriptionLog('✅ 停止语音识别（无论是否在运行）');
    } catch (error) {
      // 如果识别未运行或不在正确状态，忽略错误
      if (error.name === 'InvalidStateError') {
        // InvalidStateError 表示识别器不在运行状态，这是正常的
        log('识别器未在运行状态，无需停止');
      } else {
        transcriptionError('停止语音识别失败:', error);
      }
      // 即使出错，也设置 isRecording 为 false
      isRecording = false;
    }
  } else {
    // 如果没有识别器，仍然设置 isRecording 为 false
    isRecording = false;
  }
}

/**
 * 停止语音识别但不清理资源（导出函数，供外部调用）
 * 用于麦克风关闭时停止识别，但保持转录功能初始化状态
 */
export function stopRecognitionOnly() {
  transcriptionLog('========== 停止识别（不清理资源） ==========');
  stopRecognition(true); // 传递 true 表示手动停止
  transcriptionLog('✅ 识别已停止，资源保留');
}

/**
 * 清理资源（完全清理）
 */
function cleanup() {
  log('🧹 清理转录资源...');
  
  // 停止监控
  stopMonitoring();
  
  stopRecognition();

  // 清除 UI 更新定时器
  if (uiUpdateTimeoutId) {
    clearTimeout(uiUpdateTimeoutId);
    uiUpdateTimeoutId = null;
  }
  
  if (recognition) {
    // 移除事件监听器
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition = null;
  }

  // 重置状态
  microphone = null;
  onTranscriptUpdate = null;
  currentUserInfo = null;
  socket = null;
  isInitialized = false;
  isManuallyStopped = false;
  retryCount = 0;
  liveText = '';
  finalLines = [];
  
  // 移除页面卸载监听器（如果已添加）
  window.removeEventListener('beforeunload', cleanup);
  
  log('✅ 转录资源清理完成');
}

/**
 * 切换转录面板显示
 * 只切换显示，不影响后台转录
 */
export function toggleTranscriptPanel() {
  // 这个函数由外部调用，只是用来切换 UI 显示
  // 实际的显示/隐藏逻辑在 RoomPage.jsx 中处理
}

/**
 * 获取当前转录文本
 * @returns {{ liveText: string, finalLines: Array<{speaker: string, text: string, userId: string}> }}
 */
export function getTranscript() {
  return {
    liveText,
    finalLines: finalLines.map(item => typeof item === 'string' 
      ? { speaker: '?', text: item, userId: null } // 兼容旧格式
      : { ...item }
    ) // 返回副本
  };
}

/**
 * 完全停止转录并清理资源
 */
export function stopTranscription() {
  cleanup();
}

/**
 * 更新 UI（带防抖优化）
 */
function debouncedUpdateUI() {
  // 如果回调函数不存在，直接返回，不设置定时器
  if (!onTranscriptUpdate) {
    // 只在详细日志模式下输出，避免控制台噪音
    log('⚠️ onTranscriptUpdate 不存在，跳过 UI 更新');
    return;
  }
  
  // 清除之前的定时器
  if (uiUpdateTimeoutId) {
    clearTimeout(uiUpdateTimeoutId);
  }

  // 设置新的定时器
  uiUpdateTimeoutId = setTimeout(() => {
    // 再次检查回调函数是否存在（可能在定时器等待期间被清空）
    if (onTranscriptUpdate) {
      updateUI();
    } else {
      log('⚠️ 定时器触发时回调函数已不存在，跳过 UI 更新');
    }
    uiUpdateTimeoutId = null;
  }, CONFIG.uiUpdateDebounce);
}

/**
 * 立即更新 UI（不使用防抖）
 */
function updateUI() {
  log('========== 更新 UI ==========');
  log('liveText:', liveText);
  log('finalLines 数量:', finalLines.length);
  log('finalLines:', finalLines);
  log('onTranscriptUpdate 存在:', !!onTranscriptUpdate);
  
  if (onTranscriptUpdate) {
    try {
      onTranscriptUpdate({
        liveText,
        finalLines: [...finalLines]
      });
      log('✅ UI 更新回调已调用');
    } catch (error) {
      transcriptionError('❌ UI 更新回调执行失败:', error);
    }
  } else {
    // 只在详细日志模式下输出，避免控制台噪音
    // 这种情况在初始化阶段是正常的
    log('⚠️ onTranscriptUpdate 回调函数不存在（初始化阶段可能是正常的）');
  }
  
  log('====================================');
}

/**
 * 设置识别语言
 * @param {string} lang - 语言代码，例如 'zh-CN', 'en-US'
 * @returns {boolean} 是否设置成功
 */
export function setLanguage(lang) {
  if (!recognition) {
    transcriptionWarn('转录未初始化，无法设置语言');
    return false;
  }

  try {
    recognition.lang = lang;
    transcriptionLog('✅ 识别语言已设置为:', lang);
    return true;
  } catch (error) {
    transcriptionError('设置语言失败:', error);
    return false;
  }
}

/**
 * 检查是否正在识别
 * @returns {boolean}
 */
export function isTranscribing() {
  return isRecording;
}

/**
 * 获取当前配置
 * @returns {Object} 配置对象
 */
export function getConfig() {
  return { ...CONFIG };
}

/**
 * 更新配置
 * @param {Object} newConfig - 新的配置选项
 */
export function updateConfig(newConfig) {
  Object.assign(CONFIG, newConfig);
  log('✅ 配置已更新:', CONFIG);
}

/**
 * 重置转录状态（清空文本但保持运行）
 */
export function resetTranscript() {
  liveText = '';
  finalLines = [];
  if (onTranscriptUpdate) {
    updateUI();
  }
  log('✅ 转录文本已重置');
}
