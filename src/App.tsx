import { Navigate, Route, Routes } from 'react-router-dom';
import { CardsTab } from './features/tabs/CardsTab';
import { useAuth } from './lib/auth/AuthContext';
import { useEffect } from 'react';
import { TabBar } from './features/tabs/TabBar';
import { WaniKaniTab } from './features/wanikani/WaniKaniTab';
import { MediaTab } from './features/media/MediaTab';
import { LoadingScreen } from './ui/LoadingScreen';
import { DueCardCountProvider } from './features/collection/DueCardCountProvider';

export function App() {
  const { loading } = useAuth();

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncViewportHeight = () => {
      document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    };
    syncViewportHeight();
    vv.addEventListener('resize', syncViewportHeight);
    return () => {
      vv.removeEventListener('resize', syncViewportHeight);
      document.documentElement.style.removeProperty('--vvh');
    };
  }, []);

  return (
    <DueCardCountProvider>
      <TabBar />
      {loading ? (
        <LoadingScreen />
      ) : (
        <Routes>
          <Route path="/" element={<MediaTab />} />
          <Route path="/media" element={<Navigate to="/" replace />} />
          <Route path="/wanikani/*" element={<WaniKaniTab />} />
          <Route path="*" element={<CardsTab />} />
        </Routes>
      )}
    </DueCardCountProvider>
  );
}
