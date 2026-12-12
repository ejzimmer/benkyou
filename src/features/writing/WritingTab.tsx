import { useRef, useState } from 'react';
import { HabitBar } from './HabitBar';
import { HistoryPanel } from './HistoryPanel';
import { useToday } from './useToday';
import { WritingSheet } from './WritingSheet';
import './WritingTab.css';

export function WritingTab() {
  const today = useToday();
  const [pastDateOpened, setPastDateOpened] =
    useState<Temporal.PlainDate | null>(null);
  const historyPanel = useRef<HTMLDialogElement>(null);
  const openedDate = pastDateOpened ?? today;

  function openDay(date: Temporal.PlainDate) {
    setPastDateOpened(date.equals(today) ? null : date);
    historyPanel.current?.close();
  }

  return (
    <main className="writing-tab">
      <WritingSheet
        date={openedDate}
        isToday={pastDateOpened === null}
        onReturnToToday={() => setPastDateOpened(null)}
      />
      <HabitBar
        today={today}
        pastDateOpened={pastDateOpened}
        onOpenDay={openDay}
        onOpenHistory={() => historyPanel.current?.showModal()}
      />
      <HistoryPanel
        ref={historyPanel}
        today={today}
        pastDateOpened={pastDateOpened}
        onOpenDay={openDay}
        onClose={() => historyPanel.current?.close()}
      />
    </main>
  );
}
