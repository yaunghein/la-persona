import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../../env';
import * as schema from './schema';

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  options: '-c timezone=UTC -c statement_timeout=30000',
  connectionTimeoutMillis: 5_000,
});

// An idle connection dropped by Postgres emits 'error' on the pool; without a listener Node crashes the process.
// The pool already discards the dead client, so there is nothing else to do.
pool.on('error', () => {});

export const db = drizzle({ client: pool, casing: 'snake_case', schema });
