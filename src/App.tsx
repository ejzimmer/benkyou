import { Navigate, Route, Routes } from 'react-router-dom';
import { CardsTab } from './features/tabs/CardsTab';
import { useAuth } from './lib/auth/AuthContext';
import { TabBar } from './features/tabs/TabBar';
import { WaniKaniTab } from './features/wanikani/WaniKaniTab';
import { MediaTab } from './features/media/MediaTab';
import { WritingTab } from './features/writing/WritingTab';
import { LoadingScreen } from './ui/LoadingScreen';
import { DueCardCountProvider } from './features/collection/DueCardCountProvider';

export function App() {
  const { loading } = useAuth();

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
          <Route path="/writing" element={<WritingTab />} />
          <Route path="*" element={<CardsTab />} />
        </Routes>
      )}
    </DueCardCountProvider>
  );
}
