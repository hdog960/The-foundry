import { DatabaseSync } from 'node:sqlite';

// A local sandbox store. Stores must be kept outside game saves and are not authentication material.
export function openCommerceStore(filename) {
  const db = new DatabaseSync(filename,{enableDoubleQuotedStringLiterals:false});
  try {
    db.exec(`PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS commerce_mock_state (scope TEXT PRIMARY KEY, snapshot TEXT NOT NULL) STRICT;`);
    const select = db.prepare('SELECT snapshot FROM commerce_mock_state WHERE scope = ?');
    const upsert = db.prepare(`INSERT INTO commerce_mock_state(scope,snapshot) VALUES(?,?)
      ON CONFLICT(scope) DO UPDATE SET snapshot = excluded.snapshot`);
    const keyFor = scope=>{
      if (!Array.isArray(scope) || !scope.length || scope.some(part=>typeof part !== 'string' || part.length > 160))
        throw Error('Invalid commerce state namespace.');
      return JSON.stringify(scope);
    };
    const readRow = (key,initial)=>{
      const row = select.get(key);
      return row ? JSON.parse(row.snapshot) : structuredClone(initial);
    };
    return {
      read(scope,initial) { return readRow(keyFor(scope),initial); },
      update(scope,initial,change) {
        const key = keyFor(scope);
        db.exec('BEGIN IMMEDIATE');
        try {
          const draft = readRow(key,initial);
          const result = change(draft);
          if (typeof result?.then === 'function') throw Error('Commerce updates must be synchronous.');
          upsert.run(key,JSON.stringify(draft));
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
      close() { db.close(); }
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
