import { describe, expect, it } from 'vitest';
import type { Clock } from '../../../infra/clock.ts';
import { createRateLimiter } from './rate-limiter.ts';

function mutableClock(isoInstant: string): Clock & { advance(ms: number): void } {
  let current = new Date(isoInstant).getTime();

  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

const BASE_INSTANT = '2026-12-02T10:00:00.000Z';
const QUOTE_MS = 61_000;
const CHAT = 'chat-1';
const OTHER_CHAT = 'chat-2';
const USER = 'user-1';
const OTHER_USER = 'user-2';
const THIRD_USER = 'user-3';
const FOURTH_USER = 'user-4';

describe('createRateLimiter', () => {
  it('allows three invocations in a minute and denies the fourth with user-limit', () => {
    const limiter = createRateLimiter(
      { perUserPerMinute: 3, globalPerMinute: 100 },
      mutableClock(BASE_INSTANT),
    );

    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({
      allowed: false,
      reason: 'user-limit',
    });
  });

  it('gives the same user an independent quota in each chat', () => {
    const limiter = createRateLimiter(
      { perUserPerMinute: 1, globalPerMinute: 100 },
      mutableClock(BASE_INSTANT),
    );

    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: OTHER_CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({
      allowed: false,
      reason: 'user-limit',
    });
  });

  it('denies a fourth distinct user with global-limit when globalPerMinute is 3', () => {
    const limiter = createRateLimiter(
      { perUserPerMinute: 3, globalPerMinute: 3 },
      mutableClock(BASE_INSTANT),
    );

    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: OTHER_USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: THIRD_USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: FOURTH_USER })).toEqual({
      allowed: false,
      reason: 'global-limit',
    });
  });

  it('allows the user again after the window elapses', () => {
    const clock = mutableClock(BASE_INSTANT);
    const limiter = createRateLimiter(
      { perUserPerMinute: 1, globalPerMinute: 100 },
      clock,
    );

    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({
      allowed: false,
      reason: 'user-limit',
    });
    clock.advance(QUOTE_MS);
    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });
  });

  it('does not count denied checks against any budget', () => {
    const clock = mutableClock(BASE_INSTANT);
    const limiter = createRateLimiter({ perUserPerMinute: 1, globalPerMinute: 1 }, clock);

    expect(limiter.check({ chatId: CHAT, senderId: USER })).toEqual({ allowed: true });

    clock.advance(59_000);
    expect(limiter.check({ chatId: CHAT, senderId: OTHER_USER })).toEqual({
      allowed: false,
      reason: 'global-limit',
    });

    clock.advance(2_000);
    expect(limiter.check({ chatId: CHAT, senderId: OTHER_USER })).toEqual({ allowed: true });
    expect(limiter.check({ chatId: CHAT, senderId: OTHER_USER })).toEqual({
      allowed: false,
      reason: 'user-limit',
    });
  });

  it('rejects non-positive limits with RangeError', () => {
    expect(() =>
      createRateLimiter({ perUserPerMinute: 0, globalPerMinute: 1 }, mutableClock(BASE_INSTANT)),
    ).toThrow(RangeError);
    expect(() =>
      createRateLimiter({ perUserPerMinute: 1, globalPerMinute: -1 }, mutableClock(BASE_INSTANT)),
    ).toThrow(RangeError);
  });
});
