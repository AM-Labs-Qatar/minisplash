export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { enforceAppDatabase } = await import('./lib/infrastructure/env-guard');
  await enforceAppDatabase(process.env);
}
