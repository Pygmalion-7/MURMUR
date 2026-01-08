import { useState, useEffect, useRef, useMemo } from 'react';

function TranscriptionPanel({ 
  committedFinalText, 
  livePartialText,
  livePartialTexts, // 所有用户的实时文本 Map<userId, text>
  partialSegments, // 部分片段 Map<segmentId, segmentData>
  summary, 
  isTranscribing,
  onClose,
  currentUserLabel, // 当前用户标签，用于显示 livePartialText 的说话人
  currentUserId, // 当前用户ID，用于判断转录是否是当前用户的
  users, // 用户列表，用于获取用户标签
  meetingStartTime // 会议开始时间（毫秒时间戳），用于计算相对时间
}) {
  const transcriptEndRef = useRef(null);
  const [showSummary, setShowSummary] = useState(true);

  // 合并最终片段和部分片段，按时间戳排序
  const mergedTranscripts = useMemo(() => {
    const allItems = [];
    
    // 添加最终片段
    committedFinalText.forEach((item, index) => {
      const isObject = typeof item === 'object' && item !== null;
      allItems.push({
        type: 'final',
        segmentId: isObject ? (item.segmentId || `final_${index}`) : `final_${index}`,
        speaker: isObject ? (item.speaker || '?') : '?',
        text: isObject ? (item.text || '') : item,
        timestamp: isObject ? (item.timestamp || 0) : 0,
        userId: isObject ? (item.userId || null) : null,
        tStartMs: isObject ? (item.tStartMs || 0) : 0,
        tEndMs: isObject ? (item.tEndMs || 0) : 0
      });
    });
    
    // 添加部分片段
    if (partialSegments && partialSegments.size > 0) {
      partialSegments.forEach((segment, segmentId) => {
        allItems.push({
          type: 'partial',
          segmentId: segmentId,
          speaker: segment.speaker || '?',
          text: segment.text || '',
          timestamp: segment.timestamp || 0,
          userId: segment.userId || segment.participantId || null,
          tStartMs: segment.tStartMs || 0,
          tEndMs: segment.tEndMs || 0
        });
      });
    }
    
    // 按时间戳排序
    return allItems.sort((a, b) => {
      const timeA = a.timestamp || a.tStartMs || 0;
      const timeB = b.timestamp || b.tStartMs || 0;
      return timeA - timeB;
    });
  }, [committedFinalText, partialSegments]);

  // 自动滚动到底部
  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [committedFinalText, livePartialText, livePartialTexts, partialSegments]);

  // Format timestamp (MM:SS format) - 基于会议开始时间的相对时间
  // timestamp 应该是毫秒时间戳（绝对时间）
  const formatTimestamp = (timestamp) => {
    // 调试：确保返回英文格式
    if (!timestamp || timestamp === 0) {
      return '00:00';
    }
    
    // 调试日志：检查时间戳和会议开始时间
    if (!meetingStartTime || meetingStartTime <= 0) {
      console.warn('[转录面板] 没有会议开始时间，无法计算相对时间', {
        timestamp,
        meetingStartTime
      });
      return '00:00';
    }
    
    // 判断时间戳格式并转换为毫秒
    let absoluteTime;
    if (timestamp > 1000000000000) {
      // 是毫秒时间戳（大于 2001-09-09）
      absoluteTime = timestamp;
    } else if (timestamp > 1000000000) {
      // 是秒时间戳（大于 2001-09-09），转换为毫秒
      absoluteTime = timestamp * 1000;
    } else {
      // 如果时间戳很小（小于 1000000000），可能是相对秒数（向后兼容）
      // 这种情况下直接使用，不计算相对时间
      const relativeSeconds = Math.floor(timestamp);
      const minutes = Math.floor(relativeSeconds / 60);
      const secs = Math.floor(relativeSeconds % 60);
      return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    
    // 验证时间戳是否合理
    if (absoluteTime < meetingStartTime) {
      console.warn('[转录面板] 时间戳早于会议开始时间', {
        timestamp: absoluteTime,
        meetingStartTime,
        diff: absoluteTime - meetingStartTime
      });
      return '00:00';
    }
    
    // 计算相对时间（秒）
    const relativeSeconds = Math.floor((absoluteTime - meetingStartTime) / 1000);
    
    // 验证相对时间是否合理（不应该超过24小时）
    if (relativeSeconds > 86400) {
      console.warn('[转录面板] 相对时间异常大', {
        timestamp: absoluteTime,
        meetingStartTime,
        relativeSeconds,
        diff: absoluteTime - meetingStartTime
      });
      return '00:00';
    }
    
    // 确保不为负数
    const safeSeconds = Math.max(0, relativeSeconds);
    
    // 格式：分钟:秒钟（例如：00:05, 05:30）
    const minutes = Math.floor(safeSeconds / 60);
    const secs = Math.floor(safeSeconds % 60);
    const formatted = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    // 调试：确保返回英文格式
    if (formatted.includes('分') || formatted.includes('秒')) {
      console.error('[转录面板] 错误：时间格式包含中文！', formatted);
    }
    return formatted;
  };

  return (
    <div className="transcription-panel">
      {/* Header row: title on left, status indicator on right */}
      <div className="transcription-panel-header">
        <h3 className="transcription-title">Live Transcription</h3>
        <div className="transcribing-indicator">
          {isTranscribing && <span className="pulse-dot">●</span>}
          <span>Transcribing...</span>
        </div>
      </div>
      
      {/* 15px spacing, then divider */}
      <div className="transcription-divider"></div>
      
      {/* Scrollable transcription cards list */}
      <div className="transcription-cards-list">
        {mergedTranscripts.length > 0 || livePartialText || (livePartialTexts && livePartialTexts.size > 0) ? (
          <>
            {/* 合并的时间线：最终片段和部分片段按时间戳排序显示 */}
            {mergedTranscripts.map((item) => {
              const userId = item.userId;
              const isCurrentUser = currentUserId && userId && userId === currentUserId;
              
              // 获取用户标签
              const user = users?.find(u => u.userId === userId);
              const speaker = user?.label || item.speaker || '?';
              
              // 根据是否是当前用户设置头像样式
              const avatarClass = isCurrentUser 
                ? 'transcription-card-avatar transcription-card-avatar-current'
                : 'transcription-card-avatar transcription-card-avatar-other';
              
              // 部分片段使用不同的样式
              const textClass = item.type === 'partial' 
                ? 'transcription-card-text live-partial-text'
                : 'transcription-card-text';
              
              return (
                <div key={item.segmentId} className="transcription-card">
                  <div className={avatarClass}>
                    {speaker}
                  </div>
                  <div className="transcription-card-content">
                    <div className={textClass}>
                      {item.text}
                    </div>
                    <div className="transcription-card-timestamp">
                      {formatTimestamp(item.timestamp || 0)}
                    </div>
                  </div>
                </div>
              );
            })}
            {/* 显示所有用户的实时文本（livePartialTexts） */}
            {livePartialTexts && livePartialTexts.size > 0 && Array.from(livePartialTexts.entries()).map(([userId, text]) => {
              if (!text || !text.trim()) return null;
              
              const user = users?.find(u => u.userId === userId);
              const speaker = user?.label || '?';
              const isCurrentUser = currentUserId && userId === currentUserId;
              
              // 检查这个用户是否已经有部分片段在 mergedTranscripts 中显示
              const hasPartialSegment = mergedTranscripts.some(item => 
                item.userId === userId && item.type === 'partial'
              );
              
              // 如果已经有部分片段显示，就不重复显示实时文本
              if (hasPartialSegment) return null;
              
              const avatarClass = isCurrentUser 
                ? 'transcription-card-avatar transcription-card-avatar-current'
                : 'transcription-card-avatar transcription-card-avatar-other';
              
              return (
                <div key={`live-${userId}`} className="transcription-card">
                  <div className={avatarClass}>
                    {speaker}
                  </div>
                  <div className="transcription-card-content">
                    <div className="transcription-card-text live-partial-text">
                      {text}
                    </div>
                    <div className="transcription-card-timestamp">
                      {formatTimestamp(Date.now())}
                    </div>
                  </div>
                </div>
              );
            })}
            {/* 向后兼容：如果只有livePartialText（旧版本），显示它 */}
            {mergedTranscripts.length === 0 && (!livePartialTexts || livePartialTexts.size === 0) && livePartialText && (
              <div className="transcription-card">
                <div className="transcription-card-avatar transcription-card-avatar-current">
                  {currentUserLabel || '?'}
                </div>
                <div className="transcription-card-content">
                  <div className="transcription-card-text live-partial-text">
                    {livePartialText}
                  </div>
                  <div className="transcription-card-timestamp">
                    {formatTimestamp(Date.now())}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          isTranscribing && (
            <div className="transcription-empty">
              Waiting for audio input...
            </div>
          )
        )}
        <div ref={transcriptEndRef} />
      </div>
    </div>
  );
}

export default TranscriptionPanel;

