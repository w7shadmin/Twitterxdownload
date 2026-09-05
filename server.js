'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const downloadRoutes = require('./routes/download');
const { shutdown: shutdownBrowser } = require('./lib/browser');

const app = express();
const PORT = process.env.PORT || 3000;

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors(
    allowedOrigins.length
      ? {
          origin: (origin, cb) => {
            if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
            cb(new Error('Not allowed by CORS'));
          },
        }
      : {}
  )
);
app.use(express.json({ limit: '1mb' }));

// Basic abuse protection for the extraction/proxy endpoints. Kept
// tighter than a typical API limit because most requests now drive a
// real headless-browser page load (TikTok/Instagram/Snapchat), which
// costs real memory and CPU per request — see lib/browser.js for the
// separate concurrency cap on top of this.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — please slow down and try again in a minute.' },
});
app.use('/api/', apiLimiter);

app.use('/api', downloadRoutes);

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, 'public')));

// Fallback to index.html for any unknown non-API route (simple SPA-style routing).
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

const server = app.listen(PORT, () => {
  console.log(`Social downloader running on http://localhost:${PORT}`);
});

// Render (and most hosts) send SIGTERM before restarting/redeploying —
// close the headless browser cleanly so it doesn't linger as an orphaned
// process during the swap.
async function gracefulShutdown() {
  server.close();
  await shutdownBrowser();
  process.exit(0);
}
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
