import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BenkyouDB, type WritingEntryRow } from '../db/schema';
import {
  createInMemoryCardSyncRemote,
  type InMemoryCardSyncRemote,
} from '../../test/createInMemoryCardSyncRemote';
import { createInMemoryCardImageRemote } from '../../test/createInMemoryCardImageRemote';
import { createCardSync, type CardSync } from './createCardSync';
import type { CardSyncHandlers, WritingConflictChoice } from './cardSyncTypes';
import { updateWritingEntryForSync } from './localWrites';

type Device = {
  database: BenkyouDB;
  sync: CardSync;
  handlers: CardSyncHandlers;
};

const SATURDAY = '2026-12-12';

let remote: InMemoryCardSyncRemote;
let devices: Device[] = [];

function createDevice(writingChoice: WritingConflictChoice = 'local'): Device {
  const database = new BenkyouDB(`device-${crypto.randomUUID()}`);
  const handlers: CardSyncHandlers = {
    chooseCardVersion: vi.fn(async () => 'local' as const),
    chooseWritingVersion: vi.fn(async () => writingChoice),
    confirmDeletions: vi.fn(async () => true),
  };
  const device = {
    database,
    handlers,
    sync: createCardSync({
      database,
      remote,
      images: createInMemoryCardImageRemote(),
      handlers,
    }),
  };
  devices.push(device);
  return device;
}

async function writeOn(device: Device, text: string, secondsWritten: number) {
  await updateWritingEntryForSync(
    SATURDAY,
    (): WritingEntryRow => ({
      date: SATURDAY,
      text,
      secondsWritten,
      updatedAt: 1,
    }),
    device.database,
  );
}

async function loadSaturday(device: Device) {
  return device.database.writingEntries.get(SATURDAY);
}

async function syncAll(...syncing: Device[]) {
  for (const device of syncing) await device.sync.syncNow();
  for (const device of syncing) await device.sync.syncNow();
}

beforeEach(() => {
  remote = createInMemoryCardSyncRemote();
  devices = [];
});

afterEach(async () => {
  for (const device of devices) {
    device.sync.stop();
    device.database.close();
    await device.database.delete();
  }
});

describe('writing sync', () => {
  describe('a day written on one device', () => {
    it('reaches the other device with its time', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await writeOn(phone, '雨の日。', 600);

      await syncAll(phone, laptop);

      expect(await loadSaturday(laptop)).toMatchObject({
        text: '雨の日。',
        secondsWritten: 600,
      });
    });

    describe('continuing an earlier day’s piece', () => {
      it('reaches the other device with the day it came from', async () => {
        const phone = createDevice();
        const laptop = createDevice();
        await updateWritingEntryForSync(
          SATURDAY,
          (): WritingEntryRow => ({
            date: SATURDAY,
            text: 'パン屋ができた。',
            secondsWritten: 0,
            continuedFrom: '2026-12-10',
            updatedAt: 1,
          }),
          phone.database,
        );

        await syncAll(phone, laptop);

        expect(await loadSaturday(laptop)).toMatchObject({
          continuedFrom: '2026-12-10',
        });
      });
    });

    describe('then written more on the other device', () => {
      it('brings the newer writing back without asking', async () => {
        const phone = createDevice();
        const laptop = createDevice();
        await writeOn(phone, '雨の日。', 600);
        await syncAll(phone, laptop);

        await writeOn(laptop, '雨の日。傘を忘れた。', 900);
        await syncAll(laptop, phone);

        expect(await loadSaturday(phone)).toMatchObject({
          text: '雨の日。傘を忘れた。',
          secondsWritten: 900,
        });
        expect(phone.handlers.chooseWritingVersion).not.toHaveBeenCalled();
      });
    });
  });

  describe('the same day written on two devices before either synced', () => {
    async function writeOnBothThenSync(laptopChoice: WritingConflictChoice) {
      const phone = createDevice();
      const laptop = createDevice(laptopChoice);
      await writeOn(phone, '電車で書いた。', 900);
      await writeOn(laptop, '家で書いた。', 300);
      await syncAll(phone, laptop);
      await syncAll(phone, laptop);
      return { phone, laptop };
    }

    it('asks which version to keep', async () => {
      const { laptop } = await writeOnBothThenSync('local');

      expect(laptop.handlers.chooseWritingVersion).toHaveBeenCalledWith(
        expect.objectContaining({ text: '家で書いた。' }),
        expect.objectContaining({ text: '電車で書いた。' }),
      );
    });

    describe('keeping this device’s text', () => {
      it('keeps it everywhere, with the longer time', async () => {
        const { phone, laptop } = await writeOnBothThenSync('local');

        for (const device of [phone, laptop]) {
          expect(await loadSaturday(device)).toMatchObject({
            text: '家で書いた。',
            secondsWritten: 900,
          });
        }
      });
    });

    describe('keeping the cloud’s text', () => {
      it('keeps it everywhere, with the longer time', async () => {
        const { phone, laptop } = await writeOnBothThenSync('remote');

        for (const device of [phone, laptop]) {
          expect(await loadSaturday(device)).toMatchObject({
            text: '電車で書いた。',
            secondsWritten: 900,
          });
        }
      });
    });

    describe('when this device saves more while the choice is being made', () => {
      it('still keeps the chosen text, with the longer time', async () => {
        const phone = createDevice();
        const laptop = createDevice();
        await writeOn(phone, '電車で書いた。', 300);
        await writeOn(laptop, '家で書いた。', 600);
        vi.mocked(laptop.handlers.chooseWritingVersion).mockImplementation(
          async () => {
            await writeOn(laptop, '家で書いた。続き。', 630);
            return 'remote';
          },
        );

        await syncAll(phone, laptop);
        await syncAll(phone, laptop);

        for (const device of [phone, laptop]) {
          expect(await loadSaturday(device)).toMatchObject({
            text: '電車で書いた。',
            secondsWritten: 630,
          });
        }
      });
    });
  });
});
