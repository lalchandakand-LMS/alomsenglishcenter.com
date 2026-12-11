const RECONNECT_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 30_000] as const;

/** Returns a capped retry delay for the current consecutive reconnect attempt. */
export function getLiveKitReconnectDelay(attempt: number): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.floor(attempt)) : 0;
  return RECONNECT_DELAYS_MS[Math.min(safeAttempt, RECONNECT_DELAYS_MS.length - 1)];
}
