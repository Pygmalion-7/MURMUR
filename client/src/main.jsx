import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles/index.css';

// 锁定屏幕方向为横屏（移动设备）
if (typeof window !== 'undefined' && window.screen && window.screen.orientation) {
  // 尝试锁定屏幕方向为横屏
  if (window.screen.orientation && window.screen.orientation.lock) {
    window.screen.orientation.lock('landscape').catch(err => {
      console.log('屏幕方向锁定失败（可能需要用户手势触发）:', err);
    });
  }
  
  // 监听方向变化，如果是竖屏则提示用户
  const handleOrientationChange = () => {
    if (window.innerHeight > window.innerWidth) {
      // 竖屏模式，可以显示提示
      console.log('请将设备旋转为横屏以获得最佳体验');
    }
  };
  
  window.addEventListener('orientationchange', handleOrientationChange);
  window.addEventListener('resize', handleOrientationChange);
}

// 在开发环境暴露环境变量（用于调试）
if (import.meta.env.DEV) {
  window.__ENV__ = {
    VITE_USE_REALTIME_TRANSCRIPTION: import.meta.env.VITE_USE_REALTIME_TRANSCRIPTION,
    VITE_USE_API_TRANSCRIPTION: import.meta.env.VITE_USE_API_TRANSCRIPTION,
    VITE_TRANSCRIPTION_PROVIDER: import.meta.env.VITE_TRANSCRIPTION_PROVIDER,
    VITE_TRANSCRIPTION_LANGUAGE: import.meta.env.VITE_TRANSCRIPTION_LANGUAGE,
    VITE_VOLUME_THRESHOLD: import.meta.env.VITE_VOLUME_THRESHOLD,
    VITE_ENABLE_VAD: import.meta.env.VITE_ENABLE_VAD
  };
  console.log('环境变量（调试用）:', window.__ENV__);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

