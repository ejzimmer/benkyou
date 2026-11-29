import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { WaniKaniClient } from '../api/client';
import { LoadingMessage } from '../../../ui/LoadingMessage';
import { db } from '../data/db';
import { useSync } from '../data/useSync';
import { DebugScreen } from './DebugScreen';
import { LessonScreen } from './LessonScreen';
import { ReviewScreen } from './ReviewScreen';
import { MenuScreen } from './MenuScreen';

interface Props {
  token: string;
  onUnauthorized: () => void;
}

export function HomeScreen({ token, onUnauthorized }: Props) {
  // One client per token, so every request shares the same rate limiter.
  const client = useMemo(() => new WaniKaniClient(token), [token]);
  const { isSyncing, hasFinishedFirstSync, syncError, syncNow } = useSync(
    client,
    onUnauthorized,
  );
  const [activity, setActivity] = useState<'menu' | 'lessons' | 'reviews'>(
    'menu',
  );
  const user = useLiveQuery(() => db.user.get('me'))?.user;
  const syncedUser = hasFinishedFirstSync ? user : undefined;

  function returnToMenu() {
    setActivity('menu');
    syncNow();
  }

  switch (activity) {
    case 'lessons':
      return <LessonScreen client={client} onExit={returnToMenu} />;
    case 'reviews':
      return <ReviewScreen client={client} onExit={returnToMenu} />;
    case 'menu':
      if (location.pathname === '/wanikani/debug') {
        if (!syncedUser) return <LoadingMessage />;
        return (
          <DebugScreen
            user={syncedUser}
            isSyncing={isSyncing}
            syncError={syncError}
            onSync={syncNow}
          />
        );
      }
      return (
        <MenuScreen
          syncedLevel={syncedUser?.level}
          token={token}
          onUnauthorized={onUnauthorized}
          onStartLessons={() => setActivity('lessons')}
          onStartReviews={() => setActivity('reviews')}
        />
      );
  }
}
