import { useState, useEffect, useMemo, useRef } from 'react';

/**
 * Admin Control Panel
 * For manually triggering various prompts, used for testing and demonstration
 */
function AdminControlPanel({ 
  onTriggerTeamPromptLevel1,
  onTriggerTeamPromptLevel2,
  onTriggerIndividualPrompt,
  onTriggerSentenceStarter,
  onSetGiniCoefficient,
  onSetUserParticipation,
  onAdminActionForUser, // 管理员为特定用户发送操作的函数
  users = [] // 接收用户列表
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  // 拖拽相关状态
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartPosRef = useRef({ x: 0, y: 0 }); // 使用ref存储起始位置，避免闭包问题
  const hasMovedRef = useRef(false); // 使用ref标记是否发生了移动
  const panelRef = useRef(null);
  
  // 从localStorage加载保存的位置
  useEffect(() => {
    const savedPosition = localStorage.getItem('adminPanelPosition');
    if (savedPosition) {
      try {
        const { x, y } = JSON.parse(savedPosition);
        setPosition({ x, y });
      } catch (e) {
        console.warn('Failed to load admin panel position:', e);
      }
    } else {
      // 默认位置：右上角
      setPosition({ x: window.innerWidth - 325, y: 100 });
    }
  }, []);
  
  // 保存位置到localStorage
  useEffect(() => {
    if (position.x !== 0 || position.y !== 0) {
      localStorage.setItem('adminPanelPosition', JSON.stringify(position));
    }
  }, [position]);
  
  // 处理鼠标按下（开始拖拽）
  const handleMouseDown = (e) => {
    // 只在header上可以拖拽，避免与按钮冲突
    // 如果点击的是按钮或其子元素，不触发拖拽
    if (e.target.closest('.admin-control-panel-toggle') || 
        e.target.closest('button')) {
      return; // 按钮不触发拖拽
    }
    
    setIsDragging(true);
    hasMovedRef.current = false; // 重置移动标记
    dragStartPosRef.current = { x: e.clientX, y: e.clientY }; // 保存起始位置
    const rect = panelRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    }
    e.preventDefault();
  };
  
  // 处理鼠标移动（拖拽中）
  useEffect(() => {
    if (!isDragging) return;
    
    const handleMouseMove = (e) => {
      // 检查是否发生了移动（超过阈值才认为是拖拽）
      const moveDistance = Math.sqrt(
        Math.pow(e.clientX - dragStartPosRef.current.x, 2) + 
        Math.pow(e.clientY - dragStartPosRef.current.y, 2)
      );
      
      // 如果移动距离超过5px，标记为已移动
      if (moveDistance > 5) {
        hasMovedRef.current = true;
      }
      
      const newX = e.clientX - dragOffset.x;
      const newY = e.clientY - dragOffset.y;
      
      // 限制在视窗内
      const maxX = window.innerWidth - (panelRef.current?.offsetWidth || 300);
      const maxY = window.innerHeight - (panelRef.current?.offsetHeight || 100);
      
      setPosition({
        x: Math.max(0, Math.min(newX, maxX)),
        y: Math.max(0, Math.min(newY, maxY))
      });
    };
    
    const handleMouseUp = (e) => {
      const wasDragging = isDragging;
      const didMove = hasMovedRef.current;
      
      setIsDragging(false);
      
      // 只有在没有移动的情况下（纯点击），才触发折叠
      // 如果发生了拖拽，则不触发折叠
      if (wasDragging && !didMove && 
          !e.target.closest('.admin-control-panel-toggle') && 
          !e.target.closest('button')) {
        // 纯点击，触发折叠
        setIsCollapsed(prev => !prev);
      }
      
      // 重置移动标记
      hasMovedRef.current = false;
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragOffset]);
  
  // 初始化四个用户的参与度值
  const getUserScore = (label) => {
    const user = users.find(u => u.label === label);
    return user ? (user.participationScore || 0) : 0;
  };
  
  const [userScores, setUserScores] = useState({
    A: getUserScore('A'),
    B: getUserScore('B'),
    C: getUserScore('C'),
    D: getUserScore('D')
  });


  // 当users变化时更新滑块值
  useEffect(() => {
    const updateScores = () => {
      setUserScores({
        A: getUserScore('A'),
        B: getUserScore('B'),
        C: getUserScore('C'),
        D: getUserScore('D')
      });
    };
    updateScores();
  }, [users]);

  // 计算Gini系数的函数 - 只基于实际存在的用户
  const calculateGini = (usersArray) => {
    if (!usersArray || usersArray.length === 0) return 0;
    
    // 只使用实际存在的用户的分数
    const scores = usersArray.map(u => u.participationScore || 0);
    const totalScore = scores.reduce((sum, score) => sum + score, 0);
    
    if (totalScore === 0) return 0;
    if (scores.length === 1) return 1;
    
    const sortedScores = [...scores].sort((a, b) => a - b);
    const n = sortedScores.length;
    let sumIY = 0;
    for (let i = 0; i < n; i++) {
      sumIY += (i + 1) * sortedScores[i];
    }
    const gini = (2 * sumIY) / (n * totalScore) - (n + 1) / n;
    return Math.max(0, Math.min(1, gini));
  };

  // 实时计算Gini系数 - 基于实际存在的用户
  const currentGini = useMemo(() => {
    return calculateGini(users);
  }, [users]);

  // 当Gini系数变化时，通知父组件
  useEffect(() => {
    onSetGiniCoefficient(currentGini);
  }, [currentGini, onSetGiniCoefficient]);

  // 处理滑块变化
  const handleSliderChange = (label, value) => {
    const newScores = {
      ...userScores,
      [label]: parseFloat(value) || 0
    };
    setUserScores(newScores);
    
    // 更新用户参与度
    const user = users.find(u => u.label === label);
    if (user) {
      onSetUserParticipation(user.userId || label, value);
    } else {
      // 如果用户不存在，也尝试更新（可能是在管理员模式下）
      onSetUserParticipation(label, value);
    }
  };

  return (
    <div 
      ref={panelRef}
      className={`admin-control-panel ${isCollapsed ? 'collapsed' : ''} ${isDragging ? 'dragging' : ''}`}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        right: 'auto'
      }}
    >
      <div 
        className="admin-control-panel-header"
        onMouseDown={handleMouseDown}
        onClick={(e) => {
          // 如果点击的是按钮，不处理（按钮有自己的onClick）
          if (e.target.closest('.admin-control-panel-toggle') || 
              e.target.closest('button')) {
            return;
          }
          // 如果发生了拖拽，阻止点击事件触发折叠
          // 折叠功能完全由handleMouseUp处理，这里只阻止事件传播
          if (hasMovedRef.current || isDragging) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }}
        title={isCollapsed ? 'Click to expand, Drag to move' : 'Click to collapse, Drag to move'}
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      >
        <h3>Admin Control Panel</h3>
        <button 
          className="admin-control-panel-toggle"
          onClick={(e) => {
            e.stopPropagation();
            setIsCollapsed(!isCollapsed);
          }}
          title={isCollapsed ? 'Expand' : 'Collapse'}
        >
          {isCollapsed ? '▶' : '◀'}
        </button>
      </div>
      
      {!isCollapsed && (
        <div className="admin-control-panel-content">
          <div className="admin-control-panel-section">
        <h4>Team Prompts</h4>
        <div className="admin-control-buttons">
          <button 
            className="admin-control-btn"
            onClick={onTriggerTeamPromptLevel1}
          >
            Trigger Level 1 Team Prompt
          </button>
          <button 
            className="admin-control-btn"
            onClick={onTriggerTeamPromptLevel2}
          >
            Trigger Level 2 Team Prompt
          </button>
        </div>
      </div>

      <div className="admin-control-panel-section">
        <h4>Individual Prompts</h4>
        <div className="admin-control-buttons">
          <button 
            className="admin-control-btn"
            onClick={onTriggerIndividualPrompt}
          >
            Trigger Individual Functional Prompt
          </button>
          <button 
            className="admin-control-btn"
            onClick={onTriggerSentenceStarter}
          >
            Show Sentence Starter Bar
          </button>
        </div>
      </div>

      <div className="admin-control-panel-section">
        <h4>User Participation Control</h4>
        <div className="admin-control-sliders">
          {users.map((user) => {
            const label = user.label;
            return (
              <div key={label} className="admin-control-slider-group">
                <div className="admin-control-slider-label">
                  <span>User {label}</span>
                  <span className="admin-control-slider-value">{userScores[label] || 0}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={userScores[label] || 0}
                  onChange={(e) => handleSliderChange(label, e.target.value)}
                  className="admin-control-slider"
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="admin-control-panel-section">
        <h4>Gini Coefficient</h4>
        <div className="admin-control-gini-display">
          <div className="admin-control-gini-value">
            {currentGini.toFixed(3)}
          </div>
          <div className="admin-control-gini-bar">
            <div 
              className="admin-control-gini-bar-fill"
              style={{ width: `${currentGini * 100}%` }}
            />
          </div>
        </div>
      </div>

        </div>
      )}
    </div>
  );
}

export default AdminControlPanel;

