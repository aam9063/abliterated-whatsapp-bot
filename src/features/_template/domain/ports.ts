/** A port the domain needs but must not implement: adapters own the real source of time. */
export interface Clock {
  now(): Date;
}
