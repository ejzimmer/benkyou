import type { Handler } from '@netlify/functions';
import type { Card } from '../../src/domain/types';
import type { SchedulingRow } from '../../src/lib/db/schema';
import {
  applyGrade,
  deserializeFsrs,
  serializeFsrs,
} from '../../src/lib/srs/schedule';
import {
  isAgentRating,
  getJapaneseWordForCard,
  convertRatingToGrade,
  pickTranslationModeForCard,
  AGENT_RATINGS,
} from '../lib/agentCore';
import { getAdminFirestore, requireAgentUid } from '../lib/firebaseAdmin';
import { isAuthorized, createJsonResponse } from '../lib/http';
import {
  buildSyncedDocument,
  readSyncedData,
  SYNCED_COLLECTION_NAMES,
} from '../lib/syncedDocuments';

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return createJsonResponse(405, { error: 'Method not allowed' });
  }
  if (!isAuthorized(event.headers)) {
    return createJsonResponse(401, { error: 'Unauthorized' });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
  } catch {
    return createJsonResponse(400, { error: 'Invalid JSON body' });
  }

  const { id, word, rating } = body;
  if (!isAgentRating(rating)) {
    return createJsonResponse(400, {
      error: `rating must be one of: ${AGENT_RATINGS.join(', ')}`,
    });
  }
  if (typeof id !== 'string' && typeof word !== 'string') {
    return createJsonResponse(400, { error: 'Provide either id or word' });
  }

  try {
    const uid = requireAgentUid();
    const db = getAdminFirestore();
    const userDoc = db.collection('users').doc(uid);
    const cardsCol = userDoc.collection(SYNCED_COLLECTION_NAMES.cards);
    const schedulingCol = userDoc.collection(
      SYNCED_COLLECTION_NAMES.scheduling,
    );

    let card: Card | undefined;
    if (typeof id === 'string') {
      card = readSyncedData<Card>(await cardsCol.doc(id).get());
    }
    if (!card && typeof word === 'string') {
      const [vocabMatch, grammarMatch] = await Promise.all([
        cardsCol
          .where('deleted', '==', false)
          .where('data.kind', '==', 'vocabulary')
          .where('data.content.wordJa', '==', word)
          .limit(1)
          .get(),
        cardsCol
          .where('deleted', '==', false)
          .where('data.kind', '==', 'grammar')
          .where('data.content.construction', '==', word)
          .limit(1)
          .get(),
      ]);
      const doc = vocabMatch.docs[0] ?? grammarMatch.docs[0];
      if (doc) card = readSyncedData<Card>(doc);
    }
    if (!card) {
      return createJsonResponse(404, { error: 'No matching card found' });
    }

    const modeId = pickTranslationModeForCard(card);
    const schedRef = schedulingCol.doc(`${card.id}:${modeId}`);
    const row = readSyncedData<SchedulingRow>(await schedRef.get());
    if (!row) {
      return createJsonResponse(404, {
        error: "No scheduling row for this card's translation mode",
      });
    }

    const grade = convertRatingToGrade(rating);
    const nextFsrs = applyGrade(
      deserializeFsrs(row.fsrs),
      Temporal.Now.instant(),
      grade,
    );
    const updated: SchedulingRow = {
      ...row,
      fsrs: serializeFsrs(nextFsrs),
      due: nextFsrs.due.getTime(),
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    };
    await schedRef.set(buildSyncedDocument(updated));

    return createJsonResponse(200, {
      id: card.id,
      kind: card.kind,
      japaneseWord: getJapaneseWordForCard(card),
      modeId,
      rating,
      nextDue: updated.due,
    });
  } catch (err) {
    return createJsonResponse(500, {
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
};
