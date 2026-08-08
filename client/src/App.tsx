import { useRoomSession } from './lib/socket';
import LandingPage from './pages/LandingPage';
import RoomPage from './pages/RoomPage';

export default function App() {
  const session = useRoomSession();

  if (session.status === 'connecting') {
    return (
      <div className="page-center">
        <p>Connecting…</p>
      </div>
    );
  }

  if (session.status === 'in-room' && session.roomState) {
    return <RoomPage session={session} />;
  }

  return <LandingPage session={session} />;
}
