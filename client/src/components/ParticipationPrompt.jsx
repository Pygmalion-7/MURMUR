import { useState } from 'react';

// 句子开头选项
const SENTENCE_STARTERS = [
  "I agree with... because...",
  "I have a different idea...",
  "I'm not sure, but I'm thinking..."
];

function ParticipationPrompt({ message, onStarterSelect, onClose }) {
  const [showStarters, setShowStarters] = useState(false);
  const [visible, setVisible] = useState(true);

  const handleClick = () => {
    setShowStarters(true);
  };

  const handleStarterClick = (starter) => {
    if (onStarterSelect) {
      onStarterSelect(starter);
    }
    setShowStarters(false);
    setVisible(false);
  };

  const handleClose = () => {
    setVisible(false);
    if (onClose) {
      onClose();
    }
  };

  if (!visible) return null;

  return (
    <div className="participation-prompt-modal">
      {!showStarters ? (
        <div className="participation-prompt-content">
          <div className="participation-prompt-message">{message}</div>
          <button className="participation-prompt-button" onClick={handleClick}>
            Get started
          </button>
          <button className="participation-prompt-close" onClick={handleClose}>
            ×
          </button>
        </div>
      ) : (
        <div className="participation-prompt-starters">
          <div className="participation-prompt-starters-title">Choose a sentence starter:</div>
          <div className="participation-prompt-starters-list">
            {SENTENCE_STARTERS.map((starter, index) => (
              <button
                key={index}
                className="participation-prompt-starter-bubble"
                onClick={() => handleStarterClick(starter)}
              >
                {starter}
              </button>
            ))}
          </div>
          <button className="participation-prompt-back" onClick={() => setShowStarters(false)}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}

export default ParticipationPrompt;

