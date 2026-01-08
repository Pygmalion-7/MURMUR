import { memo, useMemo, useRef, useEffect } from 'react';
import VideoTile from './VideoTile';

function VideoGrid({ 
  users, 
  giniCoefficient, 
  totalScore, 
  currentUserId, 
  isCameraOn, 
  cameraStream,
  screenStream,
  isSharingScreen,
  onToggleCamera,
  remoteStreams,
  onUnpinNote // 取消 pin note 的回调函数
}) {
  // 根据标签确定固定位置：A=左上, B=右上, C=左下, D=右下
  const getPositionByLabel = (label) => {
    switch(label) {
      case 'A': return 'top-left';    // A 固定在左上角
      case 'B': return 'top-right';   // B 固定在右上角
      case 'C': return 'bottom-left'; // C 固定在左下角
      case 'D': return 'bottom-right'; // D 固定在右下角
      default: return 'bottom-right';
    }
  };

  const screenShareVideoRef = useRef(null);

  // 设置屏幕分享视频流
  useEffect(() => {
    if (screenShareVideoRef.current && screenStream) {
      screenShareVideoRef.current.srcObject = screenStream;
    } else if (screenShareVideoRef.current && !screenStream) {
      screenShareVideoRef.current.srcObject = null;
    }
  }, [screenStream]);

  // 使用 useMemo 缓存计算结果，避免不必要的重新计算
  const { displayUsers, allUsersJoined } = useMemo(() => {
    // 调试日志：检查用户列表
    console.log('VideoGrid: 接收到的用户列表:', users.map(u => ({
      userId: u?.userId,
      label: u?.label,
      hasLabel: !!u?.label
    })));
    
    // 标签顺序
    const labels = ['A', 'B', 'C', 'D'];
    
    // 根据标签排序用户，确保固定位置
    const sortedUsers = [...users].sort((a, b) => {
      const order = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
      return (order[a.label] || 99) - (order[b.label] || 99);
    });
    
    // 确保最多4个位置，不足的用空位填充
    const displayUsers = [];
    labels.forEach(label => {
      const user = sortedUsers.find(u => u && u.label === label);
      displayUsers.push(user || null);
    });

    // 检查是否有2个及以上用户在场（基于实际有用户对象的位置）
    const actualUserCount = displayUsers.filter(u => u !== null).length;
    const allUsersJoined = actualUserCount >= 2;
    
    console.log('VideoGrid: allUsersJoined:', allUsersJoined, 'users.length:', users.length, 'actualUserCount:', actualUserCount);

    return { displayUsers, allUsersJoined };
  }, [users]);

  return (
    <div className="video-grid">
      {displayUsers.map((user, index) => {
        const remoteStream = user ? remoteStreams.get(user.userId) : null;
        const isCurrentUserTile = user?.userId === currentUserId;
        const hasVideo = (isCurrentUserTile && isCameraOn && cameraStream) || 
                        (!isCurrentUserTile && remoteStream);
        const position = user ? getPositionByLabel(user.label) : getPositionByLabel(['A', 'B', 'C', 'D'][index]);
        
        // 调试日志：检查每个用户的气泡显示条件
        if (user) {
          console.log(`VideoGrid: 用户 ${user.label} (${user.userId}) - showBubble: ${allUsersJoined}, user存在: ${!!user}`);
        }
        
        return (
          <VideoTile
            key={user?.userId || `empty-${index}`}
            user={user}
            giniCoefficient={giniCoefficient}
            totalScore={totalScore}
            isCurrentUser={isCurrentUserTile}
            isCameraOn={isCameraOn}
            cameraStream={cameraStream}
            screenStream={isCurrentUserTile ? screenStream : null}
            isSharingScreen={isCurrentUserTile ? isSharingScreen : false}
            onToggleCamera={onToggleCamera}
            remoteStream={remoteStream}
            position={position}
            showBubble={allUsersJoined}
            onUnpinNote={onUnpinNote}
            userCount={users.length}
          />
        );
      })}
    </div>
  );
}

// 使用 memo 优化，只有在 props 实际变化时才重新渲染
// 使用默认的浅比较，确保 props 引用变化时才重新渲染
export default memo(VideoGrid);
