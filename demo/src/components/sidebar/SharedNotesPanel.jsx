import { useState, useEffect, useRef } from 'react';

function SharedNotesPanel({ notes, onUpdateNote, onSaveNote }) {
  const textareaRef = useRef(null);
  const [localNotes, setLocalNotes] = useState(notes || '');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setLocalNotes(notes || '');
    }
  }, [notes, isEditing]);
  
  // 进入编辑状态时自动聚焦
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isEditing]);

  const handleChange = (e) => {
    setLocalNotes(e.target.value);
  };

  const handleSave = () => {
    if (onSaveNote) {
      onSaveNote(localNotes);
    } else if (onUpdateNote) {
      onUpdateNote(localNotes);
    }
    setIsEditing(false);
  };
  
  const handleEdit = () => {
    setIsEditing(true);
  };
  
  const handleCancel = () => {
    setLocalNotes(notes || '');
    setIsEditing(false);
  };

  return (
    <div className="shared-notes-panel">
      <div className="shared-notes-content">
        <h3 className="shared-notes-title">Shared Notes</h3>
        <div className="shared-notes-divider"></div>
        <textarea
          ref={textareaRef}
          className="shared-notes-textarea"
          value={localNotes}
          onChange={handleChange}
          placeholder="Type your shared notes here..."
          readOnly={!isEditing}
          disabled={!isEditing}
        />
        <div className={`shared-notes-footer ${isEditing ? 'shared-notes-footer-edit' : ''}`}>
          {!isEditing ? (
            <button className="shared-notes-edit-btn" onClick={handleEdit}>
              Edit
            </button>
          ) : (
            <>
              <button className="shared-notes-cancel-btn" onClick={handleCancel}>
                Cancel
              </button>
              <button className="shared-notes-save-btn" onClick={handleSave}>
                Save
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SharedNotesPanel;

