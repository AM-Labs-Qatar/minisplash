# Mini Splash

Feature branches open pull requests into `dev` only. Never push or merge to `main`.

## Databases

Never touch the production database.

`APP_ENV` is `dev` or `prod`. The app refuses to start when `env_marker.environment` does not match `APP_ENV`.

The dev deployment reads its own `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

A person runs this statement on the dev database.

```sql
INSERT INTO env_marker (id, environment) VALUES (1, 'dev');
```

Do not run that statement against a remote database.

## Secrets

Secrets stay in server environment variables. Do not put them in client code, the repository, logs, or fixtures.
