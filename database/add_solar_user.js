import sqlite3 from 'sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'solar_monitoring.db');

const db = new sqlite3.Database(DB_PATH);

const hash = bcrypt.hashSync('solar@123', 10);

// Delete old users and insert the new one
db.serialize(() => {
  db.run('DELETE FROM users', (err) => {
    if (err) console.error('Error clearing users:', err.message);
    else console.log('Cleared old users.');
  });
  
  db.run(
    'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
    ['solar', hash, 'admin'],
    (err) => {
      if (err) console.error('Error adding solar user:', err.message);
      else console.log('✅ User created: username=solar, password=solar@123');
      db.close();
    }
  );
});
