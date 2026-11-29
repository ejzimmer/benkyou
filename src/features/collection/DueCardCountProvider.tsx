import { createContext, use, type ReactNode } from 'react';
import { db } from '../../lib/db/schema';
import { useDebouncedQuery } from '../../lib/useDebouncedQuery';
import { useMinuteClock } from '../../lib/useMinuteClock';
import { countDueCards } from './countDueCards';

const DueCardCountContext = createContext<number | undefined>(undefined);

type DueCardCountProviderProps = { children: ReactNode };

export function DueCardCountProvider({ children }: DueCardCountProviderProps) {
  const now = useMinuteClock();
  const dueCount = useDebouncedQuery(
    () => countDueCards(now),
    [now],
    [db.scheduling, db.cards],
  );
  return <DueCardCountContext value={dueCount}>{children}</DueCardCountContext>;
}

export function useDueCardCount() {
  return use(DueCardCountContext);
}
