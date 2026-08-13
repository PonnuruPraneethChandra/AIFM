const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { scoreCheckin, pickMicroIntervention } = require('../lib/riskEngine');

const router = express.Router();

// POST /api/checkins — submit today's check-in.
// Always requires auth + consent on file (opt-in gate enforced at signup,
// re-checked here in case consent is ever revoked in the future).
router.post('/', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user.consent_given) {
    return res.status(403).json({ error: 'Consent is required before submitting check-ins.' });
  }

  const { moodScore, phqInterest, phqMood, freeText } = req.body || {};
  const mood = Number(moodScore);
  const interest = Number(phqInterest);
  const mo = Number(phqMood);

  if (![mood, interest, mo].every((n) => Number.isInteger(n))) {
    return res.status(400).json({ error: 'moodScore, phqInterest, and phqMood must be integers.' });
  }
  if (mood < 1 || mood > 5) return res.status(400).json({ error: 'moodScore must be 1-5.' });
  if (interest < 0 || interest > 3 || mo < 0 || mo > 3) {
    return res.status(400).json({ error: 'phqInterest and phqMood must be 0-3.' });
  }

  const { riskScore, riskLevel, crisisFlag, rationale } = scoreCheckin({
    phqInterest: interest,
    phqMood: mo,
    moodScore: mood,
    freeText,
  });

  const info = db
    .prepare(
      `INSERT INTO checkins (user_id, mood_score, phq_interest, phq_mood, free_text, sentiment_score, risk_score, risk_level, crisis_flag)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, mood, interest, mo, freeText || null, 0, riskScore, riskLevel, crisisFlag ? 1 : 0);

  let alert = null;
  if (riskLevel === 'high') {
    const alertInfo = db
      .prepare(`INSERT INTO alerts (checkin_id, user_id, status) VALUES (?, ?, 'open')`)
      .run(info.lastInsertRowid, user.id);
    alert = db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertInfo.lastInsertRowid);
  }

  const checkin = db.prepare('SELECT * FROM checkins WHERE id = ?').get(info.lastInsertRowid);

  const response = { checkin, rationale, riskLevel };
  if (riskLevel === 'low' || riskLevel === 'moderate') {
    response.microIntervention = pickMicroIntervention();
  }
  if (riskLevel === 'high') {
    response.escalation = {
      message:
        'This check-in has been flagged for review by a care coordinator, who will reach out. You are not alone — if you are in immediate danger, please contact local emergency services or a crisis line right away.',
      alertId: alert.id,
    };
  }

  res.status(201).json(response);
});

// GET /api/checkins/me — the current user's check-in history, most recent first.
router.get('/me', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM checkins WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(req.user.id);
  res.json({ checkins: rows });
});

module.exports = router;
