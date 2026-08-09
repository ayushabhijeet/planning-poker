import type { ReactNode } from 'react';
import ConnectionBanner from './components/ConnectionBanner';
import Footer from './components/Footer';
import ToastStack from './components/ToastStack';
import { useRoomSession } from './lib/socket';
import LandingPage from './pages/LandingPage';
import RoomPage from './pages/RoomPage';

export default function App() {
  const session = useRoomSession();

  let page: ReactNode;
  if (session.status === 'connecting') {
    page = (
      <div className="page-center">
        <p>Connecting…</p>
      </div>
    );
  } else if (session.status === 'in-room' && session.roomState) {
    page = <RoomPage session={session} />;
  } else {
    page = <LandingPage session={session} />;
  }

  return (
    <>
      {session.connectionLost && <ConnectionBanner />}
      {page}
      <ToastStack toasts={session.toasts} onDismiss={session.dismissToast} />
      <Footer />
    </>
  );
}
