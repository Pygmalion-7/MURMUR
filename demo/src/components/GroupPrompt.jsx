import { useState, useEffect } from 'react';

function GroupPrompt({ message }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
    }, 5000);

    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="group-prompt" style={{ opacity: visible ? 1 : 0 }}>
      {message}
    </div>
  );
}

export default GroupPrompt;

