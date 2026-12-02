import { describe, expect, it } from 'vitest';
import { fakeClock } from '../adapters/fake-clock.js';
import { greet } from './greet.js';

const INSTANT = '2026-12-02T10:00:00.000Z';

describe('greet', () => {
  it('addresses the given name with the instant read from the Clock port', () => {
    expect(greet('Albert', fakeClock(INSTANT))).toEqual({
      text: 'hola Albert',
      at: new Date(INSTANT),
    });
  });

  it('falls back to a generic addressee when the name is blank', () => {
    expect(greet('   ', fakeClock(INSTANT)).text).toBe('hola colega');
  });
});
