import { useEffect, useState } from 'react';

function Reaction({ reaction, timestamp, onExpire }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // 当时间戳或表情变化时，重置为可见
    setVisible(true);

    if (!timestamp) {
      setVisible(false);
      return;
    }

    const reactionTime = new Date(timestamp).getTime();
    const now = Date.now();
    const elapsed = now - reactionTime;
    const remainingTime = Math.max(0, 2000 - elapsed);

    if (remainingTime <= 0) {
      setVisible(false);
      return;
    }

    const timer = setTimeout(() => {
      setVisible(false);
      if (onExpire) {
        onExpire();
      }
    }, remainingTime);

    return () => clearTimeout(timer);
  }, [timestamp, reaction, onExpire]);

  if (!visible) return null;

  return (
    <div className="reaction-badge">
      {reaction}
    </div>
  );
}

export default Reaction;

