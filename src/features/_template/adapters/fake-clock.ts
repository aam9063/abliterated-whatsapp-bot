import type { Clock } from '../domain/ports.ts';

export function fakeClock(isoInstant: string): Clock {
  return { now: () => new Date(isoInstant) };
}
