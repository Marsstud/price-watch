const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');
const path = require('path');

let db;
let isPostgres = false;

if (process.env.POSTGRES_URL) {
  isPostgres = true;
  db = new Pool({
    connectionString: process.env.POSTGRES_URL,
    ssl: { rejectUnauthorized: false }
  });
  console.log("Using PostgreSQL");
} else {
  const dbPath = path.resolve(__dirname, 'pricewatch.db');
  db = new sqlite3.Database(dbPath);
  console.log("Using SQLite");
}

// Universal query wrapper
function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (isPostgres) {
      // Postgres uses $1, $2, etc. instead of ?
      let paramIndex = 1;
      const pgSql = sql.replace(/\?/g, () => `$${paramIndex++}`);

      db.query(pgSql, params, (err, res) => {
        if (err) return reject(err);
        // Normalize output to look like sqlite
        resolve({ rows: res.rows, lastID: res.rowCount > 0 ? res.rows[0]?.id : null });
      });
    } else {
      // SQLite
      if (sql.trim().toUpperCase().startsWith('SELECT')) {
        db.all(sql, params, (err, rows) => {
          if (err) return reject(err);
          resolve({ rows });
        });
      } else {
        db.run(sql, params, function (err) {
          if (err) return reject(err);
          resolve({ lastID: this.lastID, changes: this.changes });
        });
      }
    }
  });
}

// Initialize Tables
async function initDB() {
  const serial = isPostgres ? 'SERIAL' : 'INTEGER';

  await query(`CREATE TABLE IF NOT EXISTS products (
    id ${serial} PRIMARY KEY,
    url TEXT NOT NULL,
    name TEXT,
    selector TEXT,
    current_price REAL,
    last_checked TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    user_id INTEGER
  )`);

  await query(`CREATE TABLE IF NOT EXISTS price_history (
    id ${serial} PRIMARY KEY,
    product_id INTEGER,
    price REAL,
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  await query(`CREATE TABLE IF NOT EXISTS users (
    id ${serial} PRIMARY KEY,
    email TEXT UNIQUE,
    password TEXT,
    is_admin INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
}

// Run init
initDB().catch(console.error);

module.exports = { query, isPostgres };
