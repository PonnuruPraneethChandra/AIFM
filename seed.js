// One-off seed script: creates a demo coordinator account plus a handful of
// demo employees with a realistic check-in history, so both dashboards are
// populated immediately after a fresh install — useful for a live demo/viva
// without needing to hand-type a week of data first.
// Run with: npm run seed
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');
const { scoreCheckin } = require('./lib/riskEngine');

function upsertUser({ name, email, password, role, consentGiven }) {
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) return existing;
  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, consent_given) VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, email, hash, role, consentGiven ? 1 : 0);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
}

function daysAgoISO(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function insertCheckin(user, { daysAgo, moodScore, phqInterest, phqMood, freeText }) {
  const { riskScore, riskLevel, crisisFlag } = scoreCheckin({
    phqInterest, phqMood, moodScore, freeText,
  });
  const createdAt = daysAgoISO(daysAgo);
  const info = db
    .prepare(
      `INSERT INTO checkins (user_id, mood_score, phq_interest, phq_mood, free_text, sentiment_score, risk_score, risk_level, crisis_flag, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
    )
    .run(user.id, moodScore, phqInterest, phqMood, freeText || null, riskScore, riskLevel, crisisFlag ? 1 : 0, createdAt);
  return { id: info.lastInsertRowid, riskLevel, createdAt };
}

// ---- 1. Coordinator account ----
const coordinator = upsertUser({
  name: 'Demo Coordinator',
  email: 'coordinator@demo.com',
  password: 'ChangeMe123!',
  role: 'coordinator',
  consentGiven: true,
});

// ---- 2. Demo employees with a check-in history (idempotent: skips if the
//         employee already has check-ins from a previous seed run) ----
const priya = upsertUser({
  name: 'Priya Sharma', email: 'priya@demo.com', password: 'password123',
  role: 'employee', consentGiven: true,
});
const rahul = upsertUser({
  name: 'Rahul Iyer', email: 'rahul@demo.com', password: 'password123',
  role: 'employee', consentGiven: true,
});

const priyaHasHistory = db.prepare('SELECT COUNT(*) AS n FROM checkins WHERE user_id = ?').get(priya.id).n > 0;
const rahulHasHistory = db.prepare('SELECT COUNT(*) AS n FROM checkins WHERE user_id = ?').get(rahul.id).n > 0;

if (!priyaHasHistory) {
  // A gently worsening trend across two weeks, ending in a high-risk flag —
  // good for demoing the trend chart + escalation together.
  const plan = [
    { daysAgo: 13, moodScore: 4, phqInterest: 0, phqMood: 0, freeText: 'Good week, feeling productive and rested.' },
    { daysAgo: 11, moodScore: 4, phqInterest: 0, phqMood: 1, freeText: 'A bit busy but okay overall.' },
    { daysAgo: 9,  moodScore: 3, phqInterest: 1, phqMood: 1, freeText: 'Workload picking up, a little stressed.' },
    { daysAgo: 7,  moodScore: 3, phqInterest: 1, phqMood: 1, freeText: 'Tired, several late nights this week.' },
    { daysAgo: 5,  moodScore: 2, phqInterest: 2, phqMood: 2, freeText: 'Feeling overwhelmed and anxious about deadlines.' },
    { daysAgo: 3,  moodScore: 2, phqInterest: 2, phqMood: 2, freeText: 'Still exhausted, not sleeping well.' },
    { daysAgo: 1,  moodScore: 1, phqInterest: 3, phqMood: 3, freeText: 'I feel hopeless and completely burnt out, cant sleep at all.' },
  ];
  let lastAlertCheckin = null;
  for (const step of plan) {
    const res = insertCheckin(priya, step);
    if (res.riskLevel === 'high') lastAlertCheckin = res;
  }
  if (lastAlertCheckin) {
    db.prepare(`INSERT INTO alerts (checkin_id, user_id, status, created_at) VALUES (?, ?, 'open', ?)`)
      .run(lastAlertCheckin.id, priya.id, lastAlertCheckin.createdAt);
  }
}

if (!rahulHasHistory) {
  // A steadier, mostly-positive history with one moderate dip — shows a
  // second employee's chart and an alert that's already been reviewed.
  const plan = [
    { daysAgo: 10, moodScore: 5, phqInterest: 0, phqMood: 0, freeText: 'Great, feeling energized and supported by the team.' },
    { daysAgo: 8,  moodScore: 4, phqInterest: 0, phqMood: 0, freeText: 'Calm week overall.' },
    { daysAgo: 6,  moodScore: 3, phqInterest: 1, phqMood: 1, freeText: 'A stressful client call today but manageable.' },
    { daysAgo: 4,  moodScore: 4, phqInterest: 0, phqMood: 1, freeText: 'Better after the weekend.' },
    { daysAgo: 2,  moodScore: 4, phqInterest: 0, phqMood: 0, freeText: 'Feeling good and productive.' },
  ];
  for (const step of plan) insertCheckin(rahul, step);
}

console.log('Seed complete.');
console.log('');
console.log('Coordinator login:');
console.log('  email:    coordinator@demo.com');
console.log('  password: ChangeMe123!');
console.log('');
console.log('Demo employee logins (each has a multi-day check-in history):');
console.log('  email: priya@demo.com  | password: password123  (ends in a HIGH risk / open alert)');
console.log('  email: rahul@demo.com  | password: password123  (steady / mostly low risk)');

