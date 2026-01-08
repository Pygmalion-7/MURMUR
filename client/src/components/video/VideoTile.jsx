import { useRef, useEffect } from 'react';
import ParticipationBubble from './ParticipationBubble';
import Reaction from '../Reaction';
import PinNote from '../PinNote';

function VideoTile({ 
  user, 
  giniCoefficient, 
  totalScore, 
  isCurrentUser, 
  isCameraOn, 
  cameraStream,
  screenStream,
  isSharingScreen,
  onToggleCamera,
  remoteStream,
  position, // 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  showBubble = false, // 是否显示气泡（需要2个及以上用户在场）
  onUnpinNote, // 取消 pin note 的回调函数
  userCount // 房间内用户数量
}) {
  const videoRef = useRef(null);

  // 同步本地摄像头流或屏幕分享流
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isCurrentUser) return;

    // 优先显示屏幕分享，如果没有屏幕分享则显示摄像头
    const streamToUse = isSharingScreen && screenStream ? screenStream : (isCameraOn && cameraStream ? cameraStream : null);

    if (streamToUse) {
      console.log('设置本地视频流', streamToUse, { isSharingScreen, hasScreenStream: !!screenStream, hasCameraStream: !!cameraStream });
      
      // 检查视频轨道状态
      const videoTracks = streamToUse.getVideoTracks();
      if (videoTracks.length === 0) {
        console.error('视频流中没有视频轨道！');
        return;
      }
      
      const track = videoTracks[0];
      console.log('视频轨道状态:', {
        enabled: track.enabled,
        readyState: track.readyState,
        muted: track.muted
      });
      
      // 如果轨道已经结束，说明流有问题
      if (track.readyState === 'ended') {
        console.error('视频轨道已经结束！无法使用此流。');
        return;
      }
      
      // 确保轨道已启用
      if (!track.enabled) {
        track.enabled = true;
        console.log('已启用视频轨道');
      }
      
      // 监听轨道结束事件
      const handleTrackEnded = () => {
        console.error('视频轨道意外结束！readyState:', track.readyState);
        // 轨道结束后，尝试重新获取摄像头
        // 这里可以触发一个事件通知父组件
      };
      track.addEventListener('ended', handleTrackEnded);
      
      // 设置 srcObject（只在不同时才设置，避免重复设置导致问题）
      if (video.srcObject !== streamToUse) {
        // 先清除之前的流（但不停止轨道）
        const oldStream = video.srcObject;
        if (oldStream && oldStream !== streamToUse) {
          // 不停止旧流的轨道，因为可能还在使用
          video.srcObject = null;
        }
        
        video.srcObject = streamToUse;
        console.log('srcObject 已设置', { isSharingScreen, streamType: isSharingScreen ? 'screen' : 'camera' });
      } else {
        console.log('srcObject 已经是当前流');
      }

      // 定义事件处理函数
      const handleLoadedMetadata = () => {
        console.log('视频元数据加载完成', {
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          readyState: video.readyState
        });
        
        // 检查视频轨道的实际设置
        if (streamToUse) {
          const track = streamToUse.getVideoTracks()[0];
          if (track) {
            const settings = track.getSettings();
            console.log('视频轨道实际设置:', settings);
            console.log('轨道状态:', {
              enabled: track.enabled,
              readyState: track.readyState
            });
          }
        }
      };

      const handleLoadedData = () => {
        console.log('视频数据加载完成');
      };

      const handleCanPlay = () => {
        console.log('视频可以播放');
        video.play().catch(err => {
          console.error('视频播放失败:', err);
        });
      };

      const handlePlay = () => {
        console.log('视频开始播放');
        // 播放后检查轨道状态
        setTimeout(() => {
          const track = cameraStream.getVideoTracks()[0];
          if (track) {
            console.log('播放后轨道状态:', {
              enabled: track.enabled,
              readyState: track.readyState,
              videoWidth: video.videoWidth,
              videoHeight: video.videoHeight
            });
            
            // 如果轨道已结束，说明有问题
            if (track.readyState === 'ended') {
              console.error('轨道在播放后结束！');
            }
          }
        }, 300);
      };

      const handleResize = () => {
        console.log('视频尺寸变化', {
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight
        });
      };

      // 添加事件监听器
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      video.addEventListener('loadeddata', handleLoadedData);
      video.addEventListener('canplay', handleCanPlay);
      video.addEventListener('play', handlePlay);
      video.addEventListener('resize', handleResize);
      
      // 确保视频元素有尺寸
      console.log('视频元素尺寸:', {
        offsetWidth: video.offsetWidth,
        offsetHeight: video.offsetHeight,
        clientWidth: video.clientWidth,
        clientHeight: video.clientHeight
      });
      
      // 对于 MediaStream，不需要调用 load()
      // 直接播放即可
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log('视频播放成功');
          })
          .catch(err => {
            console.error('视频播放失败:', err);
            // 如果自动播放失败，等待一下再试
            setTimeout(() => {
              video.play().catch(e => console.error('重试播放失败:', e));
            }, 500);
          });
      }

      // 清理函数
      return () => {
        // 移除事件监听器
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        video.removeEventListener('loadeddata', handleLoadedData);
        video.removeEventListener('canplay', handleCanPlay);
        video.removeEventListener('play', handlePlay);
        video.removeEventListener('resize', handleResize);
        
        // 移除轨道事件监听器
        if (track) {
          track.removeEventListener('ended', handleTrackEnded);
        }
        
        // 注意：这里不清除 srcObject，因为流可能还在使用
        // 流的清理应该由父组件控制
      };
    } else {
      if (video.srcObject) {
        video.srcObject = null;
      }
    }
  }, [isCameraOn, cameraStream, isSharingScreen, screenStream, isCurrentUser]);

  // 同步远程视频流
  useEffect(() => {
    if (videoRef.current && !isCurrentUser) {
      if (remoteStream) {
        console.log('设置远程视频流', remoteStream);
        
        // 检查音频和视频轨道
        const audioTracks = remoteStream.getAudioTracks();
        const videoTracks = remoteStream.getVideoTracks();
        console.log('远程流轨道信息:', {
          videoTracks: videoTracks.length,
          audioTracks: audioTracks.length,
          totalTracks: remoteStream.getTracks().length
        });
        
        // 检查视频轨道
        videoTracks.forEach((track, index) => {
          console.log(`远程视频轨道 ${index} 状态:`, {
            enabled: track.enabled,
            readyState: track.readyState,
            muted: track.muted,
            id: track.id,
            label: track.label
          });
          // 确保视频轨道已启用
          if (!track.enabled) {
            track.enabled = true;
            console.log('已启用远程视频轨道');
          }
        });
        
        // 检查音频轨道
        audioTracks.forEach(track => {
          console.log('远程音频轨道状态:', {
            enabled: track.enabled,
            readyState: track.readyState,
            muted: track.muted
          });
          // 确保音频轨道已启用
          if (!track.enabled) {
            track.enabled = true;
            console.log('已启用远程音频轨道');
          }
        });
        
        // 监听轨道变化
        const handleTrackEnded = (event) => {
          const track = event.target || event.track;
          if (track && track.kind) {
            console.warn('远程轨道结束:', track.kind, track.id);
          } else {
            console.warn('远程轨道结束（无法获取轨道信息）:', event);
          }
        };
        
        remoteStream.getTracks().forEach(track => {
          if (track) {
            track.addEventListener('ended', handleTrackEnded);
          }
        });
        
        videoRef.current.srcObject = remoteStream;
        // 确保远程视频不被静音（这样才能听到声音）
        videoRef.current.muted = false;
        videoRef.current.volume = 1.0;
        
        // 添加播放事件监听
        const handleLoadedMetadata = () => {
          console.log('远程视频元数据加载完成:', {
            videoWidth: videoRef.current.videoWidth,
            videoHeight: videoRef.current.videoHeight,
            readyState: videoRef.current.readyState
          });
        };
        
        const handleCanPlay = () => {
          console.log('远程视频可以播放');
        };
        
        const handlePlay = () => {
          console.log('远程视频开始播放');
        };
        
        videoRef.current.addEventListener('loadedmetadata', handleLoadedMetadata);
        videoRef.current.addEventListener('canplay', handleCanPlay);
        videoRef.current.addEventListener('play', handlePlay);
        
        const playPromise = videoRef.current.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              console.log('远程视频播放成功');
            })
            .catch(err => {
              console.error('远程视频播放失败:', err);
              // 重试播放
              setTimeout(() => {
                videoRef.current?.play().catch(e => console.error('重试播放失败:', e));
              }, 500);
            });
        }
        
        // 清理函数
        return () => {
          remoteStream.getTracks().forEach(track => {
            track.removeEventListener('ended', handleTrackEnded);
          });
          videoRef.current?.removeEventListener('loadedmetadata', handleLoadedMetadata);
          videoRef.current?.removeEventListener('canplay', handleCanPlay);
          videoRef.current?.removeEventListener('play', handlePlay);
        };
      } else {
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      }
    }
  }, [remoteStream, isCurrentUser]);

  if (!user) {
    return (
      <div className="video-tile-container video-tile-empty">
        <div className="video-placeholder-empty">
          <div className="empty-icon">+</div>
        </div>
      </div>
    );
  }

  const participationRatio = totalScore > 0 ? (user.participationScore / totalScore) * 100 : 0;
  // 对于当前用户：如果有屏幕分享则显示屏幕分享，否则显示摄像头；对于其他用户：显示远程流
  const hasVideo = (isCurrentUser && ((isSharingScreen && screenStream) || (isCameraOn && cameraStream))) || (!isCurrentUser && remoteStream);

  // 调试日志：检查用户对象和标签
  useEffect(() => {
    if (user) {
      console.log(`VideoTile [${position}]:`, {
        userId: user.userId,
        label: user.label,
        hasLabel: !!user.label,
        hasVideo: hasVideo,
        showBubble: showBubble,
        participationScore: user.participationScore
      });
    }
  }, [user, position, hasVideo, showBubble]);

  // 根据 tile 在网格中的位置，计算气泡 wrapper 的类名
  // 所有blob共享网格中心，每个tile只显示其用户的blob切片
  // 网格中心相对于每个tile的位置：
  // top-left tile → 网格中心在右下角外部（right: -50%, bottom: -50%）
  // top-right tile → 网格中心在左下角外部（left: -50%, bottom: -50%）
  // bottom-left tile → 网格中心在右上角外部（right: -50%, top: -50%）
  // bottom-right tile → 网格中心在左上角外部（left: -50%, top: -50%）
  const getBubbleWrapperClass = () => {
    switch(position) {
      case 'top-left': return 'bubble-wrapper bubble-grid-center-top-left';
      case 'top-right': return 'bubble-wrapper bubble-grid-center-top-right';
      case 'bottom-left': return 'bubble-wrapper bubble-grid-center-bottom-left';
      case 'bottom-right': return 'bubble-wrapper bubble-grid-center-bottom-right';
      default: return 'bubble-wrapper bubble-grid-center-bottom-right';
    }
  };

  const bubbleWrapperClass = getBubbleWrapperClass();

  // 确保用户标签存在，如果不存在则使用默认值
  const userLabel = user?.label || '?';

  // 检查用户是否举手
  const isRaisingHand = user?.isRaisingHand || false;

  return (
    <div className={`video-tile-container ${!hasVideo ? 'video-tile-no-camera' : ''} ${isRaisingHand ? 'video-tile-raising-hand' : ''}`}>
      {/* 视频内容区域 */}
      <div className="video-content">
        {/* 视频流 - 始终渲染，通过样式控制显示/隐藏 */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isCurrentUser}
          className={`video-stream ${hasVideo ? 'video-stream-active' : 'video-stream-hidden'} ${isSharingScreen ? 'screen-share' : ''}`}
        />
        
        {/* 占位符 - 没有视频时显示虚线框和居中标签 */}
        {!hasVideo && (
          <div className="video-placeholder">
            <div className="video-placeholder-circle">
              {userLabel}
            </div>
          </div>
        )}

        {/* 用户头像 - 有视频时显示在角落 */}
        {hasVideo && (
          <div className={`video-avatar video-avatar-${position}`}>
            <div className="avatar-circle">
              {userLabel}
            </div>
          </div>
        )}

      </div>

      {/* 参与度气泡 - 气泡中心在外部，只有切片在视频框内可见 */}
      {showBubble && user && (
        <div className={bubbleWrapperClass}>
          <ParticipationBubble
            score={user.participationScore}
            ratio={participationRatio}
            giniCoefficient={giniCoefficient}
            label={userLabel}
            position={position}
            userCount={userCount}
          />
        </div>
      )}

      {/* Pin Notes - 左下角 */}
      {user.pinNotes && user.pinNotes.length > 0 && (
        <div className="pin-notes-wrapper">
          {user.pinNotes.map((pin, idx) => (
            <PinNote 
              key={idx} 
              note={pin.note || pin.text || pin}
              userId={user.userId}
              pinIndex={idx}
              onUnpin={onUnpinNote}
              isCurrentUser={isCurrentUser}
            />
          ))}
        </div>
      )}

      {/* Reaction - 右上角 */}
      {user.lastReaction && (
        <Reaction
          key={`${user.userId}-${user.lastReaction.timestamp}-${user.lastReaction.reaction}`}
          reaction={user.lastReaction.reaction}
          timestamp={user.lastReaction.timestamp}
          onExpire={() => {}}
        />
      )}
    </div>
  );
}

export default VideoTile;

