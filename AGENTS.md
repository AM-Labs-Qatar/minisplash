# Mini Splash

Feature branches open pull requests into `dev` only. Never push or merge to `main`.

## Databases

Never touch the production database.

`APP_ENV` is `dev` or `prod`. The app refuses to start when `env_marker.environment` does not match `APP_ENV`.

The dev deployment reads its own `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

The startup check only reads `env_marker`. It never creates the table. The schema in `lib/infrastructure/store/schema.sql` creates it.

A person runs these statements on the dev database.

```sql
CREATE TABLE IF NOT EXISTS env_marker (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  environment TEXT NOT NULL CHECK (environment IN ('dev', 'prod'))
);
INSERT INTO env_marker (id, environment) VALUES (1, 'dev');
```

Do not run those statements against a remote database.

## Secrets

Secrets stay in server environment variables. Do not put them in client code, the repository, logs, or fixtures.

## Staff writes

Staff write ownership lives in `docs/engineering/staff-contexts.md`.
