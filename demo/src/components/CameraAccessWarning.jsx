import { useState, useEffect } from 'react';
import './CameraAccessWarning.css';

function CameraAccessWarning() {
  const [warning, setWarning] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const checkCameraAccess = () => {
      // 检查是否在安全上下文中
      const isSecureContext = window.isSecureContext || 
                             window.location.protocol === 'https:' ||
                             window.location.hostname === 'localhost' ||
                             window.location.hostname === '127.0.0.1';

      // 检查 mediaDevices API 是否可用
      const hasMediaDevices = !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia;

      // 如果不在安全上下文或 mediaDevices 不可用，显示警告
      if (!isSecureContext || !hasMediaDevices) {
        const currentUrl = `${window.location.protocol}//${window.location.hostname}${window.location.port ? ':' + window.location.port : ''}`;
        
        let warningType = 'error';
        let title = '⚠️ 摄像头访问受限';
        let message = '';
        let solutions = [];

        if (!isSecureContext && window.location.protocol !== 'https:') {
          warningType = 'error';
          title = '⚠️ 摄像头无法使用：需要 HTTPS 或 localhost';
          message = `当前访问方式：${currentUrl}`;
          solutions = [
            {
              title: '方案 1：使用 HTTPS（推荐，用于远程访问）',
              steps: [
                '如果使用 ngrok，请使用 HTTPS URL',
                '例如：https://xxxx.ngrok-free.app?server=https://yyyy.ngrok-free.app'
              ]
            },
            {
              title: '方案 2：使用 localhost（推荐，用于本地测试）',
              steps: [
                '访问：http://localhost:4100',
                'localhost 被视为安全上下文，可以使用 HTTP'
              ]
            },
            {
              title: '方案 3：配置浏览器（仅开发测试，不推荐）',
              steps: [
                'Chrome: 关闭浏览器，然后用以下命令启动：',
                `chrome.exe --unsafely-treat-insecure-origin-as-secure=${currentUrl}`,
                '注意：这仅用于开发，不建议生产环境使用'
              ]
            }
          ];
        } else if (!hasMediaDevices) {
          warningType = 'error';
          title = '⚠️ 浏览器不支持摄像头访问';
          message = '您的浏览器不支持 navigator.mediaDevices API';
          solutions = [
            {
              title: '解决方案：',
              steps: [
                '请使用现代浏览器：Chrome 60+、Edge 79+、Firefox 55+、Safari 11+',
                '更新浏览器到最新版本',
                '避免使用旧版浏览器或 IE'
              ]
            }
          ];
        }

        setWarning({
          type: warningType,
          title,
          message,
          solutions,
          currentUrl
        });
      }
    };

    checkCameraAccess();
  }, []);

  if (!warning || dismissed) {
    return null;
  }

  return (
    <div className={`camera-warning camera-warning-${warning.type}`}>
      <div className="camera-warning-content">
        <div className="camera-warning-header">
          <div className="camera-warning-title">{warning.title}</div>
          <button 
            className="camera-warning-close"
            onClick={() => setDismissed(true)}
            aria-label="关闭警告"
          >
            ×
          </button>
        </div>
        {warning.message && (
          <div className="camera-warning-message">{warning.message}</div>
        )}
        <div className="camera-warning-solutions">
          {warning.solutions.map((solution, index) => (
            <div key={index} className="camera-warning-solution">
              <div className="camera-warning-solution-title">{solution.title}</div>
              <ul className="camera-warning-solution-steps">
                {solution.steps.map((step, stepIndex) => (
                  <li key={stepIndex}>{step}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="camera-warning-footer">
          <button 
            className="camera-warning-dismiss"
            onClick={() => setDismissed(true)}
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}

export default CameraAccessWarning;


