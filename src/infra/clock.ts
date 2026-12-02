export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(isoInstant: string): Clock {
  return { now: () => new Date(isoInstant) };
}

export function advancingClock(isoInstant: string, stepMs: number): Clock {
  let current = new Date(isoInstant).getTime();

  return {
    now: () => {
      const instant = new Date(current);
      current += stepMs;
      return instant;
    },
  };
}
