/** A spot in a piece of writing worth a second look, with a nudge towards
 *  what to check, never the correction itself. */
export type WritingHint = {
  start: number;
  end: number;
  hint: string;
};

type HintRule = {
  pattern: RegExp;
  hint: string;
};

const HIRAGANA_TOPIC_WORDS =
  'わたし|あなた|これ|それ|あれ|ここ|そこ|あそこ|きょう|あした|きのう|ぼく|かれ|かのじょ|にほん';

const HINT_RULES: HintRule[] = [
  {
    pattern: /をを|がが|にに|でで|へへ/gu,
    hint: 'The same particle appears twice.',
  },
  {
    pattern:
      /(?<!きれ|きら|綺麗|奇麗|嫌|間違|違|ぐら|くら|位|っぱ|一杯|せ|みた|な)いでした/gu,
    hint: 'い-adjectives form their past tense differently.',
  },
  {
    pattern: /(?:\p{Script=Han}|し)いかった/gu,
    hint: 'Check how this adjective’s past tense is formed.',
  },
  {
    pattern: /ないでした/gu,
    hint: 'Check the past tense of ない.',
  },
  {
    pattern: /だです|だでした|ですでした|でしたです|ですだ/gu,
    hint: 'Two copulas in a row.',
  },
  {
    pattern: /[るむぶぐ]ます/gu,
    hint: 'Check which form of the verb ます joins.',
  },
  {
    pattern: /(?<![\p{Script=Katakana}])るで(?:す|した)/gu,
    hint: 'Check whether です can follow this form of the verb.',
  },
  {
    pattern: /(?<![みん])なで(?:す|した)/gu,
    hint: 'Check what goes between this word and です.',
  },
  {
    pattern: new RegExp(
      `(?:${HIRAGANA_TOPIC_WORDS}|\\p{Script=Han})わ(?=[\\s\\u3000、。]|$)|でわ(?=ない|ありません)`,
      'gu',
    ),
    hint: 'Check how this particle is spelt.',
  },
  {
    pattern: /[。、]{2,}|[？?]{2,}/gu,
    hint: 'Punctuation appears twice.',
  },
];

export function findWritingHints(text: string): WritingHint[] {
  const foundHints = HINT_RULES.flatMap(({ pattern, hint }) =>
    [...text.matchAll(pattern)].map((match) => ({
      start: match.index,
      end: match.index + match[0].length,
      hint,
    })),
  );
  return mergeWritingHints([], foundHints);
}

/** Keeps `hints` pointing at the same words after `previousText` is edited
 *  into `editedText`, dropping any hint whose words the edit touched. */
export function moveHintsWithEdit(
  hints: WritingHint[],
  previousText: string,
  editedText: string,
): WritingHint[] {
  if (previousText === editedText) return hints;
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

  return hints.flatMap((hint) => {
    if (hint.end <= unchangedStart) return [hint];
    if (hint.start >= editEnd) {
      return [
        {
          ...hint,
          start: hint.start + lengthChange,
          end: hint.end + lengthChange,
        },
      ];
    }
    return [];
  });
}

/** Adds `extraHints` to `hints`, leaving out any that overlap a hint
 *  already kept, so no two hints share any text. */
export function mergeWritingHints(
  hints: WritingHint[],
  extraHints: WritingHint[],
): WritingHint[] {
  const keptHints = [...hints];
  for (const extra of extraHints) {
    const overlapsKeptHint = keptHints.some(
      (hint) => extra.start < hint.end && hint.start < extra.end,
    );
    if (!overlapsKeptHint) keptHints.push(extra);
  }
  return keptHints.sort((first, second) => first.start - second.start);
}
