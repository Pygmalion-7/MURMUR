import { useState, useEffect, useRef } from 'react';
import { SENTENCE_STARTER_TEMPLATES, GENERIC_SENTENCE_STARTERS } from '../config/collaborationPrompts.js';
import { extractKeywords } from '../utils/textProcessor.js';
import ChatBubblesQuestionPurpleIcon from '../assets/ChatBubblesQuestionPurple.svg';

/**
 * 句式起始提示条组件
 * 常驻但不抢眼，只有用户点击时才展开
 */
function SentenceStarterBar({ 
  visible, 
  messages, 
  transcriptionTexts, 
  onSelectStarter 
}) {
  const [expanded, setExpanded] = useState(false);
  const [starters, setStarters] = useState([]);
  const expandedRef = useRef(null);

  // 从词云数据中提取话题关键词
  useEffect(() => {
    if (expanded) {
      // 合并消息和转录文本
      const allTexts = [];
      if (messages && messages.length > 0) {
        allTexts.push(...messages.map(msg => msg.text || '').filter(text => text.trim()));
      }
      if (transcriptionTexts && transcriptionTexts.length > 0) {
        allTexts.push(...transcriptionTexts);
      }

      // 提取关键词
      const keywords = extractKeywords(allTexts, 2, 5); // 最多5个关键词
      const keyword = keywords.length > 0 ? keywords[0].text : null;

      // 生成句式起始语
      if (keyword) {
        // 使用模板替换关键词
        const generatedStarters = SENTENCE_STARTER_TEMPLATES.map(template => 
          template.replace('{keyword}', keyword)
        );
        setStarters(generatedStarters);
      } else {
        // 使用通用模板
        setStarters(GENERIC_SENTENCE_STARTERS);
      }
    }
  }, [expanded, messages, transcriptionTexts]);

  // 点击空白处自动收起
  useEffect(() => {
    if (!expanded) return;

    const handleClickOutside = (event) => {
      if (expandedRef.current && !expandedRef.current.contains(event.target)) {
        setExpanded(false);
      }
    };

    // 添加事件监听器
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    // 清理事件监听器
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [expanded]);

  if (!visible) return null;

  return (
    <div className="sentence-starter-bar">
      {!expanded ? (
        <button 
          className="sentence-starter-bar-trigger"
          onClick={() => setExpanded(true)}
        >
          <img src={ChatBubblesQuestionPurpleIcon} alt="" className="sentence-starter-bar-icon" />
          <span className="sentence-starter-bar-text">Need a Starter?</span>
        </button>
      ) : (
        <div className="sentence-starter-bar-expanded" ref={expandedRef}>
          <div className="sentence-starter-bar-options">
            {starters.map((starter, index) => (
              <button
                key={index}
                className="sentence-starter-bar-option"
                onClick={() => {
                  if (onSelectStarter) {
                    onSelectStarter(starter);
                  }
                  setExpanded(false);
                  // 30秒后恢复为 "Need a starter?" 状态
                  setTimeout(() => {
                    setExpanded(false);
                  }, 30000);
                }}
              >
                {starter}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default SentenceStarterBar;

