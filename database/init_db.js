import sqlite3 from 'sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, 'solar_monitoring.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

console.log('Initializing database at:', DB_PATH);

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    process.exit(1);
  }
});

db.serialize(() => {
  // Read schema.sql
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  
  // Split schema by semicolon to run statements sequentially
  const statements = schema
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const statement of statements) {
    db.run(statement, (err) => {
      if (err) {
        console.error('Error executing statement:', err.message);
        console.error('Statement was:', statement);
      }
    });
  }

  console.log('Database tables created/verified successfully.');

  // Check if settings exist
  db.get('SELECT COUNT(*) as count FROM settings', (err, row) => {
    if (err) {
      console.error('Error checking settings:', err.message);
      return;
    }
    if (row.count === 0) {
      console.log('Seeding initial settings...');
      const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
      insertSetting.run('weather', 'sunny');
      insertSetting.run('sim_time', '12.0');
      insertSetting.run('sim_speed', '1'); // 1 means hours increment is active
      insertSetting.finalize();
    }
  });

  // Seed default admin user
  db.get('SELECT COUNT(*) as count FROM users', (err, row) => {
    if (err) {
      console.error('Error checking users:', err.message);
      return;
    }
    if (!row || row.count === 0) {
      console.log('Seeding default user...');
      const hash = bcrypt.hashSync('solar@123', 10);
      db.run(
        'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
        ['solar', hash, 'admin'],
        (err) => {
          if (err) {
            console.error('Error seeding user:', err.message);
          } else {
            console.log('✅ Default user created (username: solar, password: solar@123)');
          }
        }
      );
    } else {
      console.log('Users already exist. Seeding skipped.');
    }
  });

  // Check if panels already exist
  db.get('SELECT COUNT(*) as count FROM panels', (err, row) => {
    if (err) {
      console.error('Error checking panels:', err.message);
      return;
    }

    if (row.count === 0) {
      console.log('Seeding initial solar panels...');
      
      const insertStmt = db.prepare(
        'INSERT INTO panels (name, capacity_w, row_index, col_index, status) VALUES (?, ?, ?, ?, ?)'
      );

      const rows = 3;
      const cols = 4;
      const letters = ['A', 'B', 'C'];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const name = `Panel ${letters[r]}${c + 1}`;
          // Capacity between 300W and 350W
          const capacity = 300 + Math.floor(Math.random() * 51);
          insertStmt.run(name, capacity, r, c, 'active');
        }
      }

      insertStmt.finalize((err) => {
        if (err) {
          console.error('Error seeding panels:', err.message);
        } else {
          console.log('Successfully seeded 12 solar panels.');
        }
        db.close();
      });
    } else {
      console.log('Database already contains panel data. Seeding skipped.');
      db.close();
    }
  });
});
