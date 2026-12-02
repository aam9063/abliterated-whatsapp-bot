import { describe, expect, it } from 'vitest';
import { QueueFullError, createQueue } from './queue.ts';

const SLOW_MS = 10;

describe('createQueue', () => {
  it('runs one task at a time, in arrival order', async () => {
    const queue = createQueue(2);
    const order: string[] = [];

    const first = queue.run(async () => {
      order.push('a:start');
      await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
      order.push('a:end');
    });
    const second = queue.run(() => {
      order.push('b:start');
      return Promise.resolve();
    });
    const third = queue.run(() => {
      order.push('c:start');
      return Promise.resolve();
    });

    await Promise.all([first, second, third]);

    expect(order).toEqual(['a:start', 'a:end', 'b:start', 'c:start']);
  });

  it('rejects with QueueFullError when the queue is full', async () => {
    const queue = createQueue(1);
    let releaseGate: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });

    const running = queue.run(() => gate);
    const queued = queue.run(() => Promise.resolve());

    await expect(queue.run(() => Promise.resolve())).rejects.toBeInstanceOf(QueueFullError);

    releaseGate?.();
    await Promise.all([running, queued]);
  });

  it('reports active and waiting tasks and drains back to zero', async () => {
    const queue = createQueue(1);
    let releaseGate: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });

    const running = queue.run(() => gate);
    const queued = queue.run(() => Promise.resolve());

    expect(queue.pending).toBe(2);

    releaseGate?.();
    await Promise.all([running, queued]);

    expect(queue.pending).toBe(0);
  });

  it('keeps accepting tasks after a rejection', async () => {
    const queue = createQueue(0);
    let releaseGate: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });

    const running = queue.run(() => gate);
    await expect(queue.run(() => Promise.resolve())).rejects.toBeInstanceOf(QueueFullError);

    releaseGate?.();
    await running;

    await expect(queue.run(() => Promise.resolve('later'))).resolves.toBe('later');
  });
});
