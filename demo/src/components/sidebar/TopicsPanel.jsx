import { useMemo, useState, useEffect, useRef } from 'react';
import WordCloud from './WordCloud';
import { extractKeywords } from '../../utils/textProcessor';
import HighlightBorder from '../HighlightBorder';

function TopicsPanel({ messages, transcriptionTexts, highlightPromptIndex }) {
  const [displayWords, setDisplayWords] = useState([]);
  const intervalRef = useRef(null);
  const prevMessagesRef = useRef(null);
  const prevTranscriptionTextsRef = useRef(null);
  const lastWordsRef = useRef([]);
  const messagesRef = useRef(messages);
  const transcriptionTextsRef = useRef(transcriptionTexts);
  const wordCloudContainerRef = useRef(null);
  const topicsPanelRef = useRef(null);

  // 比较数据是否有变化
  const hasDataChanged = (newMessages, newTranscriptionTexts) => {
    // 比较消息数量
    const prevMessages = prevMessagesRef.current;
    const prevTranscriptionTexts = prevTranscriptionTextsRef.current;
    
    if (!prevMessages && !prevTranscriptionTexts) {
      // 首次检查，如果有数据就认为有变化
      return (newMessages && newMessages.length > 0) || (newTranscriptionTexts && newTranscriptionTexts.length > 0);
    }

    // 比较消息数组
    const messagesChanged = 
      (!prevMessages && newMessages && newMessages.length > 0) ||
      (!newMessages && prevMessages && prevMessages.length > 0) ||
      (prevMessages && newMessages && (
        prevMessages.length !== newMessages.length ||
        prevMessages.some((msg, idx) => {
          const newMsg = newMessages[idx];
          return !newMsg || msg.id !== newMsg.id || msg.text !== newMsg.text;
        })
      ));

    // 比较转写文本数组
    const transcriptionChanged = 
      (!prevTranscriptionTexts && newTranscriptionTexts && newTranscriptionTexts.length > 0) ||
      (!newTranscriptionTexts && prevTranscriptionTexts && prevTranscriptionTexts.length > 0) ||
      (prevTranscriptionTexts && newTranscriptionTexts && (
        prevTranscriptionTexts.length !== newTranscriptionTexts.length ||
        prevTranscriptionTexts.some((item, idx) => {
          const newItem = newTranscriptionTexts[idx];
          // 比较文本内容（支持字符串和对象格式）
          const prevText = typeof item === 'string' ? item : (item?.text || '');
          const newText = typeof newItem === 'string' ? newItem : (newItem?.text || '');
          return prevText !== newText;
        })
      ));

    return messagesChanged || transcriptionChanged;
  };

  // 提取关键词的辅助函数
  const extractAllWords = (msgs, transcripts) => {
    const allTexts = [];
    
    // 添加聊天消息文本
    if (msgs && msgs.length > 0) {
      const chatTexts = msgs.map(msg => msg.text || '').filter(text => text.trim());
      allTexts.push(...chatTexts);
    }
    
    // 添加语音转写文本
    if (transcripts && transcripts.length > 0) {
      // 处理转录文本：可能是字符串数组或对象数组
      const transcriptTexts = transcripts.map(item => {
        // 如果是字符串，直接返回
        if (typeof item === 'string') {
          return item;
        }
        // 如果是对象，提取text属性
        if (typeof item === 'object' && item !== null) {
          return item.text || '';
        }
        return '';
      }).filter(text => text.trim());
      allTexts.push(...transcriptTexts);
    }
    
    // 如果没有任何文本，返回空数组
    if (allTexts.length === 0) {
      return [];
    }
    
    // 从所有文本中提取关键词，最多20个
    return extractKeywords(allTexts, 2, 20);
  };

  // 更新 ref 以获取最新值
  useEffect(() => {
    messagesRef.current = messages;
    transcriptionTextsRef.current = transcriptionTexts;
  }, [messages, transcriptionTexts]);

  // 每2秒检查一次是否有新消息
  useEffect(() => {
    // 立即设置初始值（仅在首次有数据时）
    const initialWords = extractAllWords(messages, transcriptionTexts);
    if (initialWords.length > 0 && displayWords.length === 0) {
      setDisplayWords(initialWords);
      lastWordsRef.current = initialWords;
      prevMessagesRef.current = messages ? [...messages] : null;
      prevTranscriptionTextsRef.current = transcriptionTexts ? [...transcriptionTexts] : null;
    }

    // 清除旧的定时器
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    // 设置定时器，每2秒检查一次
    intervalRef.current = setInterval(() => {
      // 使用 ref 获取最新的值
      const currentMessages = messagesRef.current;
      const currentTranscriptionTexts = transcriptionTextsRef.current;
      
      // 检查数据是否有变化
      if (hasDataChanged(currentMessages, currentTranscriptionTexts)) {
        console.log('TopicsPanel: 检测到新消息，更新词云');
        
        // 提取新的关键词
        const newWords = extractAllWords(currentMessages, currentTranscriptionTexts);
        
        // 比较关键词是否有实际变化（避免相同内容重复渲染）
        const wordsChanged = 
          lastWordsRef.current.length !== newWords.length ||
          lastWordsRef.current.some((word, idx) => {
            const newWord = newWords[idx];
            return !newWord || word.text !== newWord.text || word.weight !== newWord.weight;
          });

        if (wordsChanged && newWords.length > 0) {
          setDisplayWords(newWords);
          lastWordsRef.current = newWords;
          console.log('TopicsPanel: 词云已更新，词数:', newWords.length);
        } else {
          console.log('TopicsPanel: 关键词无变化，跳过渲染');
        }

        // 更新引用
        prevMessagesRef.current = currentMessages ? [...currentMessages] : null;
        prevTranscriptionTextsRef.current = currentTranscriptionTexts ? [...currentTranscriptionTexts] : null;
      } else {
        console.log('TopicsPanel: 无新消息，跳过更新');
      }
    }, 2000); // 2秒

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [messages, transcriptionTexts, displayWords.length]);

  return (
    <div className="topics-panel topic-panel">
      {/* 白色背景卡片 */}
      <div ref={topicsPanelRef} className="topics-panel-card topic-panel-card">
        {/* 标题 */}
        <div className="topics-title">
          <p className="topics-title-text">Live Topics</p>
        </div>
        <div className="chat-divider"></div>
        
        {/* 合并的词云 */}
        <div className="topic-section topic-section-full">
          <div ref={wordCloudContainerRef} className="wordcloud-container">
            {displayWords.length > 0 ? (
              <WordCloud words={displayWords} width={315} height={170} />
            ) : (
              <div className="wordcloud-empty">No discussion content yet</div>
            )}
          </div>
        </div>
        
        {/* 页脚 */}
        <div className="topic-footer">
          <p className="topic-footer-text">Based on recent discussion</p>
        </div>
      </div>
      
      {/* 高亮边框：提示0 - 整个 TopicsPanel */}
      <HighlightBorder 
        targetRef={topicsPanelRef} 
        visible={highlightPromptIndex === 2} 
        mode="panel"
        offset={0}
      />
    </div>
  );
}

export default TopicsPanel;


