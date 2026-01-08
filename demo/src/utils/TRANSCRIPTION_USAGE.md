# 转录功能使用指南

## 📋 目录
1. [快速开始](#快速开始)
2. [API 参考](#api-参考)
3. [配置选项](#配置选项)
4. [错误处理](#错误处理)
5. [完整示例](#完整示例)
6. [最佳实践](#最佳实践)
7. [常见问题](#常见问题)

---

## 🚀 快速开始

### 1. 导入模块

```javascript
import { 
  initAutoTranscription, 
  stopTranscription,
  setLanguage,
  isTranscribing,
  getTranscript,
  getConfig,
  updateConfig,
  resetTranscript
} from './utils/transcription';
```

### 2. 基本使用

```javascript
// 初始化转录功能
const success = initAutoTranscription(
  // 回调函数：当有新的转录结果时调用
  ({ liveText, finalLines, error }) => {
    // liveText: 当前实时识别的文本（中间结果）
    // finalLines: 已完成的转录句子数组
    // error: 错误信息（如果有）
    
    console.log('实时文本:', liveText);
    console.log('已完成句子:', finalLines);
    
    if (error) {
      console.error('转录错误:', error);
    }
  },
  
  // 用户信息
  {
    userId: 'user123',
    label: '张三',
    roomId: 'room456'
  },
  
  // 音频流（可选，如果为 null 则不会立即开始识别）
  audioStream, // MediaStream 对象
  
  // Socket.IO 实例（可选，用于广播转录结果）
  socket,
  
  // 配置选项（可选）
  {
    language: 'zh-CN',  // 识别语言
    verbose: false      // 是否启用详细日志
  }
);

if (success) {
  console.log('转录功能初始化成功');
}
```

---

## 📚 API 参考

### `initAutoTranscription(updateCallback, userInfo, audioStream, socketInstance, options)`

初始化自动转录功能。

**参数：**
- `updateCallback` (Function): 更新回调函数
  ```javascript
  ({ liveText, finalLines, error }) => void
  ```
- `userInfo` (Object): 用户信息
  ```javascript
  {
    userId: string,    // 用户ID
    label: string,     // 用户显示名称
    roomId: string    // 房间ID（用于广播）
  }
  ```
- `audioStream` (MediaStream | null): 音频流，如果为 `null` 则不会立即开始识别
- `socketInstance` (Object | null): Socket.IO 实例，用于广播转录结果
- `options` (Object): 配置选项
  ```javascript
  {
    language?: string,  // 语言代码，默认 'zh-CN'
    verbose?: boolean   // 是否启用详细日志，默认 false
  }
  ```

**返回值：** `boolean` - 是否初始化成功

**示例：**
```javascript
const success = initAutoTranscription(
  (data) => {
    setLiveText(data.liveText);
    setFinalLines(data.finalLines);
  },
  { userId: 'user1', label: 'Alice', roomId: 'room1' },
  audioStream,
  socket,
  { language: 'en-US', verbose: true }
);
```

---

### `startTranscription(existingStream)`

开始语音识别。

**参数：**
- `existingStream` (MediaStream | null): 可选的音频流

**返回值：** `boolean` - 是否成功启动

**示例：**
```javascript
const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
const success = startTranscription(audioStream);
```

---

### `stopTranscription()`

完全停止转录并清理资源。

**示例：**
```javascript
stopTranscription();
```

---

### `setLanguage(lang)`

设置识别语言。

**参数：**
- `lang` (string): 语言代码，例如 'zh-CN', 'en-US', 'ja-JP'

**返回值：** `boolean` - 是否设置成功

**示例：**
```javascript
setLanguage('en-US');  // 切换到英文
setLanguage('zh-CN');  // 切换回中文
```

**支持的语言代码：**
- `zh-CN` - 简体中文
- `zh-TW` - 繁体中文
- `en-US` - 美式英语
- `en-GB` - 英式英语
- `ja-JP` - 日语
- `ko-KR` - 韩语
- 更多语言请参考 [Web Speech API 文档](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/lang)

---

### `isTranscribing()`

检查是否正在识别。

**返回值：** `boolean`

**示例：**
```javascript
if (isTranscribing()) {
  console.log('正在转录中...');
}
```

---

### `getTranscript()`

获取当前转录文本。

**返回值：**
```javascript
{
  liveText: string,                    // 实时文本
  finalLines: Array<{                  // 已完成句子
    speaker: string,
    text: string,
    userId: string,
    timestamp: number
  }>
}
```

**示例：**
```javascript
const transcript = getTranscript();
console.log('实时文本:', transcript.liveText);
console.log('已完成句子数:', transcript.finalLines.length);
```

---

### `getConfig()`

获取当前配置。

**返回值：** `Object` - 配置对象

**示例：**
```javascript
const config = getConfig();
console.log('当前配置:', config);
```

---

### `updateConfig(newConfig)`

更新配置。

**参数：**
- `newConfig` (Object): 新的配置选项

**示例：**
```javascript
updateConfig({
  defaultLanguage: 'en-US',
  uiUpdateDebounce: 200,
  verboseLogging: true
});
```

---

### `resetTranscript()`

重置转录状态（清空文本但保持运行）。

**示例：**
```javascript
resetTranscript(); // 清空所有转录文本
```

---

## ⚙️ 配置选项

### 默认配置

```javascript
{
  defaultLanguage: 'zh-CN',      // 默认语言
  restartDelay: 100,             // 自动重启延迟（毫秒）
  networkRetryDelay: 2000,       // 网络错误重试延迟（毫秒）
  maxRetries: 3,                 // 最大重试次数
  uiUpdateDebounce: 100,         // UI 更新防抖延迟（毫秒）
  verboseLogging: false           // 是否启用详细日志
}
```

### 自定义配置

```javascript
import { updateConfig } from './utils/transcription';

// 更新配置
updateConfig({
  defaultLanguage: 'en-US',
  uiUpdateDebounce: 200,  // 增加防抖延迟，减少更新频率
  verboseLogging: true    // 启用详细日志用于调试
});
```

---

## ⚠️ 错误处理

### 错误类型

转录功能可能返回以下错误类型：

- `no-speech` - 未检测到语音（正常情况，会自动继续）
- `audio-capture` - 无法捕获音频
- `not-allowed` - 麦克风权限被拒绝
- `network` - 网络错误（会自动重试）
- `aborted` - 识别被中止
- `service-not-allowed` - 语音识别服务不可用
- `unknown` - 未知错误

### 错误处理示例

```javascript
initAutoTranscription(
  ({ liveText, finalLines, error }) => {
    if (error) {
      switch (error.type) {
        case 'not-allowed':
          alert('请允许麦克风权限');
          break;
        case 'audio-capture':
          alert('无法访问麦克风，请检查设备连接');
          break;
        case 'network':
          console.log('网络错误，正在重试...');
          break;
        default:
          console.error('转录错误:', error.message);
      }
      return;
    }
    
    // 正常处理转录结果
    updateUI(liveText, finalLines);
  },
  userInfo,
  audioStream,
  socket
);
```

---

## 💡 完整示例

### React 组件示例

```javascript
import { useState, useEffect, useRef } from 'react';
import { 
  initAutoTranscription, 
  stopTranscription,
  isTranscribing 
} from './utils/transcription';
import socket from './socket';

function MyComponent({ roomId, userInfo }) {
  const [liveText, setLiveText] = useState('');
  const [finalLines, setFinalLines] = useState([]);
  const [isMicOn, setIsMicOn] = useState(false);
  const audioStreamRef = useRef(null);
  const transcriptionInitializedRef = useRef(false);

  // 初始化转录（进入房间时）
  useEffect(() => {
    if (transcriptionInitializedRef.current) return;
    if (!socket.connected || !roomId) return;

    const success = initAutoTranscription(
      ({ liveText, finalLines, error }) => {
        if (error) {
          console.error('转录错误:', error);
          return;
        }
        
        setLiveText(liveText);
        setFinalLines(prev => {
          // 去重逻辑
          const existingIds = new Set(
            prev.map(item => `${item.userId}:${item.text}:${Math.floor(item.timestamp / 1000)}`)
          );
          
          const newItems = finalLines.filter(item => {
            const key = `${item.userId}:${item.text}:${Math.floor(item.timestamp / 1000)}`;
            return !existingIds.has(key);
          });
          
          return [...prev, ...newItems];
        });
      },
      {
        userId: userInfo.userId,
        label: userInfo.label,
        roomId: roomId
      },
      null, // 不立即开始识别
      socket,
      { language: 'zh-CN', verbose: false }
    );

    if (success) {
      transcriptionInitializedRef.current = true;
    }

    return () => {
      stopTranscription();
      transcriptionInitializedRef.current = false;
    };
  }, [socket.connected, roomId]);

  // 当麦克风状态改变时，更新音频流
  useEffect(() => {
    if (!transcriptionInitializedRef.current) return;

    if (isMicOn && audioStreamRef.current) {
      // 更新转录功能，传入音频流
      initAutoTranscription(
        ({ liveText, finalLines }) => {
          setLiveText(liveText);
          // 处理 finalLines...
        },
        {
          userId: userInfo.userId,
          label: userInfo.label,
          roomId: roomId
        },
        audioStreamRef.current, // 传入音频流
        socket
      );
    }
  }, [isMicOn]);

  // 切换麦克风
  const handleToggleMic = async () => {
    if (isMicOn) {
      // 关闭麦克风
      if (audioStreamRef.current) {
        audioStreamRef.current.getAudioTracks().forEach(track => {
          track.enabled = false;
        });
      }
      setIsMicOn(false);
    } else {
      // 打开麦克风
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        setIsMicOn(true);
      } catch (error) {
        console.error('无法访问麦克风:', error);
        alert('无法访问麦克风，请检查权限设置');
      }
    }
  };

  return (
    <div>
      <button onClick={handleToggleMic}>
        {isMicOn ? '关闭麦克风' : '打开麦克风'}
      </button>
      
      <div>
        <h3>实时转录:</h3>
        <p>{liveText || '等待语音输入...'}</p>
      </div>
      
      <div>
        <h3>已完成句子:</h3>
        <ul>
          {finalLines.map((item, index) => (
            <li key={index}>
              <strong>{item.speaker}:</strong> {item.text}
            </li>
          ))}
        </ul>
      </div>
      
      <div>
        转录状态: {isTranscribing() ? '运行中' : '已停止'}
      </div>
    </div>
  );
}
```

---

## 🎯 最佳实践

### 1. 延迟初始化

不要在组件挂载时立即请求麦克风权限，而是在用户明确需要时才初始化：

```javascript
// ✅ 好的做法：先初始化，不传入音频流
initAutoTranscription(callback, userInfo, null, socket);

// ❌ 不好的做法：立即请求麦克风权限
const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
initAutoTranscription(callback, userInfo, stream, socket);
```

### 2. 错误处理

始终处理错误情况：

```javascript
initAutoTranscription(
  ({ error }) => {
    if (error) {
      // 根据错误类型给用户友好的提示
      if (error.type === 'not-allowed') {
        showPermissionDialog();
      } else if (error.type === 'network') {
        showRetryMessage();
      }
      return;
    }
    // 正常处理...
  },
  userInfo,
  audioStream,
  socket
);
```

### 3. 资源清理

在组件卸载时清理资源：

```javascript
useEffect(() => {
  // 初始化...
  
  return () => {
    stopTranscription(); // 清理资源
  };
}, []);
```

### 4. 去重处理

处理重复的转录结果：

```javascript
setFinalLines(prev => {
  const existingIds = new Set(
    prev.map(item => `${item.userId}:${item.text}:${Math.floor(item.timestamp / 1000)}`)
  );
  
  const newItems = finalLines.filter(item => {
    const key = `${item.userId}:${item.text}:${Math.floor(item.timestamp / 1000)}`;
    return !existingIds.has(key);
  });
  
  return [...prev, ...newItems];
});
```

### 5. 性能优化

使用防抖减少 UI 更新频率（已内置，可通过配置调整）：

```javascript
// 默认 100ms 防抖，可以减少到 200ms 以进一步优化
updateConfig({ uiUpdateDebounce: 200 });
```

---

## ❓ 常见问题

### Q1: 为什么识别不工作？

**A:** 检查以下几点：
1. 浏览器是否支持 Web Speech API（Chrome、Edge、Safari iOS 14.5+）
2. 是否已授予麦克风权限
3. 是否有网络连接（识别需要网络）
4. 是否传入了有效的音频流

```javascript
// 检查浏览器支持
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) {
  console.error('浏览器不支持');
}

// 检查是否正在识别
console.log('是否正在识别:', isTranscribing());
```

### Q2: 如何切换语言？

**A:** 使用 `setLanguage()` 函数：

```javascript
setLanguage('en-US');  // 切换到英文
setLanguage('zh-CN');  // 切换回中文
```

### Q3: 如何获取所有转录文本？

**A:** 使用 `getTranscript()` 函数：

```javascript
const transcript = getTranscript();
console.log('实时文本:', transcript.liveText);
console.log('已完成句子:', transcript.finalLines);
```

### Q4: 网络错误会自动重试吗？

**A:** 是的，会自动重试最多 3 次，使用指数退避策略。可以通过配置调整：

```javascript
updateConfig({
  maxRetries: 5,           // 增加重试次数
  networkRetryDelay: 3000  // 增加重试延迟
});
```

### Q5: 如何清空转录文本但保持运行？

**A:** 使用 `resetTranscript()` 函数：

```javascript
resetTranscript(); // 清空文本，但继续识别
```

### Q6: 如何启用调试日志？

**A:** 在初始化时设置 `verbose: true`：

```javascript
initAutoTranscription(
  callback,
  userInfo,
  audioStream,
  socket,
  { verbose: true }  // 启用详细日志
);
```

或者使用 `updateConfig()`：

```javascript
updateConfig({ verboseLogging: true });
```

---

## 📝 注意事项

1. **浏览器兼容性**：仅支持 Chrome、Edge、Safari (iOS 14.5+)
2. **网络要求**：需要网络连接（识别在云端进行）
3. **权限要求**：需要麦克风权限
4. **性能考虑**：UI 更新已内置防抖优化，避免频繁渲染
5. **资源清理**：组件卸载时务必调用 `stopTranscription()` 清理资源

---

## 🔗 相关资源

- [Web Speech API 文档](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- [支持的语音识别语言](https://cloud.google.com/speech-to-text/docs/languages)

---

**最后更新：** 2024年

