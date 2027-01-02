import { Pool } from 'pg';

/** One query on its own connection: the host caches the answers, so the database sees few of them. */
export async function queryRows(sql: string, values: unknown[] = []) {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  try {
    return (await pool.query(sql, values)).rows;
  } finally {
    await pool.end();
  }
}
