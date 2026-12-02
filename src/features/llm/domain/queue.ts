export class QueueFullError extends Error {
  constructor() {
    super('the model queue is full');
    this.name = 'QueueFullError';
  }
}

export interface Queue {
  run<T>(task: () => Promise<T>): Promise<T>;
  readonly pending: number;
}

export function createQueue(maxQueued: number): Queue {
  let active = 0;
  const waiting: (() => void)[] = [];

  const release = (): void => {
    active -= 1;
    const next = waiting.shift();
    if (next !== undefined) {
      next();
    }
  };

  return {
    get pending(): number {
      return active + waiting.length;
    },
    run<T>(task: () => Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const start = (): void => {
          active += 1;
          task().then(
            (value) => {
              release();
              resolve(value);
            },
            (error: unknown) => {
              release();
              reject(error instanceof Error ? error : new Error(String(error)));
            },
          );
        };

        if (active === 0) {
          start();
          return;
        }

        if (waiting.length >= maxQueued) {
          reject(new QueueFullError());
          return;
        }

        waiting.push(start);
      });
    },
  };
}
