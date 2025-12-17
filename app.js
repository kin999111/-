var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');
const session = require('express-session');
//☆

var indexRouter = require('./routes/index');
var usersRouter = require('./routes/users');
var helloRouter = require('./routes/hello');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const saltRounds = 10;


var app = express();

// ミドルウェアで役割チェック
function ensureTeacher(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.user_type !== 'teacher') return res.status(403).send('トレーナー専用ページです');
  next();
}

function ensureLearner(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.user_type !== 'learner') return res.status(403).send('生徒専用ページです');
  next();
}


var session_opt = {
  secret: 'keyboard cat',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 60 * 60 * 1000 }
};
app.use(session(session_opt));

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/hello', helloRouter);

// Registration routes
app.get('/register', (req, res) => {
  res.render('register');
});

// Corrected POST /register
app.post('/register', (req, res) => {
  const { nickname, email, password, age, user_type } = req.body;
  
  const height = req.body.height ? parseFloat(req.body.height) : null;
  const body_weight = req.body.body_weight ? parseFloat(req.body.body_weight) : null;

  if ( (req.body.height && isNaN(height)) || (req.body.body_weight && isNaN(body_weight)) ) {
    return res.status(400).send('Invalid height or weight value.');
  }

  const db = new sqlite3.Database('mydb.sqlite3');

  bcrypt.hash(password, saltRounds, (err, hash) => {
    if (err) {
      db.close();
      return res.status(500).send('Error hashing password');
    }

    const sql = 'INSERT INTO users (nickname, email, password, age, user_type, height, body_weight) VALUES (?, ?, ?, ?, ?, ?, ?)';
    const params = [nickname, email, hash, age, user_type, height, body_weight];

    db.run(sql, params, function(err) {
      db.close();
      if (err) {
        if (err.message.includes('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.email')) {
          return res.status(409).send('このメールアドレスは既に使用されています。');
        }
        console.error('Error saving user to database:', err.message);
        return res.status(500).send('データベースへのユーザー登録中にエラーが発生しました。');
      }
      res.redirect('/login');
    });
  });
});

// Login routes
app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

