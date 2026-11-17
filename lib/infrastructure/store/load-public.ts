import { applyDemoStockHeadroom, seedCatalogStock } from '../../operations/catalog-stock';
import { clubForLanding } from '../../marketing/landing';
import { createMemoryStore } from './memory-store';
import { createTursoStore } from './turso-store';
import { publicState, type ClubStore, type PublicClubState } from './types';

type SharedClub = {
  store: ClubStore;
  catalogReady: Promise<void>;
};

const globalForClub = globalThis as typeof globalThis & {
  __minisplashClub?: SharedClub;
};

function usesTurso(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.TURSO_DATABASE_URL?.trim());
}

async function ensureCatalogSeeded(store: ClubStore, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const snapshot = await store.load();
  const next = structuredClone(snapshot.state);
  let changed = seedCatalogStock(next);
  if (!usesTurso(env) && applyDemoStockHeadroom(next)) changed = true;
  if (!changed) return;
  await store.save(snapshot.version, next);
}

function openSharedClub(env: NodeJS.ProcessEnv = process.env): SharedClub {
  if (!globalForClub.__minisplashClub) {
    const store = usesTurso(env)
      ? createTursoStore(
          {
            TURSO_DATABASE_URL: env.TURSO_DATABASE_URL,
            TURSO_AUTH_TOKEN: env.TURSO_AUTH_TOKEN,
          },
          true,
        )
      : createMemoryStore(true);
    globalForClub.__minisplashClub = {
      store,
      catalogReady: ensureCatalogSeeded(store, env).catch((error) => {
        console.error('Mini Splash catalog stock seed failed', error instanceof Error ? error.name : 'Unknown error');
      }),
    };
  }
  return globalForClub.__minisplashClub;
}

export async function loadPublicClub(store: ClubStore, showFixture = false): Promise<PublicClubState> {
  const snapshot = await store.load();
  return clubForLanding(publicState(snapshot.state), showFixture);
}

export async function loadRequestClub(env: NodeJS.ProcessEnv = process.env): Promise<PublicClubState> {
  const shared = openSharedClub(env);
  await shared.catalogReady;
  return loadPublicClub(shared.store, !usesTurso(env));
}

export function sharedClubStore(env: NodeJS.ProcessEnv = process.env): ClubStore {
  return openSharedClub(env).store;
}
