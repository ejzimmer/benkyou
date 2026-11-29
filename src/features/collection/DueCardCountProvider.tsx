import { createContext, use, type ReactNode } from "react"
import { db } from "../../lib/db/schema"
import { useDebouncedQuery } from "../../lib/useDebouncedQuery"
import { useMinuteClock } from "../../lib/useMinuteClock"
import { countDueCards } from "./countDueCards"

const DueCardCountContext = createContext<number | undefined>(undefined)

type DueCardCountProviderProps = { children: ReactNode }

/** Counts due cards once for the whole app, so the tab bar and the review
 *  button always agree. */
export function DueCardCountProvider({ children }: DueCardCountProviderProps) {
  const now = useMinuteClock()
  const dueCount = useDebouncedQuery(
    () => countDueCards(now),
    [now],
    [db.scheduling, db.cards],
  )
  return <DueCardCountContext value={dueCount}>{children}</DueCardCountContext>
}

/** The number of cards due for review, or `undefined` until it's been counted. */
export function useDueCardCount() {
  return use(DueCardCountContext)
}
