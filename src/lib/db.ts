import { AsyncLocalStorage } from "node:async_hooks";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types, type PoolClient } from "pg";

const dataDirectory = path.join(process.cwd(), "data");
const databaseUrl = process.env.DATABASE_URL?.trim();
const databasePath = process.env.DATABASE_PATH || path.join(dataDirectory, "afribusines.sqlite");
if (!databaseUrl) mkdirSync(path.dirname(databasePath), { recursive: true });
const localDatabase = databaseUrl ? null : new DatabaseSync(databasePath);

if (localDatabase) {
const database = localDatabase;

database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'PROPRIETAIRE',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'FREE',
    currency TEXT NOT NULL DEFAULT 'XAF',
    timezone TEXT NOT NULL DEFAULT 'Africa/Brazzaville',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS password_reset_user_expiry
    ON password_reset_tokens(user_id, expires_at);
  CREATE TABLE IF NOT EXISTS password_reset_limits (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    window_started_at INTEGER NOT NULL,
    request_count INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL,
    sku TEXT,
    purchase_price INTEGER NOT NULL CHECK (purchase_price >= 0),
    sale_price INTEGER NOT NULL CHECK (sale_price >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, sku)
  );
  CREATE INDEX IF NOT EXISTS products_company ON products(company_id, active);
  CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    total INTEGER NOT NULL CHECK (total >= 0),
    discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
    payment_method TEXT NOT NULL,
    client_operation_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, client_operation_id)
  );
  CREATE INDEX IF NOT EXISTS sales_company_date ON sales(company_id, created_at);
  CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    unit_cost INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    line_total INTEGER NOT NULL CHECK (line_total >= 0)
  );
  CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    quantity_delta INTEGER NOT NULL CHECK (quantity_delta != 0),
    reason TEXT NOT NULL,
    sale_id TEXT REFERENCES sales(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS stock_product_date ON stock_movements(company_id, product_id, created_at);
  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    category TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    description TEXT NOT NULL,
    expense_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    supplier_id TEXT NOT NULL REFERENCES suppliers(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'EN_ATTENTE'
      CHECK (status IN ('EN_ATTENTE','PARTIELLEMENT_RECU','RECU','ANNULEE')),
    expected_date TEXT,
    notes TEXT NOT NULL DEFAULT '',
    client_operation_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    received_at TEXT,
    UNIQUE(company_id, client_operation_id)
  );
  CREATE INDEX IF NOT EXISTS purchase_orders_company_date
    ON purchase_orders(company_id, created_at);
  CREATE TABLE IF NOT EXISTS purchase_order_items (
    id TEXT PRIMARY KEY,
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    product_name TEXT NOT NULL,
    quantity_ordered INTEGER NOT NULL CHECK (quantity_ordered > 0),
    quantity_received INTEGER NOT NULL DEFAULT 0
      CHECK (quantity_received >= 0 AND quantity_received <= quantity_ordered),
    unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0),
    UNIQUE(purchase_order_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS purchase_receipts (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    client_operation_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, client_operation_id)
  );
  CREATE TABLE IF NOT EXISTS purchase_receipt_items (
    id TEXT PRIMARY KEY,
    receipt_id TEXT NOT NULL REFERENCES purchase_receipts(id) ON DELETE CASCADE,
    purchase_order_item_id TEXT NOT NULL REFERENCES purchase_order_items(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0)
  );
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

database.exec("BEGIN IMMEDIATE");
try {
  const saleItemColumns = database.prepare("PRAGMA table_info(sale_items)").all() as Array<{ name: string }>;
  if (!saleItemColumns.some((column) => column.name === "unit_cost")) {
    database.exec("ALTER TABLE sale_items ADD COLUMN unit_cost INTEGER NOT NULL DEFAULT 0");
  }

  const companyColumns = database.prepare("PRAGMA table_info(companies)").all() as Array<{ name: string }>;
  if (!companyColumns.some((column) => column.name === "plan")) {
    database.exec("ALTER TABLE companies ADD COLUMN plan TEXT NOT NULL DEFAULT 'FREE'");
  }

  const stockMovementColumns = database.prepare("PRAGMA table_info(stock_movements)").all() as Array<{ name: string }>;
  if (!stockMovementColumns.some((column) => column.name === "purchase_order_id")) {
    database.exec("ALTER TABLE stock_movements ADD COLUMN purchase_order_id TEXT REFERENCES purchase_orders(id)");
  }
  if (!stockMovementColumns.some((column) => column.name === "purchase_receipt_id")) {
    database.exec("ALTER TABLE stock_movements ADD COLUMN purchase_receipt_id TEXT REFERENCES purchase_receipts(id)");
  }
  database.exec("COMMIT");
} catch (error) {
  database.exec("ROLLBACK");
  throw error;
}

function importLegacyJson() {
  const marker = database.prepare("SELECT value FROM app_settings WHERE key = 'legacy_json_imported'").get();
  if (marker) return;

  const legacyPath = path.join(dataDirectory, "auth.json");
  if (existsSync(legacyPath)) {
    const legacy = JSON.parse(readFileSync(legacyPath, "utf8")) as {
      users?: Array<{ id: string; name: string; email: string; passwordHash: string; salt: string; companyId: string; role?: string }>;
      sessions?: Record<string, { userId: string; expiresAt: number }>;
    };
    database.exec("BEGIN");
    try {
      const addUser = database.prepare(
        "INSERT OR IGNORE INTO users (id,name,email,password_hash,salt,role) VALUES (?,?,?,?,?,?)",
      );
      const addCompany = database.prepare(
        "INSERT OR IGNORE INTO companies (id,owner_id,name) VALUES (?,?,?)",
      );
      for (const user of legacy.users || []) {
        addUser.run(user.id, user.name, user.email, user.passwordHash, user.salt, user.role || "PROPRIETAIRE");
        addCompany.run(user.companyId, user.id, "Mon entreprise");
      }
      const addSession = database.prepare(
        "INSERT OR IGNORE INTO sessions (id,user_id,expires_at) VALUES (?,?,?)",
      );
      for (const [id, session] of Object.entries(legacy.sessions || {})) {
        addSession.run(id, session.userId, session.expiresAt);
      }
      database.prepare("INSERT INTO app_settings (key,value) VALUES ('legacy_json_imported','true')").run();
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  } else {
    database.prepare("INSERT INTO app_settings (key,value) VALUES ('legacy_json_imported','true')").run();
  }
}

importLegacyJson();
}

const postgresPool = databaseUrl
  ? new Pool({ connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 10_000 })
  : null;
const databaseContext = new AsyncLocalStorage<{ client?: PoolClient; sqliteTransaction?: true }>();
let postgresSchemaPromise: Promise<void> | null = null;
let sqliteQueue = Promise.resolve();

types.setTypeParser(types.builtins.INT8, (value) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error("PostgreSQL integer exceeds the safe JavaScript range.");
  return parsed;
});

