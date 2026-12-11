import type { Card } from '../../domain/types';

export function summarizeCard(card: Card): string {
  if (card.kind === 'vocabulary') {
    const w = card.content.wordJa || '(empty)';
    const defs = card.content.definitionsEn.filter(Boolean).join('; ');
    return defs ? `${w} — ${defs}` : w;
  }
  return card.content.construction || card.content.sentenceWithGap;
}

/** FSRS card states, in the order a card progresses through them. */
export const FSRS_STATE_ORDER = ['新規', '学習中', '復習中', '再学習中'];

export function getFsrsStateLabel(state: number): string {
  return FSRS_STATE_ORDER[state];
}

export type DiffKind = 'text' | 'date' | 'stage' | 'integer' | 'decimal';

export type DiffRow = {
  label: string;
  kind: DiffKind;
  local: string | number | undefined;
  remote: string | number | undefined;
};

function arraysEqual(a: string[] = [], b: string[] = []): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function mapsEqual(
  a: Record<string, string> = {},
  b: Record<string, string> = {},
): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return aKeys.length === bKeys.length && aKeys.every((k) => a[k] === b[k]);
}

function formatList(items: string[] = []): string {
  const list = items.filter((s) => s.trim());
  return list.length ? list.join('; ') : '—';
}

/** Names the dismissed cards where they can still be found, so the two
 *  sides read differently; falls back to a count for ids that resolve to
 *  nothing (a card deleted since, or one this device never had). */
function formatNotDuplicateOf(
  ids: string[],
  cardLabel: (cardId: string) => string | undefined,
): string {
  if (ids.length === 0) return '—';
  const labels = ids
    .map((id) => cardLabel(id))
    .filter((label): label is string => !!label);
  const unresolved = ids.length - labels.length;
  if (unresolved > 0) labels.push(`ほか${unresolved}件`);
  return labels.join('、');
}

function formatMap(map: Record<string, string> = {}): string {
  const entries = Object.entries(map);
  return entries.length ? entries.map(([k, v]) => `${k}=${v}`).join(', ') : '—';
}

/** Per-field breakdown of what differs between two cards, for the conflict
 *  modal's table — only fields that actually differ, so the table doesn't
 *  repeat values both sides already agree on. Falls back to the coarse
 *  summary in the (very rare) case a card's `kind` itself differs between
 *  local and remote, since there's no shared field set to diff in that case. */
