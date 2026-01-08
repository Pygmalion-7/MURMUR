import VideoGrid from '../video/VideoGrid';
import MediaToolbar from '../controls/MediaToolbar';
import TopicsPanel from '../sidebar/TopicsPanel';
import MessagesPanel from '../sidebar/MessagesPanel';
import NotesPanel from '../sidebar/NotesPanel';
import TranscriptionPanel from '../sidebar/TranscriptionPanel';
import SentenceStarterBar from '../SentenceStarterBar';
import AdminControlPanel from '../AdminControlPanel';
import TeamPromptToast from '../TeamPromptToast';
import IndividualPromptToast from '../IndividualPromptToast';
import TimerIcon from '../../assets/Timer.svg';
import CallEndIcon from '../../assets/CallEnd.svg';

// Format time (MM:SS format)
function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function RoomLayout({
  roomId,
  currentUser,
  users,
  giniCoefficient,
  totalScore,
  messages,
  elapsedSeconds,
  messageInput,
  onMessageInputChange,
  onSendMessage,
  onPinNote,
  onUnpinNote,
  onSpeak,
  onRaiseHand,
  onReaction,
  onLeave,
  isCameraOn,
  onToggleCamera,
  isMicOn,
  onToggleMic,
  cameraStream,
  screenStream,
  isSharingScreen,
  onToggleScreenShare,
  remoteStreams,
  notes,
  showNotesPanel,
  onUpdateNote,
  onSaveNote,
  onToggleNotesPanel,
  onChat,
  activeButton,
  isRaiseActive,
  showSentenceStarterBar,
  onSelectStarter,
  isTranscribing,
  onToggleTranscription,
  showTranscriptionPanel,
  onToggleTranscriptionPanel,
  committedFinalText,
  livePartialText,
  livePartialTexts,
  partialSegments,
  transcriptionSummary,
  isAdminMode,
  onTriggerTeamPromptLevel1,
  onTriggerTeamPromptLevel2,
  onTriggerIndividualPrompt,
  onTriggerSentenceStarter,
  meetingStartTime, // 会议开始时间（毫秒时间戳）
  onSetGiniCoefficient,
  onSetUserParticipation,
  onAdminActionForUser,
  highlightPromptIndex,
  teamPrompt,
  onTeamPromptClose,
  individualPrompt,
  onIndividualPromptClose
}) {
  return (
    <div className="room-layout">
      <div className="room-layout-header">
        {/* Left section: Room name and timer */}
        <div className="header-left-section">
          <div className="header-room-name">Room {roomId}</div>
          <div className="header-timer">
            <div className="header-timer-icon">
              <img src={TimerIcon} alt="Timer" />
            </div>
            <div className="header-timer-text">
              {formatTime(elapsedSeconds)}
            </div>
          </div>
        </div>

        {/* Center section: Team prompt toast and Individual prompt toast */}
        <div className="header-center-section">
          {individualPrompt ? (
            <IndividualPromptToast
              message={individualPrompt.message}
              onClose={onIndividualPromptClose}
            />
          ) : teamPrompt ? (
            <TeamPromptToast
              message={teamPrompt.message}
              onClose={onTeamPromptClose}
            />
          ) : null}
        </div>

        {/* Right section: Avatar and leave button */}
        <div className="header-right-section">
          {!isAdminMode && (
            <div className="header-avatar">
              <div className="header-avatar-circle">
                {currentUser?.label || '?'}
              </div>
            </div>
          )}
          <button onClick={onLeave} className="header-leave-btn">
            <div className="header-leave-icon">
              <img src={CallEndIcon} alt="Leave room" />
            </div>
            <span className="header-leave-text">Leave room</span>
          </button>
        </div>
      </div>

      {/* Divider below Header */}
      <div className="header-divider"></div>

      <div className="room-layout-content">
        {/* Video grid */}
          <VideoGrid
            users={users}
            giniCoefficient={giniCoefficient}
            totalScore={totalScore}
            currentUserId={currentUser?.userId}
            isCameraOn={isCameraOn}
            cameraStream={cameraStream}
            screenStream={screenStream}
            isSharingScreen={isSharingScreen}
            onToggleCamera={onToggleCamera}
            remoteStreams={remoteStreams}
            onUnpinNote={onUnpinNote}
          />
          
        {/* Sentence starter bar - below video grid */}
        {showSentenceStarterBar && (
          <SentenceStarterBar
            visible={showSentenceStarterBar}
            messages={messages}
            transcriptionTexts={committedFinalText}
            onSelectStarter={onSelectStarter}
          />
        )}
          
        {/* Bottom control bar */}
          <div className="bottom-controls">
              <MediaToolbar
                isCameraOn={isCameraOn}
                onToggleCamera={onToggleCamera}
                isMicOn={isMicOn}
                onToggleMic={onToggleMic}
                isSharingScreen={isSharingScreen}
                onToggleScreenShare={onToggleScreenShare}
            onSpeak={onSpeak}
                onRaiseHand={onRaiseHand}
                onReaction={onReaction}
            onChat={onChat}
            onNotes={onToggleNotesPanel}
            activeButton={activeButton}
            isRaiseActive={isRaiseActive}
            isTranscribing={isTranscribing}
            showTranscriptionPanel={showTranscriptionPanel}
            onToggleTranscription={onToggleTranscription}
            onTranscriptionPanel={onToggleTranscriptionPanel}
            highlightPromptIndex={highlightPromptIndex}
            />
        </div>

        {/* Right sidebar container - all panels in same level */}
        <div className="right-sidebar">
          {/* Topics panel */}
          <TopicsPanel
            messages={messages}
            transcriptionTexts={committedFinalText}
            highlightPromptIndex={highlightPromptIndex}
          />

          {/* Messages panel */}
          <MessagesPanel
            messages={messages}
            messageInput={messageInput}
            onMessageInputChange={onMessageInputChange}
            onSendMessage={onSendMessage}
            onPinNote={onPinNote}
            currentUser={currentUser}
            highlightPromptIndex={highlightPromptIndex}
            isAdminMode={isAdminMode}
          />

          {/* Notes panel - overlay on right sidebar */}
          {showNotesPanel && (
            <NotesPanel
              notes={notes}
              currentUserId={currentUser?.userId}
              onUpdateNote={onUpdateNote}
              onSaveNote={onSaveNote}
              onClose={onToggleNotesPanel}
              isAdminMode={isAdminMode}
            />
          )}

          {/* Transcription panel - overlay on right sidebar */}
          {showTranscriptionPanel && (
            <TranscriptionPanel
              committedFinalText={committedFinalText}
              livePartialText={livePartialText}
              livePartialTexts={livePartialTexts}
              partialSegments={partialSegments}
              summary={transcriptionSummary}
              isTranscribing={isTranscribing}
              onClose={onToggleTranscriptionPanel}
              currentUserLabel={currentUser?.label}
              currentUserId={currentUser?.userId}
              users={users}
              meetingStartTime={meetingStartTime}
            />
          )}
        </div>

        {/* Admin Control Panel - overlay on right sidebar */}
        {isAdminMode && (
          <AdminControlPanel
            onTriggerTeamPromptLevel1={onTriggerTeamPromptLevel1}
            onTriggerTeamPromptLevel2={onTriggerTeamPromptLevel2}
            onTriggerIndividualPrompt={onTriggerIndividualPrompt}
            onTriggerSentenceStarter={onTriggerSentenceStarter}
            onSetGiniCoefficient={onSetGiniCoefficient}
            onSetUserParticipation={onSetUserParticipation}
            onAdminActionForUser={onAdminActionForUser}
            users={users}
          />
        )}
      </div>
    </div>
  );
}

export default RoomLayout;

