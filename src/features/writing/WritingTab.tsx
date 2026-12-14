import { useRef, useState } from 'react';
import { continueWritingFrom } from '../../services/writing';
import { CorrectionsPanel } from './CorrectionsPanel';
import { HabitBar } from './HabitBar';
import { HistoryPanel } from './HistoryPanel';
import { useToday } from './useToday';
import { WritingSheet } from './WritingSheet';
import './WritingTab.css';

export function WritingTab() {
  const today = useToday();
  const [pastDateOpened, setPastDateOpened] =
    useState<Temporal.PlainDate | null>(null);
  const [historyMonth, setHistoryMonth] = useState(() =>
    today.toPlainYearMonth(),
  );
  const historyPanel = useRef<HTMLDialogElement>(null);
  const correctionsPanel = useRef<HTMLDialogElement>(null);
  const openedDate = pastDateOpened ?? today;

  function openHistory() {
    setHistoryMonth(openedDate.toPlainYearMonth());
    historyPanel.current?.showModal();
  }

  function openDay(date: Temporal.PlainDate) {
    historyPanel.current?.close();
    if (pastDateOpened?.equals(date)) {
      void continueDay(date);
      return;
    }
    setPastDateOpened(date.equals(today) ? null : date);
  }

  async function continueDay(date: Temporal.PlainDate) {
    if (await continueWritingFrom(today, date)) setPastDateOpened(null);
  }

  return (
    <main className="writing-tab">
      <WritingSheet
        date={openedDate}
        isToday={pastDateOpened === null}
        onReturnToToday={() => setPastDateOpened(null)}
        onContinue={() => void continueDay(openedDate)}
      />
      <HabitBar
        today={today}
        pastDateOpened={pastDateOpened}
        onOpenDay={openDay}
        onOpenHistory={openHistory}
        onOpenCorrections={() => correctionsPanel.current?.showModal()}
      />
      <HistoryPanel
        ref={historyPanel}
        today={today}
        pastDateOpened={pastDateOpened}
        month={historyMonth}
        onChangeMonth={setHistoryMonth}
        onOpenDay={openDay}
        onClose={() => historyPanel.current?.close()}
      />
      <CorrectionsPanel
        ref={correctionsPanel}
        onClose={() => correctionsPanel.current?.close()}
      />
    </main>
  );
}
