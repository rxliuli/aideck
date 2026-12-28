import fs from 'node:fs';

interface SqliteRow {
  [key: string]: unknown;
}

interface SqliteStatement {
  all(...params: unknown[]): SqliteRow[];
}

interface SqliteDatabase {
  prepare(sql: string): SqliteStatement;
  close(): void;
}

type DatabaseSyncCtor = new (
  location: string,
  options?: { readOnly?: boolean },
) => SqliteDatabase;

let cachedCtor: DatabaseSyncCtor | null | undefined;

async function getDatabaseSync(): Promise<DatabaseSyncCtor | null> {
  if (cachedCtor !== undefined) return cachedCtor;
  try {
    const mod = (await import('node:sqlite')) as { DatabaseSync?: DatabaseSyncCtor };
    cachedCtor = mod.DatabaseSync ?? null;
  } catch {
    cachedCtor = null;
  }
  return cachedCtor;
}

export async function querySqliteReadOnly(
  dbPath: string,
  sql: string,
): Promise<SqliteRow[]> {
  if (!fs.existsSync(dbPath)) return [];
  const DatabaseSync = await getDatabaseSync();
  if (!DatabaseSync) return [];

  let db: SqliteDatabase | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    return db.prepare(sql).all();
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
  }
}
