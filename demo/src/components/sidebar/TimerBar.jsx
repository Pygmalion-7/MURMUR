function TimerBar({ elapsedSeconds }) {
  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="timer-bar">
      <div className="timer-indicator">
        <span className="timer-dot"></span>
      </div>
      <div className="timer-text">{formatTime(elapsedSeconds)}</div>
    </div>
  );
}

export default TimerBar;

