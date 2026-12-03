const BACKOFF_BASE_MS = 1_000;
const BACKOFF_CAP_MS = 60_000;

/**
 * Exponential backoff with a cap, for reconnection attempts. Attempt 0 reconnects immediately
 * (WhatsApp asks for a restart right after pairing with `restartRequired`).
 */
export function reconnectDelayMs(attempt: number): number {
  if (attempt <= 0) {
    return 0;
  }

  return Math.min(BACKOFF_BASE_MS * 2 ** (attempt - 1), BACKOFF_CAP_MS);
}
