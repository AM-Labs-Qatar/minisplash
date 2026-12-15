export type DatabaseKind = 'memory' | 'file' | 'remote' | 'unknown';

export function databaseKind(url: string | undefined): DatabaseKind {
  const trimmed = url?.trim() ?? '';
  if (!trimmed) return 'memory';
  if (/^file:/i.test(trimmed)) return 'file';
  if (/^(libsql|https?|wss?):/i.test(trimmed)) return 'remote';
  return 'unknown';
}

/** Host only. File paths, credentials, and the raw URL stay out of errors. */
export function databaseHost(url: string | undefined): string {
  const trimmed = url?.trim() ?? '';
  if (!trimmed) return 'memory';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'file:') return parsed.hostname || 'local file';
    return parsed.hostname || 'unknown host';
  } catch {
    return 'unknown host';
  }
}
