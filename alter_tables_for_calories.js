const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('mydb.sqlite3');

db.serialize(() => {
  // Add body_weight to users table
  db.run(`
    ALTER TABLE users ADD COLUMN body_weight REAL
  `, (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('Column body_weight in users already exists.');
      } else {
        console.error('Error altering users table:', err.message);
      }
    } else {
      console.log('Users table altered to add body_weight.');
    }
  });

  // Add mets to workouts table
  db.run(`
    ALTER TABLE workouts ADD COLUMN mets REAL
  `, (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('Column mets in workouts already exists.');
      } else {
        console.error('Error altering workouts table:', err.message);
      }
    } else {
      console.log('Workouts table altered to add mets.');
    }
  });

  // Add duration_minutes to workouts table
  db.run(`
    ALTER TABLE workouts ADD COLUMN duration_minutes REAL
  `, (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('Column duration_minutes in workouts already exists.');
      } else {
        console.error('Error altering workouts table:', err.message);
      }
    } else {
      console.log('Workouts table altered to add duration_minutes.');
    }
  });
});

db.close();
