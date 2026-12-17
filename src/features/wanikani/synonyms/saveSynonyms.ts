import type { WaniKaniClient } from '../api/client';
import type { Resource, StudyMaterial } from '../api/types';
import { db } from '../data/db';

let queue: Promise<unknown> = Promise.resolve();

// WaniKani takes the whole synonym list at once, so saves run one at a time, each
// changing the list as the one before it left it, and none undoes another.
export function saveSynonyms(
  client: WaniKaniClient,
  subjectId: number,
  change: (synonyms: readonly string[]) => readonly string[],
): Promise<void> {
  const saving = queue.then(() => save(client, subjectId, change));
  queue = saving.catch(() => undefined);
  return saving;
}

async function save(
  client: WaniKaniClient,
  subjectId: number,
  change: (synonyms: readonly string[]) => readonly string[],
) {
  const existing = await db.studyMaterials
    .where('data.subject_id')
    .equals(subjectId)
    .first();
  const synonyms = existing?.data.meaning_synonyms ?? [];
  const updated = change(synonyms);
  if (updated === synonyms) return;

  const material = existing
    ? await client.put<Resource<StudyMaterial>>(
        `/study_materials/${existing.id}`,
        {
          study_material: { meaning_synonyms: updated },
        },
      )
    : await client.post<Resource<StudyMaterial>>('/study_materials', {
        study_material: { subject_id: subjectId, meaning_synonyms: updated },
      });
  await db.studyMaterials.put(material);
}