// Corrected POST /login
app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const db = new sqlite3.Database('mydb.sqlite3');

  db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
    if (err) {
      db.close();
      return res.status(500).render('login', { error: 'データベースエラーが発生しました。' });
    }
    if (!user) {
      db.close();
      return res.status(401).render('login', { error: 'メールアドレスまたはパスワードが正しくありません。' });
    }

    bcrypt.compare(password, user.password, (err, result) => {
      db.close(); // Close the connection after the last DB operation.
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
app.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.redirect('/');
    }
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

// Dashboard routes
// GET /teacher_dashboard
app.get('/teacher_dashboard', ensureTeacher, (req, res) => {
  const teacher = req.session.user;
  const db = new sqlite3.Database('mydb.sqlite3');

  const pendingQuery = `
    SELECT u.*, a.training_details, a.id AS applicationId FROM users u
    JOIN applications a ON u.id = a.learner_id
    WHERE a.teacher_id = ? AND a.status = 'pending'
  `;

  const approvedQuery = `
    SELECT u.*, a.training_details, a.id AS applicationId FROM users u
    JOIN applications a ON u.id = a.learner_id
    WHERE a.teacher_id = ? AND a.status = 'approved'
  `;

  db.all(pendingQuery, [teacher.id], (err, pendingLearners) => {
    if (err) {
      db.close();
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    db.all(approvedQuery, [teacher.id], (err, approvedLearners) => {
      db.close();
      if (err) {
        console.error(err.message);
        return res.status(500).send('Internal Server Error');
      }
      res.render('teacher_dashboard', { teacher, pendingLearners, approvedLearners });
    });
  });
});

// Corrected GET /learner_dashboard
app.get('/learner_dashboard', ensureLearner, (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  const learner = req.session.user;
  const db = new sqlite3.Database('mydb.sqlite3');

  const approvedQuery = `
    SELECT u.*, a.training_details, a.id AS applicationId FROM users u
    JOIN applications a ON u.id = a.teacher_id
    WHERE a.learner_id = ? AND a.status = 'approved'
  `;

  const workoutsQuery = `
    SELECT * FROM workouts
    WHERE user_id = ?
    ORDER BY date DESC
  `;

  db.all(approvedQuery, [learner.id], (err, approvedTeachers) => {
    if (err) {
      db.close();
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    db.all(workoutsQuery, [learner.id], (err, workouts) => {
      if (err) {
        db.close();
        console.error(err.message);
        return res.status(500).send('Internal Server Error');
      }
      
      // Fetch the user's body_weight
      db.get('SELECT body_weight FROM users WHERE id = ?', [learner.id], (err, user) => {
        db.close();
        if (err) {
          console.error(err.message);
          return res.status(500).send('Internal Server Error');
        }

        const body_weight = user.body_weight || 0;

        // Calculate calories for each workout
        const workoutsWithCalories = workouts.map(workout => {
          const calories = workout.mets * body_weight * (workout.duration_minutes / 60) * 1.05;
          return { ...workout, calories };
        });

        res.render('learner_dashboard', { user: { ...learner, body_weight }, approvedTeachers, workouts: workoutsWithCalories });
      });
    });
  });
});

// POST /workouts
app.post('/workouts', ensureLearner, (req, res) => {
  const { exercise_name, sets, reps, weight, date, mets, duration_minutes } = req.body;
  const user_id = req.session.user.id;
  const db = new sqlite3.Database('mydb.sqlite3');

  const query = 'INSERT INTO workouts (user_id, exercise_name, sets, reps, weight, date, mets, duration_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
  db.run(query, [user_id, exercise_name, sets, reps, weight, date, mets, duration_minutes], function(err) {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/learner_dashboard');
  });
});

// POST /update_body_weight
app.post('/update_body_weight', ensureLearner, (req, res) => {
  const { body_weight } = req.body;
  const user_id = req.session.user.id;
  const db = new sqlite3.Database('mydb.sqlite3');

  const query = 'UPDATE users SET body_weight = ? WHERE id = ?';
  db.run(query, [body_weight, user_id], function(err) {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    // Update session data
    req.session.user.body_weight = body_weight;
    res.redirect('/learner_dashboard');
  });
});

// GET /recruit
app.get('/recruit', ensureLearner, (req, res) => {
  const db = new sqlite3.Database('mydb.sqlite3');
  const learnerId = req.session.user.id;
  const training_details = req.query.training_details;

  // is_recruitingをTRUEに設定
  db.run('UPDATE users SET is_recruiting = TRUE WHERE id = ?', [learnerId], function(err) {
    if (err) {
      console.error(err);
      db.close();
      return res.status(500).send('Internal Server Error');
    }

    // 先生と応募状況を取得
    const query = `
      SELECT u.*, a.id AS applicationId, a.status FROM users u
      LEFT JOIN applications a ON u.id = a.teacher_id AND a.learner_id = ?
      WHERE u.user_type = 'teacher'
    `;
    db.all(query, [learnerId], (err, teachers) => {
      db.close();
      if (err) {
        console.error(err);
        return res.status(500).send('Internal Server Error');
      }
      res.render('recruit', { teachers: teachers, training_details: training_details });
    });
  });
});

// POST /apply/:teacher_id
app.post('/apply/:teacher_id', ensureLearner, (req, res) => {
  const db = new sqlite3.Database('mydb.sqlite3');
  const learnerId = req.session.user.id;
  const teacherId = req.params.teacher_id;
  const training_details = req.body.training_details;

  const query = 'INSERT INTO applications (learner_id, teacher_id, training_details) VALUES (?, ?, ?)';
  db.run(query, [learnerId, teacherId, training_details], function(err) {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/recruit?training_details=' + encodeURIComponent(training_details));
  });
});

// POST /cancel/:teacher_id
app.post('/cancel/:teacher_id', ensureLearner, (req, res) => {
  const db = new sqlite3.Database('mydb.sqlite3');
  const learnerId = req.session.user.id;
  const teacherId = req.params.teacher_id;
  const training_details = req.body.training_details;

  const query = 'DELETE FROM applications WHERE learner_id = ? AND teacher_id = ?';
  db.run(query, [learnerId, teacherId], function(err) {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/recruit?training_details=' + encodeURIComponent(training_details || ''));
  });
});

// POST /recruit/cancel (is_recruitingをFALSEに)
app.post('/recruit/cancel', (req, res) => {
  if (!req.session.user || req.session.user.user_type !== 'learner') {
    return res.redirect('/login');
  }
  const db = new sqlite3.Database('mydb.sqlite3');
  db.run('UPDATE users SET is_recruiting = FALSE WHERE id = ?', [req.session.user.id], (err) => {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/learner_dashboard');
  });
});


// Approve an application
app.post('/applications/approve/:id', ensureTeacher, (req, res) => {
  const applicationId = req.params.id;
  const db = new sqlite3.Database('mydb.sqlite3');
  db.run('UPDATE applications SET status = \'approved\' WHERE id = ?', [applicationId], function(err) {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/teacher_dashboard');
  });
});

// Reject an application
app.post('/applications/reject/:id', ensureTeacher, (req, res) => {
  const applicationId = req.params.id;
  const db = new sqlite3.Database('mydb.sqlite3');
  db.run('UPDATE applications SET status = \'rejected\' WHERE id = ?', [applicationId], function(err) {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    res.redirect('/teacher_dashboard');
  });
});

// Block a user
app.post('/block/:userId', (req, res) => {
  if (!req.session.user) {
    return res.status(401).send('Unauthorized');
  }
  const blockerId = req.session.user.id;
  const blockedId = req.params.userId;
  const db = new sqlite3.Database('mydb.sqlite3');
  db.run('INSERT INTO blocked_users (blocker_id, blocked_id) VALUES (?, ?)', [blockerId, blockedId], function(err) {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    res.sendStatus(200);
  });
});

// Unblock a user
app.post('/unblock/:userId', (req, res) => {
  if (!req.session.user) {
    return res.status(401).send('Unauthorized');
  }
  const blockerId = req.session.user.id;
  const blockedId = req.params.userId;
  const db = new sqlite3.Database('mydb.sqlite3');
  db.run('DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', [blockerId, blockedId], function(err) {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    res.sendStatus(200);
  });
});

// GET /settings
app.get('/settings', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  const currentUser = req.session.user;
  const dashboardUrl = currentUser.user_type === 'teacher' ? '/teacher_dashboard' : '/learner_dashboard';
  
  const db = new sqlite3.Database('mydb.sqlite3');
  db.get('SELECT * FROM users WHERE id = ?', [currentUser.id], (err, user) => {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }
    res.render('settings', {
      user: user,
      dashboardUrl: dashboardUrl
    });
  });
});

// POST /settings/update_profile
app.post('/settings/update_profile', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  const { height, body_weight } = req.body;
  const userId = req.session.user.id;
  const db = new sqlite3.Database('mydb.sqlite3');

  const query = 'UPDATE users SET height = ?, body_weight = ? WHERE id = ?';
  db.run(query, [height, body_weight, userId], function(err) {
    db.close();
    if (err) {
      console.error(err);
      return res.status(500).send('Internal Server Error');
    }
    // Update session data
    if (req.session.user) {
      req.session.user.height = height;
      req.session.user.body_weight = body_weight;
    }
    res.redirect('/settings');
  });
});

