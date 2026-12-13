import { WaniKaniClient } from '../api/client';
import { sendPendingLessonStarts } from '../lessons/sendLessonStarts';
import { sendPendingReviews } from '../review/sendReviews';
import { fetchWaniKaniData } from '../status/fetchWaniKaniData';
import { saveCharacterImagesOffline } from './saveCharacterImagesOffline';
import { sync } from './sync';

/** Fetches everything lessons, reviews and the progress overview need, so
 *  they work with no connection. */
export async function prepareWaniKaniForFlight(token: string) {
  const client = new WaniKaniClient(token);
  await sendPendingLessonStarts(client);
  await sendPendingReviews(client);
  await sync(client);
  await Promise.all([fetchWaniKaniData(token), saveCharacterImagesOffline()]);
}
