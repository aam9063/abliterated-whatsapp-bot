import type { Clock } from '../../../infra/clock.ts';

const WINDOW_MS = 60_000;

export interface RateLimitPolicy {
  readonly perUserPerMinute: number;
  readonly globalPerMinute: number;
}

export interface RateCheck {
  readonly chatId: string;
  readonly senderId: string;
}

export type RateDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: 'user-limit' | 'global-limit' };

export interface RateLimiter {
  check(request: RateCheck): RateDecision;
}

interface HitStore {
  hits: number[];
}

const POLICY_LIMIT_NAMES = ['perUserPerMinute', 'globalPerMinute'] as const;
type PolicyLimitName = (typeof POLICY_LIMIT_NAMES)[number];

function assertPositive(policy: RateLimitPolicy, name: PolicyLimitName): void {
  if (policy[name] < 1) {
    throw new RangeError(`${name} must be at least 1`);
  }
}

function withinWindow(hits: readonly number[], nowMs: number): number[] {
  return hits.filter((at) => nowMs - at < WINDOW_MS);
}

export function createRateLimiter(policy: RateLimitPolicy, clock: Clock): RateLimiter {
  for (const name of POLICY_LIMIT_NAMES) {
    assertPositive(policy, name);
  }

  const userHits = new Map<string, HitStore>();
  const global: HitStore = { hits: [] };

  return {
    check(request: RateCheck): RateDecision {
      const nowMs = clock.now().getTime();
      const userKey = `${request.chatId}:${request.senderId}`;
      let store = userHits.get(userKey);
      if (store === undefined) {
        store = { hits: [] };
        userHits.set(userKey, store);
      }

      store.hits = withinWindow(store.hits, nowMs);
      if (store.hits.length >= policy.perUserPerMinute) {
        return { allowed: false, reason: 'user-limit' };
      }

      global.hits = withinWindow(global.hits, nowMs);
      if (global.hits.length >= policy.globalPerMinute) {
        return { allowed: false, reason: 'global-limit' };
      }

      store.hits.push(nowMs);
      global.hits.push(nowMs);
      return { allowed: true };
    },
  };
}
