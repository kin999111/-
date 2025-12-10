const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const db = require('../db');
const saltRounds = 10;

// Registration routes oigjpaoihgipoaj
router.get('/register', (req, res) => {
  res.render('register');
});

// Corrected POST /register
router.post('/register', (req, res) => {
  const { nickname, email, password, age, user_type } = req.body;

  bcrypt.hash(password, saltRounds, (err, hash) => {
    if (err) {
      return res.status(500).send('Error hashing password');
    }
    const stmt = db.prepare('INSERT INTO users (nickname, email, password, age, user_type) VALUES (?, ?, ?, ?, ?)');
    stmt.run(nickname, email, hash, age, user_type, function(err) {
      // this callback is executed after the query has finished
      stmt.finalize(); // Finalize the statement
      if (err) {
        return res.status(500).send('Error saving user to database');
      }
      res.redirect('/login');
    });
  });
});

// Login routes
router.get('/login', (req, res) => {
  res.render('login', { error: null });
});

// Corrected POST /login
router.post('/login', (req, res) => {
  const { email, password } = req.body;

  db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
    if (err) {
      return res.status(500).render('login', { error: 'データベースエラーが発生しました。' });
    }
    if (!user) {
      return res.status(401).render('login', { error: 'メールアドレスまたはパスワードが正しくありません。' });
    }

    bcrypt.compare(password, user.password, (err, result) => {
      if (err || !result) {
        return res.status(401).render('login', { error: 'メールアドレスまたはパスワードが正しくありません。' });
      }

      // Regenerate session to prevent session fixation
      req.session.regenerate((err) => {
        if (err) {
          return res.status(500).send('Error regenerating session');
        }

        // Set the new user in the new session
        req.session.user = user;

        if (user.user_type === 'teacher') {
          res.redirect('/teacher_dashboard');
        } else if (user.user_type === 'learner') {
          res.redirect('/learner_dashboard');
        } else {
          res.redirect('/');
        }
      });
    });
  });
});

// Logout route
router.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.redirect('/');
    }
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

module.exports = router;