const postgresSchema = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
    password_hash TEXT NOT NULL, salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'PROPRIETAIRE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (LOWER(email))",
  `CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'FREE', currency TEXT NOT NULL DEFAULT 'XAF',
    timezone TEXT NOT NULL DEFAULT 'Africa/Brazzaville',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'FREE'",
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at)",
  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE, expires_at BIGINT NOT NULL, used_at BIGINT,
    created_at BIGINT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS password_reset_user_expiry ON password_reset_tokens(user_id, expires_at)",
  `CREATE TABLE IF NOT EXISTS password_reset_limits (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    window_started_at BIGINT NOT NULL, request_count INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL, sku TEXT, purchase_price INTEGER NOT NULL CHECK (purchase_price >= 0),
    sale_price INTEGER NOT NULL CHECK (sale_price >= 0), stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
    active INTEGER NOT NULL DEFAULT 1, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(company_id, sku)
  )`,
  "CREATE INDEX IF NOT EXISTS products_company ON products(company_id, active)",
  `CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    user_id TEXT NOT NULL REFERENCES users(id), total INTEGER NOT NULL CHECK (total >= 0),
    discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0), payment_method TEXT NOT NULL,
    client_operation_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, client_operation_id)
  )`,
  "CREATE INDEX IF NOT EXISTS sales_company_date ON sales(company_id, created_at)",
  `CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id), product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0), unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    unit_cost INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost >= 0), line_total INTEGER NOT NULL CHECK (line_total >= 0)
  )`,
  `CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL,
    phone TEXT, email TEXT, address TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    user_id TEXT NOT NULL REFERENCES users(id), category TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0), description TEXT NOT NULL,
    expense_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL,
    phone TEXT, email TEXT, address TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS suppliers_company_name ON suppliers(company_id, LOWER(name))",
  `CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    supplier_id TEXT NOT NULL REFERENCES suppliers(id), user_id TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'EN_ATTENTE'
      CHECK (status IN ('EN_ATTENTE','PARTIELLEMENT_RECU','RECU','ANNULEE')),
    expected_date TEXT, notes TEXT NOT NULL DEFAULT '', client_operation_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, received_at TIMESTAMPTZ,
    UNIQUE(company_id, client_operation_id)
  )`,
  "CREATE INDEX IF NOT EXISTS purchase_orders_company_date ON purchase_orders(company_id, created_at)",
  `CREATE TABLE IF NOT EXISTS purchase_order_items (
    id TEXT PRIMARY KEY, purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id), product_name TEXT NOT NULL,
    quantity_ordered INTEGER NOT NULL CHECK (quantity_ordered > 0),
    quantity_received INTEGER NOT NULL DEFAULT 0
      CHECK (quantity_received >= 0 AND quantity_received <= quantity_ordered),
    unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0), UNIQUE(purchase_order_id, product_id)
  )`,
  `CREATE TABLE IF NOT EXISTS purchase_receipts (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id),
    user_id TEXT NOT NULL REFERENCES users(id), client_operation_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, client_operation_id)
  )`,
  `CREATE TABLE IF NOT EXISTS purchase_receipt_items (
    id TEXT PRIMARY KEY, receipt_id TEXT NOT NULL REFERENCES purchase_receipts(id) ON DELETE CASCADE,
    purchase_order_item_id TEXT NOT NULL REFERENCES purchase_order_items(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0), unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0)
  )`,
  `CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
    product_id TEXT NOT NULL REFERENCES products(id), user_id TEXT NOT NULL REFERENCES users(id),
    quantity_delta INTEGER NOT NULL CHECK (quantity_delta != 0), reason TEXT NOT NULL,
    sale_id TEXT REFERENCES sales(id), purchase_order_id TEXT REFERENCES purchase_orders(id),
    purchase_receipt_id TEXT REFERENCES purchase_receipts(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS stock_product_date ON stock_movements(company_id, product_id, created_at)",
  "CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS unit_cost INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS purchase_order_id TEXT REFERENCES purchase_orders(id)",
  "ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS purchase_receipt_id TEXT REFERENCES purchase_receipts(id)",
];

async function ensurePostgresSchema() {
  if (!postgresPool) return;
  if (!postgresSchemaPromise) {
    postgresSchemaPromise = (async () => {
      const client = await postgresPool.connect();
      try {
        await client.query("BEGIN");
        for (const statement of postgresSchema) await client.query(statement);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    })().catch((error) => {
      postgresSchemaPromise = null;
      throw error;
    });
  }
  await postgresSchemaPromise;
}

function withSqliteLock<T>(task: () => T | Promise<T>): Promise<T> {
  const result = sqliteQueue.then(task, task);
  sqliteQueue = result.then(() => undefined, () => undefined);
  return result;
}

function toPostgresSql(sql: string) {
  const ignoreInsert = /^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql);
  const source = sql.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i, "INSERT INTO");
  let translated = "";
  let parameterIndex = 0;
  let singleQuoted = false;
  let doubleQuoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === "'" && !doubleQuoted) {
      translated += character;
      if (singleQuoted && source[index + 1] === "'") {
        translated += source[index + 1];
        index += 1;
      } else {
        singleQuoted = !singleQuoted;
      }
    } else if (character === '"' && !singleQuoted) {
      doubleQuoted = !doubleQuoted;
      translated += character;
    } else if (character === "?" && !singleQuoted && !doubleQuoted) {
      parameterIndex += 1;
      translated += `$${parameterIndex}`;
    } else {
      translated += character;
    }
  }

  if (ignoreInsert) translated = `${translated.replace(/;\s*$/, "")} ON CONFLICT DO NOTHING`;
  return translated;
}

type SqlParameter = string | number | bigint | null | Uint8Array;
type QueryMode = "get" | "all" | "run";
type QueryResult = { rows: unknown[]; changes: number };

async function execute(sql: string, params: SqlParameter[], mode: QueryMode): Promise<QueryResult> {
  await ensurePostgresSchema();

  if (postgresPool) {
    const client = databaseContext.getStore()?.client;
    const result = await (client || postgresPool).query(toPostgresSql(sql), params);
    return { rows: result.rows, changes: result.rowCount ?? 0 };
  }

  if (!localDatabase) throw new Error("No database driver is configured.");
  const query = () => {
    const statement = localDatabase.prepare(sql);
    if (mode === "all") return { rows: statement.all(...params), changes: 0 };
    if (mode === "get") {
      const row = statement.get(...params);
      return { rows: row === undefined ? [] : [row], changes: 0 };
    }
    const result = statement.run(...params);
    return { rows: [], changes: Number(result.changes) };
  };

  if (databaseContext.getStore()?.sqliteTransaction) return query();
  return withSqliteLock(query);
}

async function executeSql(sql: string) {
  await ensurePostgresSchema();
  if (postgresPool) {
    const client = databaseContext.getStore()?.client;
    await (client || postgresPool).query(toPostgresSql(sql));
    return;
  }
  if (!localDatabase) throw new Error("No database driver is configured.");
  const query = () => localDatabase.exec(sql);
  if (databaseContext.getStore()?.sqliteTransaction) query();
  else await withSqliteLock(query);
}

export const database = {
  isPostgres: Boolean(postgresPool),
  prepare(sql: string) {
    return {
      get: async (...params: SqlParameter[]) => (await execute(sql, params, "get")).rows[0],
      all: async (...params: SqlParameter[]) => (await execute(sql, params, "all")).rows,
      run: async (...params: SqlParameter[]) => ({ changes: (await execute(sql, params, "run")).changes }),
    };
  },
  exec: executeSql,
  async transaction<T>(callback: () => Promise<T>): Promise<T> {
    await ensurePostgresSchema();

    if (postgresPool) {
      const client = await postgresPool.connect();
      try {
        await client.query("BEGIN");
        return await databaseContext.run({ client }, async () => {
          try {
            const result = await callback();
            await client.query("COMMIT");
            return result;
          } catch (error) {
            await client.query("ROLLBACK");
            throw error;
          }
        });
      } finally {
        client.release();
      }
    }

    if (!localDatabase) throw new Error("No database driver is configured.");
    return withSqliteLock(async () => {
      localDatabase.exec("BEGIN IMMEDIATE");
      return databaseContext.run({ sqliteTransaction: true }, async () => {
        try {
          const result = await callback();
          localDatabase.exec("COMMIT");
          return result;
        } catch (error) {
          localDatabase.exec("ROLLBACK");
          throw error;
        }
      });
    });
  },
};

export async function closeDatabase() {
  if (postgresPool) await postgresPool.end();
  localDatabase?.close();
}
