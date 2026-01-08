import { useState, useEffect, useRef } from 'react';

function NotesPanel({ notes, currentUserId, onUpdateNote, onSaveNote, onClose, isAdminMode }) {
  const textareaRef = useRef(null);
  const [localNotes, setLocalNotes] = useState(notes || '');
  const [isEditing, setIsEditing] = useState(false); // 编辑状态
  const isUpdatingRef = useRef(false); // 标记是否正在更新，避免循环
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    // 只有在不是本地更新时才同步外部更新
    if (!isUpdatingRef.current) {
      setLocalNotes(notes || '');
    }
  }, [notes]);
  
  // 进入编辑状态时自动聚焦
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isEditing]);

  const handleChange = (e) => {
    const newValue = e.target.value;
    setLocalNotes(newValue);
    
    // 使用防抖，避免频繁发送更新（编辑时只同步，不计分）
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    
    debounceTimerRef.current = setTimeout(() => {
      isUpdatingRef.current = true;
      if (onUpdateNote) {
        onUpdateNote(newValue); // 编辑时只同步，不计分
      }
      // 短暂延迟后重置标记，允许接收外部更新
      setTimeout(() => {
        isUpdatingRef.current = false;
      }, 100);
    }, 300); // 300ms 防抖
  };

  const handleSave = () => {
    // 清除防抖定时器，立即保存
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    
    isUpdatingRef.current = true;
    // 保存时调用 onSaveNote，会计分
    if (onSaveNote) {
      onSaveNote(localNotes);
    } else if (onUpdateNote) {
      // 如果没有 onSaveNote，回退到 onUpdateNote
      onUpdateNote(localNotes);
    }
    setTimeout(() => {
      isUpdatingRef.current = false;
    }, 100);
    
    // 保存后退出编辑状态
    setIsEditing(false);
  };
  
  const handleEdit = () => {
    setIsEditing(true);
  };
  
  const handleCancel = () => {
    // 取消编辑，恢复原始内容
    setLocalNotes(notes || '');
    setIsEditing(false);
  };

  // 清理防抖定时器
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="notes-panel">
      <div className="notes-content">
        <h3 className="panel-title chat-title">Notes</h3>
        <div className="chat-divider"></div>
        <textarea
          ref={textareaRef}
          className="notes-textarea"
          value={localNotes}
          onChange={handleChange}
          placeholder={isAdminMode ? "Cannot edit notes in admin mode" : "Type your notes here..."}
          readOnly={!isEditing || isAdminMode}
          disabled={!isEditing || isAdminMode}
        />
        <div className="notes-footer">
          {isAdminMode ? (
            <p className="admin-hint-text">Cannot edit notes in admin mode</p>
          ) : !isEditing ? (
            <button className="notes-edit-btn" onClick={handleEdit} title="Edit">
              Edit
            </button>
          ) : (
            <>
              <button className="notes-cancel-btn" onClick={handleCancel} title="Cancel">
                Cancel
              </button>
              <button className="notes-save-btn" onClick={handleSave} title="Save">
                Save
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default NotesPanel;

