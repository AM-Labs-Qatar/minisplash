import { clubForLanding } from '../../marketing/landing';
import { createMemoryStore } from './memory-store';
import { createTursoStore } from './turso-store';
import { publicState, type ClubStore, type PublicClubState } from './types';

let shared: ClubStore | undefined;

function usesTurso(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.TURSO_DATABASE_URL?.trim());
}

function openSharedClub(env: NodeJS.ProcessEnv = process.env): ClubStore {
  if (!shared) {
    shared = usesTurso(env)
      ? createTursoStore({
          TURSO_DATABASE_URL: env.TURSO_DATABASE_URL,
          TURSO_AUTH_TOKEN: env.TURSO_AUTH_TOKEN,
        }, true)
      : createMemoryStore(true);
  }
  return shared;
}

export async function loadPublicClub(store: ClubStore, showFixture = false): Promise<PublicClubState> {
  const snapshot = await store.load();
  return clubForLanding(publicState(snapshot.state), showFixture);
}

export async function loadRequestClub(env: NodeJS.ProcessEnv = process.env): Promise<PublicClubState> {
  return loadPublicClub(openSharedClub(env), !usesTurso(env));
}

export function sharedClubStore(env: NodeJS.ProcessEnv = process.env): ClubStore {
  return openSharedClub(env);
}
