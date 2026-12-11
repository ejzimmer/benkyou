import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db, type TimingSampleRow } from './db/schema';
import { resetDatabase } from '../test/db';
import { useDebouncedQuery } from './useDebouncedQuery';

function createTimingSample(id: string): TimingSampleRow {
  return {
    id,
    ts: Temporal.Now.instant().epochMilliseconds,
    modeId: 'vocab_type_reading',
    responseMs: 1000,
    correct: true,
  };
}

afterEach(async () => {
  await resetDatabase();
});

describe('useDebouncedQuery', () => {
  it('returns the initial value without waiting for the debounce window', async () => {
    await db.timingSamples.put(createTimingSample('d1'));

    const { result } = renderHook(() =>
      useDebouncedQuery(
        () => db.timingSamples.toArray(),
        [],
        [db.timingSamples],
        300,
      ),
    );

    await waitFor(() => expect(result.current).toHaveLength(1));
  });

  it('coalesces a burst of individual writes into far fewer query runs', async () => {
    const querier = vi.fn(() => db.timingSamples.toArray());

    const { result } = renderHook(() =>
      useDebouncedQuery(querier, [], [db.timingSamples], 50),
    );
    await waitFor(() => expect(querier).toHaveBeenCalledTimes(1));

    // Simulate a sync writing one changed row at a time, in separate ticks.
    for (let i = 0; i < 20; i++) {
      await db.timingSamples.put(createTimingSample(`d${i}`));
    }

    await waitFor(() => expect(result.current).toHaveLength(20));
    // Without coalescing this would be ~21 (1 initial + 1 per write).
    expect(querier.mock.calls.length).toBeLessThan(10);
  });

  it('settles on the accurate final value once a burst of writes quiets down', async () => {
    const { result } = renderHook(() =>
      useDebouncedQuery(
        () => db.timingSamples.toArray(),
        [],
        [db.timingSamples],
        50,
      ),
    );
    await waitFor(() => expect(result.current).toHaveLength(0));

    for (let i = 0; i < 10; i++) {
      await db.timingSamples.put(createTimingSample(`d${i}`));
    }

    await waitFor(() => expect(result.current).toHaveLength(10));
  });

  it('runs again on the next write after a query rejects', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;
    const querier = vi.fn(async () => {
      if (shouldThrow) throw new Error('transient failure');
      return db.timingSamples.toArray();
    });

    renderHook(() => useDebouncedQuery(querier, [], [db.timingSamples], 20));
    await waitFor(() => expect(querier).toHaveBeenCalledTimes(1));

    shouldThrow = false;
    await db.timingSamples.put(createTimingSample('d1'));

    await waitFor(() => expect(querier).toHaveBeenCalledTimes(2));
    errorSpy.mockRestore();
  });

  it("ignores writes to tables the query doesn't read", async () => {
    const querier = vi.fn(() => db.timingSamples.toArray());
    renderHook(() => useDebouncedQuery(querier, [], [db.timingSamples], 20));
    await waitFor(() => expect(querier).toHaveBeenCalledTimes(1));

    // A card sync writes cards and scheduling rows, never timing samples.
    await db.cards.put({
      id: 'c1',
      kind: 'vocabulary',
      updatedAt: Temporal.Now.instant().epochMilliseconds,
      content: {
        wordJa: '単語',
        reading: 'たんご',
        definitionsEn: ['word'],
        images: [],
        exampleSentences: [],
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(querier).toHaveBeenCalledTimes(1);

    await db.timingSamples.put(createTimingSample('d1'));
    await waitFor(() => expect(querier).toHaveBeenCalledTimes(2));
  });
});