// GET /blocked_users
app.get('/blocked_users', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const currentUser = req.session.user;
  const db = new sqlite3.Database('mydb.sqlite3');

  const query = `
    SELECT u.id, u.nickname 
    FROM users u
    JOIN blocked_users bu ON u.id = bu.blocked_id
    WHERE bu.blocker_id = ?
  `;

  db.all(query, [currentUser.id], (err, blockedUsers) => {
    db.close();
    if (err) {
      console.error(err.message);
      return res.status(500).send('Internal Server Error');
    }

    const dashboardUrl = currentUser.user_type === 'teacher' ? '/teacher_dashboard' : '/learner_dashboard';

    res.render('blocked_users', {
      blockedUsers: blockedUsers,
      dashboardUrl: dashboardUrl
    });
  });
});

app.get('/chat/:applicationId', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const applicationId = req.params.applicationId;
  const currentUser = req.session.user;
  const db = new sqlite3.Database('mydb.sqlite3');

  // Get application details and the other user's info
  const query = `
    SELECT a.*, u.nickname as other_user_nickname, u.id as other_user_id
    FROM applications a
    JOIN users u ON (a.learner_id = u.id OR a.teacher_id = u.id)
    WHERE a.id = ? AND u.id != ?
  `;

  db.get(query, [applicationId, currentUser.id], (err, application) => {
    if (err || !application) {
      db.close();
      return res.status(404).send('Application not found.');
    }

    if (application.status !== 'approved') {
        db.close();
        return res.status(403).send('Chat not enabled for this application.');
    }

    // Ensure the current user is part of this application
    if (currentUser.id !== application.learner_id && currentUser.id !== application.teacher_id) {
        db.close();
        return res.status(403).send('You are not authorized to view this chat.');
    }

    const otherUserId = application.other_user_id;

    // Check if either user has blocked the other
    const blockedQuery = 'SELECT * FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)';
    db.get(blockedQuery, [currentUser.id, otherUserId, otherUserId, currentUser.id], (err, blocked) => {
      if (err) {
        db.close();
        return res.status(500).send('Error checking block status.');
      }

      // Get chat history
      const messagesQuery = `
        SELECT * FROM messages
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        ORDER BY created_at ASC
      `;
      db.all(messagesQuery, [currentUser.id, otherUserId, otherUserId, currentUser.id], (err, messages) => {
        db.close();
        if (err) {
          return res.status(500).send('Error fetching messages.');
        }
        // Check block status
        let iHaveBlocked = false;
        let theyHaveBlocked = false;
        if (blocked) {
          if (blocked.blocker_id === currentUser.id) {
            iHaveBlocked = true;
          } else {
            theyHaveBlocked = true;
          }
        }
        
        const dashboardUrl = currentUser.user_type === 'teacher' ? '/teacher_dashboard' : '/learner_dashboard';

        res.render('chat', {
          user: currentUser,
          otherUser: { id: otherUserId, nickname: application.other_user_nickname },
          applicationId: applicationId,
          messages: messages,
          iHaveBlocked: iHaveBlocked,
          theyHaveBlocked: theyHaveBlocked,
          dashboardUrl: dashboardUrl
        });
      });
    });
  });
});


// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render('error');
});

const initSocket = (io) => {
  const db = new sqlite3.Database('mydb.sqlite3');
  io.on('connection', (socket) => {
    console.log('a user connected');

    socket.on('join chat', (applicationId) => {
      socket.join(applicationId);
    });

    socket.on('chat message', (msg) => {
      const { applicationId, sender_id, receiver_id, message } = msg;

      // Check if the receiver has blocked the sender
      const blockedQuery = 'SELECT * FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?';
      db.get(blockedQuery, [receiver_id, sender_id], (err, row) => {
        if (err) {
          console.error('Error checking blocked status:', err.message);
          return;
        }
        if (row) {
          // The receiver has blocked the sender, so don't save or send the message
          console.log(`Message from ${sender_id} to ${receiver_id} blocked.`);
          return; // Silently drop the message
        }

        // If not blocked, proceed to save and broadcast the message
        db.run('INSERT INTO messages (sender_id, receiver_id, message) VALUES (?, ?, ?)', [sender_id, receiver_id, message], function(err) {
          if (err) {
            console.error('Error saving message:', err.message);
            return;
          }
          // Broadcast to the other user in the room
          socket.broadcast.to(applicationId).emit('chat message', {
            sender_id: sender_id,
            message: message
          });
        });
      });
    });

    socket.on('disconnect', () => {
      console.log('user disconnected');
    });
  });
};

module.exports = { app, initSocket };
