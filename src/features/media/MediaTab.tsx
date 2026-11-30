import { Suspense } from 'react';
import { AuthGate } from '../../journal/AuthGate';
import { GardenErrorBoundary } from './GardenErrorBoundary';
import { MediaGardenWithStorage } from './MediaGardenWithStorage';
import { getJournalAuth } from './journalStorage';
import { signInToJournal } from './signInToJournal';
import { LoadingScreen } from '../../ui/LoadingScreen';
import './MediaTab.css';

export function MediaTab() {
  return (
    <div className="media">
      <AuthGate auth={getJournalAuth()} logIn={signInToJournal}>
        <GardenErrorBoundary>
          <Suspense fallback={<LoadingScreen />}>
            <MediaGardenWithStorage />
          </Suspense>
        </GardenErrorBoundary>
      </AuthGate>
    </div>
  );
}
