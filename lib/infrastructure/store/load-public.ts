import { seedCatalogStock } from '../../operations/catalog-stock';
import { clubForLanding } from '../../marketing/landing';
import { createMemoryStore } from './memory-store';
import { createTursoStore } from './turso-store';
import { publicState, type ClubStore, type PublicClubState } from './types';

let shared: ClubStore | undefined;
let catalogReady: Promise<void> | undefined;

function usesTurso(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.TURSO_DATABASE_URL?.trim());
}

async function ensureCatalogSeeded(store: ClubStore): Promise<void> {
  const snapshot = await store.load();
  if (snapshot.state.operations?.catalogSeeded) return;
  const next = structuredClone(snapshot.state);
  if (!seedCatalogStock(next)) return;
  await store.save(snapshot.version, next);
}

function openSharedClub(env: NodeJS.ProcessEnv = process.env): ClubStore {
  if (!shared) {
    shared = usesTurso(env)
      ? createTursoStore({
          TURSO_DATABASE_URL: env.TURSO_DATABASE_URL,
          TURSO_AUTH_TOKEN: env.TURSO_AUTH_TOKEN,
        }, true)
      : createMemoryStore(true);
    catalogReady = ensureCatalogSeeded(shared).catch((error) => {
      console.error('Mini Splash catalog stock seed failed', error instanceof Error ? error.name : 'Unknown error');
    });
  }
  return shared;
}

export async function loadPublicClub(store: ClubStore, showFixture = false): Promise<PublicClubState> {
  const snapshot = await store.load();
  return clubForLanding(publicState(snapshot.state), showFixture);
}

export async function loadRequestClub(env: NodeJS.ProcessEnv = process.env): Promise<PublicClubState> {
  const store = openSharedClub(env);
  await catalogReady;
  return loadPublicClub(store, !usesTurso(env));
}

export function sharedClubStore(env: NodeJS.ProcessEnv = process.env): ClubStore {
  return openSharedClub(env);
}
