// Tables are exposed through `@repo/db/schema` only, so there is exactly one way
// to import them.
export { closeDb, db, pingDb, type Db } from '#client';
export { MIGRATIONS_FOLDER, runMigrations } from '#migrate';
