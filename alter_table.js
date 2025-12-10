const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('mydb.sqlite3');

db.serialize(() => {
  db.run(`
    ALTER TABLE applications ADD COLUMN training_details TEXT
  `, (err) => {
    if (err) {
      // Ignore error if column already exists
      if (err.message.includes('duplicate column name')) {
        console.log('Column training_details already exists.');
      } else {
        console.error('Error altering applications table:', err.message);
      }
    } else {
      console.log('Applications table altered.');
    }
  });
});

db.close();
