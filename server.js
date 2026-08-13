require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const checkinRoutes = require('./routes/checkins');
const alertRoutes = require('./routes/alerts');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/checkins', checkinRoutes);
app.use('/api/alerts', alertRoutes);

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'first-signal' }));

// Serve the static frontend (no build step — plain HTML/CSS/JS).
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

app.listen(PORT, () => {
  console.log(`First Signal server running at http://localhost:${PORT}`);
});
