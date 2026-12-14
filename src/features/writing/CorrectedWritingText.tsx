import { useEffect, useRef, useState } from 'react';
import {
  countCorrectionTags,
  splitTextAtCorrections,
  type WritingCorrection,
  type WritingEntry,
} from '../../domain/writing';
import { addWritingCorrection } from '../../services/writing';
import { CorrectionDetails } from './CorrectionDetails';
import { CorrectionForm } from './CorrectionForm';
import { findTextOffset } from './findTextOffset';
import { useAllWritingCorrections } from './useAllWritingCorrections';
import './CorrectedWritingText.css';

const PENDING_HIGHLIGHT = 'writing-correction-pending';

type PopupPosition = { top: number; left: number };

type PendingCorrection = PopupPosition & { start: number; end: number };

type OpenCorrection = PopupPosition & { id: string };

type CorrectedWritingTextProps = {
  entry: WritingEntry;
};

/** A past day's writing with its corrections written above the words they
 *  fix. Selecting some of the writing offers a form for correcting it. */
export function CorrectedWritingText({ entry }: CorrectedWritingTextProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const textElement = useRef<HTMLParagraphElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<PendingCorrection | null>(null);
  const [openedSpot, setOpenedSpot] = useState<OpenCorrection | null>(null);
  const tags = countCorrectionTags(
    useAllWritingCorrections().map(({ correction }) => correction),
  );
  const openCorrection = entry.corrections.find(
    ({ id }) => id === openedSpot?.id,
  );

  function findPopupPosition(rect: DOMRect): PopupPosition {
    const wrapperRect = wrapper.current!.getBoundingClientRect();
    return {
      top: rect.bottom - wrapperRect.top + 6,
      left: rect.left - wrapperRect.left,
    };
  }

  useEffect(() => {
    function offerCorrectionForSelection() {
      const selection = document.getSelection();
      const container = textElement.current;
      if (!selection || selection.isCollapsed || !container) return;
      const range = selection.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return;
      const start = findTextOffset(
        container,
        range.startContainer,
        range.startOffset,
      );
      const end = findTextOffset(
        container,
        range.endContainer,
        range.endOffset,
      );
      if (start >= end) return;
      setOpenedSpot(null);
      setPending({
        start,
        end,
        ...findPopupPosition(range.getBoundingClientRect()),
      });
      globalThis.CSS?.highlights?.set(
        PENDING_HIGHLIGHT,
        new Highlight(range.cloneRange()),
      );
    }

    function closePopupsOutside(event: PointerEvent) {
      if (popup.current?.contains(event.target as Node)) return;
      closePopups();
    }

    function closePopupsOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') closePopups();
    }

    document.addEventListener('selectionchange', offerCorrectionForSelection);
    document.addEventListener('pointerdown', closePopupsOutside);
    document.addEventListener('keydown', closePopupsOnEscape);
    return () => {
      document.removeEventListener(
        'selectionchange',
        offerCorrectionForSelection,
      );
      document.removeEventListener('pointerdown', closePopupsOutside);
      document.removeEventListener('keydown', closePopupsOnEscape);
      globalThis.CSS?.highlights?.delete(PENDING_HIGHLIGHT);
    };
  }, []);

  function closePopups() {
    setPending(null);
    setOpenedSpot(null);
    globalThis.CSS?.highlights?.delete(PENDING_HIGHLIGHT);
  }

  async function saveCorrection(correction: string, tag: string) {
    if (!pending) return;
    const { start, end } = pending;
    closePopups();
    document.getSelection()?.removeAllRanges();
    await addWritingCorrection(entry.date, {
      start,
      end,
      original: entry.text.slice(start, end),
      correction,
      ...(tag && { tag }),
    });
  }

  function openCorrectionDetails(
    correction: WritingCorrection,
    element: HTMLElement,
  ) {
    setPending(null);
    setOpenedSpot({
      id: correction.id,
      ...findPopupPosition(element.getBoundingClientRect()),
    });
  }

  const popupPosition = pending ?? (openCorrection ? openedSpot : null);

  return (
    <div className="corrected-writing" ref={wrapper}>
      <p className="writing-past-text" lang="ja" ref={textElement}>
        {splitTextAtCorrections(entry.text, entry.corrections).map((piece) =>
          piece.kind === 'text' ? (
            piece.text
          ) : (
            <span
              key={piece.correction.id}
              role="button"
              tabIndex={0}
              className="writing-correction"
              aria-label={`${piece.correction.original}, corrected to ${piece.correction.correction}`}
              onClick={(event) =>
                openCorrectionDetails(piece.correction, event.currentTarget)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openCorrectionDetails(piece.correction, event.currentTarget);
                }
              }}
            >
              <ruby>
                <s>{piece.correction.original}</s>
                <rt>{piece.correction.correction}</rt>
              </ruby>
            </span>
          ),
        )}
      </p>
      {popupPosition && (
        <div
          className="correction-popup"
          ref={popup}
          style={{
            top: popupPosition.top,
            left: `clamp(0px, ${popupPosition.left}px, 100% - var(--correction-popup-width))`,
          }}
        >
          {pending ? (
            <CorrectionForm
              key={`${pending.start}-${pending.end}`}
              original={entry.text.slice(pending.start, pending.end)}
              tags={tags}
              onSave={(correction, tag) => void saveCorrection(correction, tag)}
            />
          ) : (
            openCorrection && (
              <CorrectionDetails
                key={openCorrection.id}
                entry={entry}
                correction={openCorrection}
                tags={tags}
                onDeleted={closePopups}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
