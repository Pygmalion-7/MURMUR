import { useRef, useEffect } from 'react';

function VideoBox({ user, isCurrentUser, children }) {
  const videoRef = useRef(null);

  useEffect(() => {
    // 如果是当前用户，尝试获取本地摄像头
    if (isCurrentUser && videoRef.current) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((stream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        })
        .catch((err) => {
          console.log('无法访问摄像头:', err);
          // 如果无法访问摄像头，显示占位符
          if (videoRef.current) {
            videoRef.current.style.display = 'none';
          }
        });
    }

    // 清理函数
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = videoRef.current.srcObject.getTracks();
        tracks.forEach((track) => track.stop());
      }
    };
  }, [isCurrentUser]);

  return (
    <div className="video-box-container">
      <div className="video-box">
        {isCurrentUser ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="video-element"
          />
        ) : (
          <div className="video-placeholder">
            <div className="video-placeholder-icon">📹</div>
            <div className="video-placeholder-label">用户 {user.label}</div>
          </div>
        )}
        <div className="video-box-label">
          <span className="video-label-text">{user.label}</span>
        </div>
        {/* 子元素（气泡、Pin Notes、Reaction等）会叠加在视频框上 */}
        {children}
      </div>
    </div>
  );
}

export default VideoBox;

