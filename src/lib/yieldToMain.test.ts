import { afterEach, describe, expect, it, vi } from 'vitest';
import { yieldPeriodically, yieldToMain } from './yieldToMain';

describe('yieldToMain', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'scheduler');
  });

  it('uses scheduler.yield() when available', async () => {
    const schedulerYield = vi.fn().mockResolvedValue(undefined);
    (globalThis as { scheduler?: unknown }).scheduler = {
      yield: schedulerYield,
    };

    await yieldToMain();

    expect(schedulerYield).toHaveBeenCalledTimes(1);
  });

  it("waits for a timer when scheduler.yield isn't available", async () => {
    vi.useFakeTimers();
    let resolved = false;
    const pending = yieldToMain().then(() => {
      resolved = true;
    });

    await Promise.resolve();
    expect(resolved).toBe(false);

    await vi.runAllTimersAsync();
    await pending;
    expect(resolved).toBe(true);
    vi.useRealTimers();
  });
});

describe('yieldPeriodically', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'scheduler');
  });

  it('yields once every chunkSize iterations, starting after the first chunk', async () => {
    const schedulerYield = vi.fn().mockResolvedValue(undefined);
    (globalThis as { scheduler?: unknown }).scheduler = {
      yield: schedulerYield,
    };

    for (let i = 0; i < 10; i++) {
      await yieldPeriodically(i, 5);
    }

    expect(schedulerYield).toHaveBeenCalledTimes(1);
  });
});
