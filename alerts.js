const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// All alert routes are coordinator-only — this is the "Human Escalation
// Workflow" surface from the deck. Employees never see other employees'
// alerts or check-ins.
router.use(requireAuth, requireRole('coordinator'));

// GET /api/alerts?status=open
router.get('/', (req, res) => {
  const status = ['open', 'reviewed', 'resolved'].includes(req.query.status) ? req.query.status : null;
  const rows = status
    ? db
        .prepare(
          `SELECT a.*, u.name AS user_name, u.email AS user_email,
                  c.mood_score, c.phq_interest, c.phq_mood, c.free_text, c.risk_score, c.risk_level, c.crisis_flag, c.created_at AS checkin_created_at
           FROM alerts a
           JOIN users u ON u.id = a.user_id
           JOIN checkins c ON c.id = a.checkin_id
           WHERE a.status = ?
           ORDER BY a.created_at DESC`
        )
        .all(status)
    : db
        .prepare(
          `SELECT a.*, u.name AS user_name, u.email AS user_email,
                  c.mood_score, c.phq_interest, c.phq_mood, c.free_text, c.risk_score, c.risk_level, c.crisis_flag, c.created_at AS checkin_created_at
           FROM alerts a
           JOIN users u ON u.id = a.user_id
           JOIN checkins c ON c.id = a.checkin_id
           ORDER BY a.created_at DESC`
        )
        .all();
  res.json({ alerts: rows });
});

// GET /api/alerts/stats — small summary for the coordinator dashboard header.
router.get('/stats', (_req, res) => {
  const open = db.prepare(`SELECT COUNT(*) AS n FROM alerts WHERE status = 'open'`).get().n;
  const reviewed = db.prepare(`SELECT COUNT(*) AS n FROM alerts WHERE status = 'reviewed'`).get().n;
  const resolved = db.prepare(`SELECT COUNT(*) AS n FROM alerts WHERE status = 'resolved'`).get().n;
  const totalCheckins = db.prepare('SELECT COUNT(*) AS n FROM checkins').get().n;
  res.json({ open, reviewed, resolved, totalCheckins });
});

// PATCH /api/alerts/:id — update status / add coordinator notes.
router.patch('/:id', (req, res) => {
  const { status, notes } = req.body || {};
  if (status && !['open', 'reviewed', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'status must be open, reviewed, or resolved.' });
  }
  const alert = db.prepare('SELECT * FROM alerts WHERE id = ?').get(req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found.' });

  const nextStatus = status || alert.status;
  const resolvedAt = nextStatus === 'resolved' ? new Date().toISOString() : alert.resolved_at;

  db.prepare(
    `UPDATE alerts SET status = ?, coordinator_notes = COALESCE(?, coordinator_notes), reviewed_by = ?, resolved_at = ? WHERE id = ?`
  ).run(nextStatus, notes ?? null, req.user.id, resolvedAt, req.params.id);

  const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(req.params.id);
  res.json({ alert: updated });
});

module.exports = router;