export function buildCardDiffRows(
  local: Card,
  remote: Card,
  /** Card id → the Japanese word to show for it. Ids alone are meaningless
   *  to the user, so without this the "not a duplicate" row can only count,
   *  and two sides that each dismissed one different pair both read "1件". */
  cardLabel: (cardId: string) => string | undefined = () => undefined,
): DiffRow[] {
  const rows: DiffRow[] = [];

  // Card-level rather than content, so it applies to both kinds. Without the
  // row, two sides differing only here produce a conflict whose table is
  // empty but for the timestamp, leaving the user to arbitrate between two
  // identical-looking cards.
  const localNotDuplicate = [...(local.notDuplicateOf ?? [])].sort();
  const remoteNotDuplicate = [...(remote.notDuplicateOf ?? [])].sort();
  if (!arraysEqual(localNotDuplicate, remoteNotDuplicate)) {
    rows.push({
      label: '重複ではないとマーク済み',
      kind: 'text',
      local: formatNotDuplicateOf(localNotDuplicate, cardLabel),
      remote: formatNotDuplicateOf(remoteNotDuplicate, cardLabel),
    });
  }

  if (local.kind === 'vocabulary' && remote.kind === 'vocabulary') {
    const l = local.content;
    const r = remote.content;
    if (l.wordJa !== r.wordJa) {
      rows.push({
        label: '日本語で',
        kind: 'text',
        local: l.wordJa,
        remote: r.wordJa,
      });
    }
    if ((l.reading ?? '') !== (r.reading ?? '')) {
      rows.push({
        label: 'ひらがなで',
        kind: 'text',
        local: l.reading || '—',
        remote: r.reading || '—',
      });
    }
    if (!mapsEqual(l.readingParts, r.readingParts)) {
      rows.push({
        label: '読み方（内訳）',
        kind: 'text',
        local: formatMap(l.readingParts),
        remote: formatMap(r.readingParts),
      });
    }
    if (!mapsEqual(l.readings, r.readings)) {
      rows.push({
        label: 'ふりがな',
        kind: 'text',
        local: formatMap(l.readings),
        remote: formatMap(r.readings),
      });
    }
    if (!arraysEqual(l.definitionsEn, r.definitionsEn)) {
      rows.push({
        label: '意味',
        kind: 'text',
        local: formatList(l.definitionsEn),
        remote: formatList(r.definitionsEn),
      });
    }
    if (!arraysEqual(l.exampleSentences, r.exampleSentences)) {
      rows.push({
        label: '例文',
        kind: 'text',
        local: formatList(l.exampleSentences),
        remote: formatList(r.exampleSentences),
      });
    }
    if (!arraysEqual(l.images, r.images)) {
      rows.push({
        label: '画像',
        kind: 'text',
        local: `${l.images.length}枚`,
        remote: `${r.images.length}枚`,
      });
    }
    if (!arraysEqual(l.confusedWith, r.confusedWith)) {
      rows.push({
        label: '紛らわしい言葉',
        kind: 'text',
        local: formatList(l.confusedWith),
        remote: formatList(r.confusedWith),
      });
    }
    if (!arraysEqual(l.alternateAnswers, r.alternateAnswers)) {
      rows.push({
        label: '他の正解',
        kind: 'text',
        local: formatList(l.alternateAnswers),
        remote: formatList(r.alternateAnswers),
      });
    }
  } else if (local.kind === 'grammar' && remote.kind === 'grammar') {
    const l = local.content;
    const r = remote.content;
    if (l.sentenceWithGap !== r.sentenceWithGap) {
      rows.push({
        label: '問題文',
        kind: 'text',
        local: l.sentenceWithGap,
        remote: r.sentenceWithGap,
      });
    }
    if (l.construction !== r.construction) {
      rows.push({
        label: '答え',
        kind: 'text',
        local: l.construction,
        remote: r.construction,
      });
    }
    if ((l.constructionReading ?? '') !== (r.constructionReading ?? '')) {
      rows.push({
        label: 'ひらがなで',
        kind: 'text',
        local: l.constructionReading || '—',
        remote: r.constructionReading || '—',
      });
    }
    if (!mapsEqual(l.constructionReadingParts, r.constructionReadingParts)) {
      rows.push({
        label: '読み方（内訳）',
        kind: 'text',
        local: formatMap(l.constructionReadingParts),
        remote: formatMap(r.constructionReadingParts),
      });
    }
    if (l.translationEn !== r.translationEn) {
      rows.push({
        label: '意味',
        kind: 'text',
        local: l.translationEn || '—',
        remote: r.translationEn || '—',
      });
    }
    if (!mapsEqual(l.readings, r.readings)) {
      rows.push({
        label: 'ふりがな',
        kind: 'text',
        local: formatMap(l.readings),
        remote: formatMap(r.readings),
      });
    }
    if (!arraysEqual(l.images, r.images)) {
      rows.push({
        label: '画像',
        kind: 'text',
        local: `${l.images.length}枚`,
        remote: `${r.images.length}枚`,
      });
    }
    if (Boolean(l.singleSided) !== Boolean(r.singleSided)) {
      rows.push({
        label: 'テスト',
        kind: 'text',
        local: l.singleSided ? '片面' : '両面',
        remote: r.singleSided ? '片面' : '両面',
      });
    }
    if (!arraysEqual(l.confusedWith, r.confusedWith)) {
      rows.push({
        label: '紛らわしい言葉',
        kind: 'text',
        local: formatList(l.confusedWith),
        remote: formatList(r.confusedWith),
      });
    }
    if (!arraysEqual(l.alternateAnswers, r.alternateAnswers)) {
      rows.push({
        label: '他の正解',
        kind: 'text',
        local: formatList(l.alternateAnswers),
        remote: formatList(r.alternateAnswers),
      });
    }
  } else {
    rows.push({
      label: '内容',
      kind: 'text',
      local: summarizeCard(local),
      remote: summarizeCard(remote),
    });
  }

  return rows;
}
