const WINDOW_MS = 60_000;

/** Process-local checkout cap. Verified payments are not limited here. */
export const CHECKOUT_ATTEMPT_LIMIT = 8;

const hits = new Map<string, number[]>();

export function allowCheckout(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= CHECKOUT_ATTEMPT_LIMIT) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}
