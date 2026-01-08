import { useState } from 'react';
import Home from './Home';
import RoomPage from './pages/RoomPage';

function App() {
  const [currentRoom, setCurrentRoom] = useState(null);
  const [userInfo, setUserInfo] = useState(null);
  const [initialRoomState, setInitialRoomState] = useState(null);
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [initialAdminUserCount, setInitialAdminUserCount] = useState(4);

  if (currentRoom && userInfo) {
    return (
      <RoomPage
        roomId={currentRoom}
        userInfo={userInfo}
        initialRoomState={initialRoomState}
        isAdminMode={isAdminMode}
        initialAdminUserCount={initialAdminUserCount}
        onLeave={() => {
          setCurrentRoom(null);
          setUserInfo(null);
          setInitialRoomState(null);
          setIsAdminMode(false);
          setInitialAdminUserCount(4);
          // 清除管理员模式标记
          localStorage.removeItem('adminMode');
        }}
      />
    );
  }

  return (
    <Home
      onJoinRoom={(roomId, userInfo) => {
        console.log('App.jsx: 加入房间，userInfo:', userInfo);
        console.log('App.jsx: roomState:', userInfo.roomState);
        setCurrentRoom(roomId);
        setUserInfo(userInfo);
        setInitialRoomState(userInfo.roomState || null);
        setIsAdminMode(userInfo.isAdminMode || false);
        setInitialAdminUserCount(userInfo.adminUserCount || 4);
      }}
    />
  );
}

export default App;

