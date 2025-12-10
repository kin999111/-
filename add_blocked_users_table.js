
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('mydb.sqlite3');

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS blocked_users (
      blocker_id INTEGER NOT NULL,
      blocked_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id),
      FOREIGN KEY (blocked_id) REFERENCES users(id)
    )
  `, (err) => {
    if (err) {
      console.error('Error creating blocked_users table:', err.message);
    } else {
      console.log('Blocked_users table created or already exists.');
    }
  });
});

db.close();
