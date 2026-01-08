# 转录功能调试指南

## 🔍 如何在浏览器控制台筛选转录日志

### 方法 1：使用控制台过滤器（推荐）

1. **打开浏览器控制台**（F12）
2. **在控制台顶部找到过滤器输入框**
3. **输入过滤关键词**：
   ```
   [转录]
   ```
4. 现在只会显示所有带 `[转录]` 前缀的日志

### 方法 2：使用控制台搜索

1. **打开浏览器控制台**（F12）
2. **按 `Ctrl+F`（Windows）或 `Cmd+F`（Mac）** 打开搜索框
3. **输入搜索关键词**：
   ```
   [转录]
   ```
4. 使用 `Enter` 键跳转到下一个匹配项

### 方法 3：使用控制台级别过滤

1. **打开浏览器控制台**（F12）
2. **点击控制台设置图标**（齿轮图标）
3. **选择 "Hide network messages"** 隐藏网络消息
4. **在过滤器输入框输入** `[转录]`

### 方法 4：使用浏览器控制台的自定义过滤器

**Chrome/Edge:**
1. 打开控制台
2. 点击过滤器图标（漏斗图标）
3. 选择 "Custom levels"
4. 在文本框中输入：`[转录]`

**Firefox:**
1. 打开控制台
2. 点击过滤器图标
3. 选择 "Text filter"
4. 输入：`[转录]`

---

## 📋 转录日志分类

所有转录相关的日志都带有 `[转录]` 前缀，方便筛选：

### ✅ 成功日志（绿色/正常）
- `[转录] ✅ 语音识别已开始`
- `[转录] ✅ 转录已启动`
- `[转录] ✅ 最终结果: ...`
- `[转录] ✅ 添加转录项: ...`
- `[转录] 📢 已广播转录结果到房间`

### 🔄 进行中日志（蓝色/正常）
- `[转录] 🔄 中间结果: ...`
- `[转录] ⏳ 2000ms 后重试 (1/3)...`

### ⚠️ 警告日志（黄色）
- `[转录] ⚠️ 无法广播转录结果: ...`
- `[转录] ⚠️ 没有激活的音频流，无法开始识别`

### ❌ 错误日志（红色）
- `[转录] ❌ 语音识别错误: ...`
- `[转录] ❌ 无法捕获音频，请检查麦克风权限和连接`
- `[转录] ❌ 麦克风权限被拒绝，请允许麦克风访问`
- `[转录] ❌ 网络错误，尝试重新连接`

---

## 🛠️ 快速调试命令

在浏览器控制台运行以下命令来调试转录功能：

### 检查转录状态
```javascript
// 检查是否正在识别
import { isTranscribing, getTranscript } from './utils/transcription';
console.log('是否正在识别:', isTranscribing());
console.log('当前转录:', getTranscript());
```

### 检查浏览器支持
```javascript
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
console.log('浏览器支持 Web Speech API:', !!SpeechRecognition);
```

### 测试识别功能
```javascript
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'zh-CN';
  
  recognition.onstart = () => console.log('[转录] ✅ 测试识别已开始');
  recognition.onresult = (e) => {
    const text = e.results[e.results.length - 1][0].transcript;
    console.log('[转录] 🎤 测试识别结果:', text);
  };
  recognition.onerror = (e) => console.error('[转录] ❌ 测试识别错误:', e.error);
  
  recognition.start();
  console.log('[转录] 🚀 测试识别已启动，请说话...');
}
```

### 启用详细日志
```javascript
import { updateConfig } from './utils/transcription';
updateConfig({ verboseLogging: true });
console.log('[转录] ✅ 已启用详细日志');
```

### 禁用详细日志
```javascript
import { updateConfig } from './utils/transcription';
updateConfig({ verboseLogging: false });
console.log('[转录] ✅ 已禁用详细日志');
```

---

## 📊 日志级别说明

### 始终显示的日志（重要信息）
- 识别开始/结束
- 识别结果（中间结果和最终结果）
- 错误和警告
- 关键操作状态

### 详细日志（需要启用 verboseLogging）
- 音频流状态详情
- 音频轨道信息
- UI 更新详情
- 内部状态变化

---

## 🎯 常见问题排查

### 问题 1：没有看到任何转录日志

**检查：**
1. 确认浏览器支持 Web Speech API
2. 检查是否已初始化转录功能
3. 检查麦克风是否已打开

**调试命令：**
```javascript
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
console.log('浏览器支持:', !!SpeechRecognition);
```

### 问题 2：看到 "识别已开始" 但没有识别结果

**检查：**
1. 确认麦克风有声音输入
2. 检查网络连接（识别需要网络）
3. 查看是否有错误日志

**调试命令：**
```javascript
// 检查麦克风状态
navigator.mediaDevices.getUserMedia({ audio: true })
  .then(stream => {
    const tracks = stream.getAudioTracks();
    console.log('[转录] 麦克风状态:', tracks.map(t => ({
      enabled: t.enabled,
      readyState: t.readyState,
      muted: t.muted
    })));
  });
```

### 问题 3：看到识别结果但没有更新到页面

**检查：**
1. 查看是否有 "UI 更新回调已调用" 日志
2. 检查回调函数是否正确设置
3. 查看是否有错误日志

**调试命令：**
```javascript
import { getTranscript } from './utils/transcription';
console.log('[转录] 当前转录内容:', getTranscript());
```

---

## 💡 提示

1. **使用过滤器**：在控制台输入 `[转录]` 可以快速筛选所有转录相关日志
2. **启用详细日志**：如果遇到问题，启用详细日志可以获得更多信息
3. **关注错误日志**：所有错误都带有 `❌` 标记，优先查看这些日志
4. **检查网络**：Web Speech API 需要网络连接，确保网络正常

---

**最后更新：** 2024年







