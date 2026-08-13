# First Signal — Proactive Mental-Health Check-in Platform (Skeleton)

A working, end-to-end skeleton of the platform described in the source deck:
**"Extracting the First Signal — Proactive AI Mental-Health Monitoring &
Clinical Escalation for the Enterprise Workplace."**

It implements the core loop from the deck:

1. **Self check-ins & consent** — employees opt in at signup, then submit a
   <60-second daily check-in (mood slider + PHQ-2 style questions + free text).
2. **Risk-scoring engine** — a transparent, explainable rule-based scorer
   (stand-in for the deck's trained NLP model) classifies each check-in as
   **low / moderate / high** risk, with a human-readable rationale for every
   score.
3. **Micro-intervention** — low/moderate check-ins get an instant grounding
   exercise.
4. **Human escalation workflow** — high-risk check-ins create an alert that
   only a care coordinator can see, review, annotate, and resolve. The system
   never auto-resolves a case — "AI flags, humans decide."

> ⚠️ **This is a skeleton/demo build**, not a medical device or diagnostic
> tool. The scoring logic is intentionally simple and explainable so it's
> easy to audit, extend, or swap for a real model. If you or someone you know
> is in immediate danger, contact local emergency services or a crisis line.

---

## Stack

- **Backend:** Node.js + Express, REST API, JWT auth, bcrypt password hashing
- **Database:** SQLite via `better-sqlite3` (single file, zero config — swap
  for Postgres/MySQL later without touching route logic, since everything
  goes through `server/db.js`)
- **Frontend:** Plain HTML/CSS/JS (no build step, no framework) + Chart.js
  from CDN for the risk trend chart
- **Auth:** Email/password, role-based (`employee` / `coordinator`)

This combination was chosen so the whole thing runs anywhere with just
Node.js installed — no bundler, no framework version drift, no build step.

**Zero external runtime dependencies.** Chart.js is vendored in
`public/js/vendor/` and fonts are system-font stacks — nothing is pulled
from a CDN at request time. This was a deliberate fix: an earlier version
loaded Chart.js and Google Fonts from a CDN, which silently broke ("Chart
is not defined", failed font loads) on any network that blocks those
hosts. The app now renders and functions identically fully offline.

---

## Quick start (run it anywhere)

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env
# (edit .env if you want a custom port or JWT secret)

# 3. Seed a demo care-coordinator account
npm run seed
# -> creates coordinator@demo.com / ChangeMe123!

# 4. Start the server
npm start
```

Then open **http://localhost:4000**.

The seed script creates three demo accounts, pre-populated with a couple
weeks of realistic check-in history so both dashboards have real data to
show immediately, without you having to type it in first:

| Role        | Email                  | Password       | Notes |
|-------------|--------------------------|----------------|-------|
| Coordinator | coordinator@demo.com    | ChangeMe123!    | Alert queue starts with 1 open, high-risk case |
| Employee    | priya@demo.com           | password123     | 7 check-ins, worsening trend, ends in a HIGH risk / open alert |
| Employee    | rahul@demo.com           | password123     | 5 check-ins, steady/mostly-positive trend |

Or sign up your own new employee/coordinator account from the login page
(employees must tick the opt-in consent box to register).

Submit a check-in with strongly negative mood/PHQ answers (or text like
"I feel hopeless and can't sleep") to see it escalate into the coordinator's
Open Alerts queue in real time.

---

## Project structure

```
first-signal/
├── package.json
├── .env.example
├── server/
│   ├── server.js            # Express app entry point, mounts routes + static frontend
│   ├── db.js                 # SQLite connection + schema (users, checkins, alerts)
│   ├── seed.js                # Creates a demo coordinator account
│   ├── lib/
│   │   └── riskEngine.js      # Explainable risk-scoring logic (PHQ-2 + keyword sentiment)
│   ├── middleware/
│   │   └── auth.js            # JWT verification + role guard
│   └── routes/
│       ├── auth.js            # POST /api/auth/signup, /api/auth/login
│       ├── checkins.js        # POST /api/checkins, GET /api/checkins/me
│       └── alerts.js          # GET/PATCH /api/alerts/* (coordinator-only)
└── public/                    # Static frontend, served directly by Express
    ├── index.html              # Login / signup (with opt-in consent)
    ├── dashboard.html           # Employee check-in + trend chart
    ├── coordinator.html         # Coordinator alert queue
    ├── css/style.css             # Design system (single stylesheet)
    └── js/
        ├── api.js                 # Shared fetch client + session helpers
        ├── dashboard.js            # Employee page logic
        └── coordinator.js          # Coordinator page logic
```

---

## Data model

**users** — `id, name, email, password_hash, role (employee|coordinator), consent_given, created_at`

**checkins** — `id, user_id, mood_score (1-5), phq_interest (0-3), phq_mood (0-3), free_text, sentiment_score, risk_score (0-1), risk_level (low|moderate|high), crisis_flag, created_at`

**alerts** — `id, checkin_id, user_id, status (open|reviewed|resolved), coordinator_notes, reviewed_by, created_at, resolved_at`

---

## API reference

| Method | Path                  | Auth              | Description |
|--------|------------------------|-------------------|--------------|
| POST   | `/api/auth/signup`     | none              | Create account. Employees must send `consentGiven: true`. |
| POST   | `/api/auth/login`      | none              | Returns `{ token, user }`. |
| POST   | `/api/checkins`        | employee/coordinator | Submit a check-in; returns risk result + micro-intervention or escalation. |
| GET    | `/api/checkins/me`     | any logged-in user | Current user's check-in history (own data only). |
| GET    | `/api/alerts?status=`  | coordinator only | List alerts, optionally filtered by `open`/`reviewed`/`resolved`. |
| GET    | `/api/alerts/stats`    | coordinator only | Counts for the dashboard header. |
| PATCH  | `/api/alerts/:id`      | coordinator only | Update `status` and/or `notes`. |
| GET    | `/api/health`          | none              | Liveness check. |

All authenticated requests use `Authorization: Bearer <token>`.

---

## Extending this skeleton

- **Swap the risk engine:** replace the body of `scoreCheckin` in
  `server/lib/riskEngine.js` with a call to a real NLP/ML model or an
  external API — the route code doesn't need to change.
- **Swap the database:** everything goes through `server/db.js`; port the
  schema to Postgres/MySQL and update the queries in `routes/*.js`.
- **Passive signals / calendar integration:** add a new table + route
  following the same pattern as `checkins.js`.
- **Notifications:** hook an email/Slack call into the `if (riskLevel === 'high')`
  branch in `routes/checkins.js`.
- **Consent revocation:** add a `PATCH /api/users/me` route to flip
  `consent_given` off; `checkins.js` already checks this flag on every submit.

---

## Security notes for production use

This skeleton covers the core functional loop, not a production security
review. Before deploying with real data, at minimum: use HTTPS, move
`JWT_SECRET` to a real secret manager, add rate limiting on auth routes,
add refresh-token rotation, and complete a HIPAA/DPDP-style compliance
review (see the source deck's governance slide for the intended scope).
