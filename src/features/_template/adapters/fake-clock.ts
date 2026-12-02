import type { Clock } from '../domain/ports.js';

export function fakeClock(isoInstant: string): Clock {
  return { now: () => new Date(isoInstant) };
}
