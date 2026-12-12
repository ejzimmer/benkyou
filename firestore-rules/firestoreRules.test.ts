import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';

const projectId = 'demo-benkyou';
const [emulatorHost, emulatorPort] = (
  process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'
).split(':');

const openApps: FirebaseApp[] = [];

function connectAsUser(userId: string): Firestore {
  const app = initializeApp({ projectId }, `${userId}-${openApps.length}`);
  openApps.push(app);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, emulatorHost, Number(emulatorPort), {
    mockUserToken: { user_id: userId },
  });
  return firestore;
}

function connectSignedOut(): Firestore {
  const app = initializeApp({ projectId }, `signed-out-${openApps.length}`);
  openApps.push(app);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, emulatorHost, Number(emulatorPort));
  return firestore;
}

async function clearEmulatorData() {
  await fetch(
    `http://${emulatorHost}:${emulatorPort}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
}

function createSyncDocument() {
  return {
    data: { id: 'card-1' },
    deleted: false,
    changedAt: serverTimestamp(),
  };
}

afterEach(async () => {
  await Promise.all(openApps.splice(0).map((app) => deleteApp(app)));
  await clearEmulatorData();
});

describe('firestore rules', () => {
  describe.each(['cardsV2', 'schedulesV2', 'writingV2'])(
    'the %s collection',
    (collection) => {
      describe('for the owner', () => {
        it('allows writing a document stamped with the server time', async () => {
          const firestore = connectAsUser('erin');
          const documentRef = doc(
            firestore,
            'users',
            'erin',
            collection,
            'card-1',
          );

          await setDoc(documentRef, createSyncDocument());

          expect((await getDoc(documentRef)).data()?.data).toEqual({
            id: 'card-1',
          });
        });

        it('allows marking a document deleted', async () => {
          const firestore = connectAsUser('erin');
          const documentRef = doc(
            firestore,
            'users',
            'erin',
            collection,
            'card-1',
          );
          await setDoc(documentRef, createSyncDocument());

          await setDoc(
            documentRef,
            { deleted: true, changedAt: serverTimestamp() },
            { merge: true },
          );

          const stored = (await getDoc(documentRef)).data();
          expect(stored?.deleted).toBe(true);
          expect(stored?.data).toEqual({ id: 'card-1' });
        });

        it('refuses a write whose changedAt was set by the device', async () => {
          const firestore = connectAsUser('erin');
          const documentRef = doc(
            firestore,
            'users',
            'erin',
            collection,
            'card-1',
          );

          await expect(
            setDoc(documentRef, {
              ...createSyncDocument(),
              changedAt: Timestamp.fromMillis(
                Temporal.Now.instant().epochMilliseconds,
              ),
            }),
          ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('refuses an update that leaves changedAt unchanged', async () => {
          const firestore = connectAsUser('erin');
          const documentRef = doc(
            firestore,
            'users',
            'erin',
            collection,
            'card-1',
          );
          await setDoc(documentRef, createSyncDocument());

          await expect(
            updateDoc(documentRef, { deleted: true }),
          ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('refuses deleting a document', async () => {
          const firestore = connectAsUser('erin');
          const documentRef = doc(
            firestore,
            'users',
            'erin',
            collection,
            'card-1',
          );
          await setDoc(documentRef, createSyncDocument());

          await expect(deleteDoc(documentRef)).rejects.toMatchObject({
            code: 'permission-denied',
          });
          expect((await getDoc(documentRef)).exists()).toBe(true);
        });
      });

      describe('for another user', () => {
        it('refuses reading and writing', async () => {
          const owner = connectAsUser('erin');
          await setDoc(
            doc(owner, 'users', 'erin', collection, 'card-1'),
            createSyncDocument(),
          );
          const intruder = connectAsUser('someone-else');
          const documentRef = doc(
            intruder,
            'users',
            'erin',
            collection,
            'card-1',
          );

          await expect(getDoc(documentRef)).rejects.toMatchObject({
            code: 'permission-denied',
          });
          await expect(
            setDoc(documentRef, createSyncDocument()),
          ).rejects.toMatchObject({
            code: 'permission-denied',
          });
        });
      });

      describe('when signed out', () => {
        it('refuses reading', async () => {
          const firestore = connectSignedOut();

          await expect(
            getDoc(doc(firestore, 'users', 'erin', collection, 'card-1')),
          ).rejects.toMatchObject({ code: 'permission-denied' });
        });
      });
    },
  );

  describe.each(['cards', 'scheduling', 'decks', 'tombstones', 'media'])(
    'the old %s collection',
    (collection) => {
      it('lets the owner write and delete documents', async () => {
        const firestore = connectAsUser('erin');
        const documentRef = doc(
          firestore,
          'users',
          'erin',
          collection,
          'doc-1',
        );
        await setDoc(documentRef, { updatedAt: 1 });

        await deleteDoc(documentRef);

        expect((await getDoc(documentRef)).exists()).toBe(false);
      });

      it('refuses another user', async () => {
        const firestore = connectAsUser('someone-else');

        await expect(
          setDoc(doc(firestore, 'users', 'erin', collection, 'doc-1'), {
            updatedAt: 1,
          }),
        ).rejects.toMatchObject({ code: 'permission-denied' });
      });
    },
  );
});
