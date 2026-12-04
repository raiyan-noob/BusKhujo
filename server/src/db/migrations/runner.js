import { migration001 } from "./001_core_indexes_and_validators.js";

const MIGRATIONS = [migration001];

/**
 * Runs pending MongoDB schema/index migrations idempotently and tracks versions in `schema_migrations`.
 *
 * @param {import("mongodb").Db} db
 * @param {Array<{ version: string, name: string, up: (db: import("mongodb").Db) => Promise<void> }>} [migrations]
 * @returns {Promise<{ applied: string[], skipped: string[] }>}
 */
export async function runMigrations(db, migrations = MIGRATIONS) {
  const tracker = db.collection("schema_migrations");
  await tracker.createIndex({ version: 1 }, { name: "uniq_schema_migrations_version", unique: true });

  const appliedDocs = await tracker.find({}, { projection: { version: 1 } }).toArray();
  const appliedSet = new Set(appliedDocs.map((doc) => doc.version));

  const applied = [];
  const skipped = [];

  for (const migration of migrations) {
    if (appliedSet.has(migration.version)) {
      skipped.push(migration.version);
      continue;
    }

    await migration.up(db);
    await tracker.updateOne(
      { version: migration.version },
      {
        $setOnInsert: {
          version: migration.version,
          name: migration.name,
          appliedAt: new Date(),
        },
      },
      { upsert: true }
    );
    applied.push(migration.version);
  }

  return { applied, skipped };
}
