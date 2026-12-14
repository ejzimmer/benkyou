/** Someone else's fix for part of a day's writing: `original` is the text
 *  from `start` to `end`, and `tag` says in the writer's own words what went
 *  wrong. */
export type WritingCorrection = {
  id: string;
  start: number;
  end: number;
  original: string;
  correction: string;
  tag?: string;
};

export type WritingEntry = {
  date: Temporal.PlainDate;
  text: string;
  secondsWritten: number;
  continuedFrom?: Temporal.PlainDate;
  corrections: WritingCorrection[];
};

export function isDayWritten(entry: WritingEntry | undefined): boolean {
  return entry !== undefined && entry.text.trim() !== '';
}

export type StampShade = 1 | 2 | 3 | 4;

/** How deep a written day's stamp is, from the minutes spent writing. */
export function findStampShade(entry: WritingEntry): StampShade {
  const minutes = entry.secondsWritten / 60;
  if (minutes <= 5) return 1;
  if (minutes <= 10) return 2;
  if (minutes <= 20) return 3;
  return 4;
}

export type CorrectedTextPiece =
  | { kind: 'text'; text: string; start: number }
  | { kind: 'correction'; correction: WritingCorrection };

/** `text` cut into plain stretches and the corrections that still match the
 *  words they were made on, in reading order. */
export function splitTextAtCorrections(
  text: string,
  corrections: WritingCorrection[],
): CorrectedTextPiece[] {
  const matching = corrections
    .filter(
      (correction) =>
        text.slice(correction.start, correction.end) === correction.original,
    )
    .sort((first, second) => first.start - second.start);
  const pieces: CorrectedTextPiece[] = [];
  let position = 0;
  for (const correction of matching) {
    if (correction.start < position) continue;
    if (correction.start > position) {
      pieces.push({
        kind: 'text',
        text: text.slice(position, correction.start),
        start: position,
      });
    }
    pieces.push({ kind: 'correction', correction });
    position = correction.end;
  }
  if (position < text.length) {
    pieces.push({ kind: 'text', text: text.slice(position), start: position });
  }
  return pieces;
}

const SENTENCE_END = /[。！？!?\n]/u;

/** The corrected sentence around `correction`, with `gapMarker` where the
 *  correction goes, for a gap-fill card. Other corrections in the sentence
 *  are applied so the card shows correct Japanese. */
export function buildCorrectionCardSentence(
  text: string,
  corrections: WritingCorrection[],
  correction: WritingCorrection,
  gapMarker: string,
): string {
  let sentenceStart = correction.start;
  while (sentenceStart > 0 && !SENTENCE_END.test(text[sentenceStart - 1])) {
    sentenceStart--;
  }
  let sentenceEnd = correction.end;
  while (sentenceEnd < text.length && text[sentenceEnd] !== '\n') {
    sentenceEnd++;
    if (SENTENCE_END.test(text[sentenceEnd - 1])) break;
  }

  return splitTextAtCorrections(text, corrections)
    .flatMap((piece) => {
      if (piece.kind === 'correction') {
        const { start, end } = piece.correction;
        if (end <= sentenceStart || start >= sentenceEnd) return [];
        return [
          piece.correction.id === correction.id
            ? gapMarker
            : piece.correction.correction,
        ];
      }
      const pieceEnd = piece.start + piece.text.length;
      return [
        text.slice(
          Math.max(piece.start, sentenceStart),
          Math.min(pieceEnd, sentenceEnd),
        ),
      ];
    })
    .join('')
    .trim();
}

export type CorrectionTag = { tag: string; count: number };

/** Every tag used, most used first. */
export function countCorrectionTags(
  corrections: WritingCorrection[],
): CorrectionTag[] {
  const counts = new Map<string, number>();
  for (const { tag } of corrections) {
    if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort(
      (first, second) =>
        second.count - first.count || first.tag.localeCompare(second.tag),
    );
}

/** Keeps each correction on the same words after `previousText` is edited
 *  into `editedText`. A correction whose words the edit touched is left as
 *  it was: it no longer matches the text, so it stops showing on the sheet
 *  but stays on record. */
export function moveCorrectionsWithEdit(
  corrections: WritingCorrection[],
  previousText: string,
  editedText: string,
): WritingCorrection[] {
  const shorterLength = Math.min(previousText.length, editedText.length);
  let unchangedStart = 0;
  while (
    unchangedStart < shorterLength &&
    previousText[unchangedStart] === editedText[unchangedStart]
  ) {
    unchangedStart++;
  }
  let unchangedEnd = 0;
  while (
    unchangedEnd < shorterLength - unchangedStart &&
    previousText[previousText.length - 1 - unchangedEnd] ===
      editedText[editedText.length - 1 - unchangedEnd]
  ) {
    unchangedEnd++;
  }
  const editEnd = previousText.length - unchangedEnd;
  const lengthChange = editedText.length - previousText.length;

  return corrections.map((correction) =>
    correction.start >= editEnd
      ? {
          ...correction,
          start: correction.start + lengthChange,
          end: correction.end + lengthChange,
        }
      : correction,
  );
}
