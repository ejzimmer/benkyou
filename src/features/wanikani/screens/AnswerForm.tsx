import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { flushSync } from 'react-dom';
import type { WaniKaniClient } from '../api/client';
import { ShakeInput, type ShakeInputHandle } from '../components/ShakeInput';
import { convertTypedKana } from '../quiz/checkAnswer';
import type { Question } from '../quiz/session';
import { useCheckAnswer } from '../quiz/useCheckAnswer';
import { addSynonym } from '../synonyms/addSynonym';
import { getSynonymErrorMessage } from '../synonyms/getSynonymErrorMessage';
import { saveSynonyms } from '../synonyms/saveSynonyms';
import { AnswerButtons } from './AnswerButtons';
import { CorrectAnswer } from './CorrectAnswer';
import { getTryAgainError } from './getTryAgainError';

interface Props {
  inputId: string;
  question: Question;
  client: WaniKaniClient;
  isShowingAnswer: boolean;
  onAnswer: (isCorrect: boolean) => void;
  onRedo: () => void;
  onAcceptAnswer: () => void;
  onNext: () => void;
}

export function AnswerForm({
  inputId,
  question,
  client,
  isShowingAnswer,
  onAnswer,
  onRedo,
  onAcceptAnswer,
  onNext,
}: Props) {
  const [answer, setAnswer] = useState('');
  const [isSavingSynonym, setIsSavingSynonym] = useState(false);
  const [synonymError, setSynonymError] = useState<string | null>(null);
  const [isMeaningRevealed, setIsMeaningRevealed] = useState(false);
  const inputRef = useRef<ShakeInputHandle>(null);
  const { type, item } = question;
  const checkAnswer = useCheckAnswer(item.subject);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function focusInput() {
    inputRef.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (inputRef.current?.isConfirmingText(event.timeStamp)) return;
    // Moving on mid-save would leave the save to mark the wrong question.
    if (isSavingSynonym) return;

    if (isShowingAnswer) {
      onNext();
      return;
    }

    const result = checkAnswer(answer, type);

    if (result !== 'correct' && result !== 'incorrect') {
      inputRef.current?.setError(
        getTryAgainError(result, answer, item.subject.data.characters),
      );
      return;
    }

    inputRef.current?.setError(null);
    flushSync(() => onAnswer(result === 'correct'));
    focusInput();
  }

  function redo() {
    if (isSavingSynonym) return;
    flushSync(onRedo);
    focusInput();
  }

  async function acceptAsSynonym() {
    setIsSavingSynonym(true);
    setSynonymError(null);
    try {
      await saveSynonyms(client, item.subject.id, (saved) =>
        addSynonym(saved, answer),
      );
    } catch (error) {
      if (!isMountedRef.current) return;
      setSynonymError(getSynonymErrorMessage(error));
      setIsSavingSynonym(false);
      return;
    }
    // Leaving the session mid-save keeps the synonym but doesn't mark an answer.
    if (!isMountedRef.current) return;
    flushSync(onAcceptAnswer);
    focusInput();
  }

  function redoOnBackspace(event: KeyboardEvent<HTMLInputElement>) {
    if (isShowingAnswer && event.key === 'Backspace') {
      event.preventDefault();
      redo();
    }
  }

  return (
    <div className="answer">
      <form data-question={type} onSubmit={submit}>
        <div className="answer-row">
          <ShakeInput
            ref={inputRef}
            id={inputId}
            // The user is answering a question they just asked for, so jumping straight to the box is expected here.
            // oxlint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            lang={type === 'reading' ? 'ja' : 'en'}
            aria-invalid={isShowingAnswer || undefined}
            readOnly={isShowingAnswer}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={answer}
            onChange={(e) =>
              setAnswer(
                type === 'reading'
                  ? convertTypedKana(e.target.value)
                  : e.target.value,
              )
            }
            onKeyDown={redoOnBackspace}
          />
          <AnswerButtons
            isShowingAnswer={isShowingAnswer}
            onRedo={redo}
            addSynonym={
              type === 'meaning'
                ? {
                    isSaving: isSavingSynonym,
                    onAdd: () => void acceptAsSynonym(),
                  }
                : undefined
            }
            meaningReveal={
              type === 'reading'
                ? {
                    isRevealed: isMeaningRevealed,
                    onToggle: () => setIsMeaningRevealed(!isMeaningRevealed),
                  }
                : undefined
            }
          />
        </div>
      </form>
      {synonymError && <p role="alert">{synonymError}</p>}
      {isShowingAnswer && (
        <CorrectAnswer
          subject={item.subject}
          type={type}
          client={client}
          isMeaningRevealed={isMeaningRevealed}
        />
      )}
    </div>
  );
}
