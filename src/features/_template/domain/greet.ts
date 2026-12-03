import type { Clock } from './ports.ts';

export interface Greeting {
  readonly text: string;
  readonly at: Date;
}

const FALLBACK_ADDRESSEE = 'colega';

export function greet(name: string, clock: Clock): Greeting {
  const trimmed = name.trim();
  const addressee = trimmed.length > 0 ? trimmed : FALLBACK_ADDRESSEE;

  return { text: `hola ${addressee}`, at: clock.now() };
}
