const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('mydb.sqlite3');

db.serialize(() => {
  // Add height to users table
  db.run(`
    ALTER TABLE users ADD COLUMN height REAL
  `, (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('Column height in users already exists.');
      } else {
        console.error('Error altering users table for height:', err.message);
      }
    } else {
      console.log('Users table altered to add height.');
    }
  });

  // Add weight to users table
  db.run(`
    ALTER TABLE users ADD COLUMN weight REAL
  `, (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('Column weight in users already exists.');
      } else {
        console.error('Error altering users table for weight:', err.message);
      }
    } else {
      console.log('Users table altered to add weight.');
    }
  });
});

db.close();
