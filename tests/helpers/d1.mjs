import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const SCHEMA_URL = new URL("../../backend/schema.sql", import.meta.url);

export function createD1() {
  const db = new DatabaseSync(":memory:");
  const schema = readFileSync(SCHEMA_URL, "utf8");
  db.exec(schema);

  function makeStatement(sql, params = []) {
    return {
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first(colName) {
        const stmt = db.prepare(sql);
        const row = stmt.get(...params);
        if (row === undefined) return null;
        return colName !== undefined ? row[colName] : row;
      },
      async all() {
        const stmt = db.prepare(sql);
        const results = stmt.all(...params);
        return { results };
      },
      async run() {
        const stmt = db.prepare(sql);
        const res = stmt.run(...params);
        return {
          meta: {
            changes: Number(res.changes),
            last_row_id: Number(res.lastInsertRowid),
          },
        };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const st of statements) out.push(await st.run());
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
    exec(sql) {
      db.exec(sql);
    },
    close() {
      db.close();
    },
  };
}
