import { loadEnvConfig } from "@next/env";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import path from "node:path";

loadEnvConfig(process.cwd());

const tableNames = [
  "users",
  "companies",
  "sessions",
  "password_reset_tokens",
  "password_reset_limits",
  "products",
  "sales",
  "sale_items",
  "customers",
  "expenses",
  "suppliers",
  "purchase_orders",
  "purchase_order_items",
  "purchase_receipts",
  "purchase_receipt_items",
  "stock_movements",
  "app_settings",
];

async function migrate() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("Set DATABASE_URL to the empty Neon database connection string first.");
  }

  const { closeDatabase, database } = await import("../src/lib/db");
  const sourcePath = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "afribusines.sqlite");
  if (!existsSync(sourcePath)) throw new Error(`SQLite database not found: ${sourcePath}`);

  const source = new DatabaseSync(sourcePath);
  source.exec("PRAGMA query_only = ON");
  try {
    await database.prepare("SELECT 1").get();

    const migratedCounts: Array<{ table: string; count: number }> = [];
    await database.transaction(async () => {
      for (const table of tableNames) {
        const target = await database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as {
          count: number | string | bigint;
        };
        if (Number(target.count) !== 0) {
          throw new Error(`Target table "${table}" is not empty. Refusing to merge or overwrite data.`);
        }
      }

      for (const table of tableNames) {
        const rows = source.prepare(`SELECT * FROM "${table}"`).all() as Array<Record<string, string | number | bigint | Uint8Array | null>>;
        for (const row of rows) {
          const columns = Object.keys(row);
          const quotedColumns = columns.map((column) => `"${column.replace(/"/g, '""')}"`).join(",");
          const placeholders = columns.map(() => "?").join(",");
          await database.prepare(
            `INSERT INTO "${table}" (${quotedColumns}) VALUES (${placeholders})`,
          ).run(...Object.values(row));
        }
        migratedCounts.push({ table, count: rows.length });
      }
    });

    for (const entry of migratedCounts) {
      if (entry.count) console.log(`${entry.table}: ${entry.count} rows`);
    }
    console.log("SQLite data migration completed.");
  } finally {
    source.close();
    await closeDatabase();
  }
}

migrate().catch((error: unknown) => {
  console.error("SQLite-to-PostgreSQL migration failed.", error);
  process.exitCode = 1;
});
