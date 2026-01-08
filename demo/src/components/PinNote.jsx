import { useState, useEffect } from 'react';

function PinNote({ note, userId, pinIndex, onUnpin, isCurrentUser }) {
  const [contextMenu, setContextMenu] = useState(null);

  // 处理右键菜单
  const handleContextMenu = (e) => {
    // 只有当前用户才能取消自己的 pin note
    if (isCurrentUser) {
      e.preventDefault();
      setContextMenu({
        x: e.clientX,
        y: e.clientY
      });
    }
  };

  // 关闭右键菜单
  const closeContextMenu = () => {
    setContextMenu(null);
  };

  // 处理取消 Pin
  const handleUnpin = () => {
    if (onUnpin && userId !== undefined && pinIndex !== undefined) {
      onUnpin(userId, pinIndex);
      closeContextMenu();
    }
  };

  // 点击其他地方关闭右键菜单
  useEffect(() => {
    const handleClick = () => {
      closeContextMenu();
    };
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => {
        document.removeEventListener('click', handleClick);
      };
    }
  }, [contextMenu]);

  return (
    <>
      <div 
        className={`pin-note ${isCurrentUser ? 'pin-note-current-user' : ''}`}
        onContextMenu={handleContextMenu}
      >
        {note}
      </div>
      
      {/* 右键菜单 */}
      {contextMenu && (
        <div 
          className="pin-note-context-menu"
          style={{
            position: 'fixed',
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            zIndex: 1000
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button className="context-menu-item" onClick={handleUnpin}>
            ❌ Unpin Note
          </button>
        </div>
      )}
    </>
  );
}

export default PinNote;

